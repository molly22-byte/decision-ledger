/**
 * Backend for the Jira issue panel "Decision check" (jira:issueContext,
 * Phase 3). The panel's frontend (src/frontend/index.jsx) calls these
 * functions with invoke('name', payload).
 *
 * Security notes:
 *   - Which issue we are on comes from `context.extension.issue`, which Forge
 *     fills in. We never take an issue key from the browser payload.
 *   - The issue is read AS THE USER (asUser), so Jira checks the user can see it.
 *   - Decisions are filtered by source permissions (src/permissions/).
 *   - Storage (decisions, "not relevant" marks) is app storage; we only expose
 *     what the checks above allow.
 */

import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { findConflictCandidates, getNotRelevant, saveNotRelevant } from '../store/decisionStore.js';
import { makeAccessChecker } from '../permissions/sourceAccess.js';
import { runConflictCheck } from '../conflict/runConflictCheck.js';
import { issueText } from '../conflict/issueText.js';
import { markNotRelevant, hiddenIdSet, isDecisionId } from '../conflict/notRelevant.js';
import { toConflictItem } from '../actions/results.js';
import { extractKeywords } from '../model/keywords.js';

// How many decisions the panel shows at most (conflicts + related).
export const PANEL_LIMIT = 5;

const resolver = new Resolver();

/** The issue this panel is on, from the platform context (trusted). */
function issueFromContext(context) {
  const issue = context?.extension?.issue;
  const project = context?.extension?.project;
  if (!issue?.id || !issue?.key) throw new Error('This panel only works on a Jira issue.');
  return { id: String(issue.id), key: String(issue.key), projectKey: project?.key ? String(project.key) : null };
}

/** Reads the issue as the user. Returns its fields, or null if they can't see it. */
async function readIssueAsUser(issueKey) {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,description`);
  if (res.status === 403 || res.status === 404) return null;
  if (!res.ok) throw new Error(`Jira returned HTTP ${res.status} for the issue`);
  return (await res.json()).fields || {};
}

/**
 * getConflicts -> { issueKey, conflicts[], related[], hiddenNoAccess, unverified, hiddenNotRelevant }
 * conflicts/related items: { id, title, rationale, decidedBy, decidedAt, sourceUrl, verdict, reason, replacedDecision? }
 */
resolver.define('getConflicts', async ({ context }) => {
  // Start time, so the log line can say how long the whole check took (ms).
  const startedAt = Date.now();
  const issue = issueFromContext(context);
  const fields = await readIssueAsUser(issue.key);
  if (!fields) throw new Error('You do not have permission to view this issue.');

  const text = issueText(fields);
  // issueText goes back to the panel so "Ask Decision Keeper why" can put the
  // issue's own words in the Rovo prompt: the agent cannot read Jira issues,
  // so with only the key it would guess what the issue is about.
  // (The user can already see this issue, so returning its text is safe.)
  const empty = { issueKey: issue.key, issueText: text, conflicts: [], related: [], hiddenNoAccess: 0, unverified: 0, hiddenNotRelevant: 0 };
  if (extractKeywords(text).length === 0) return empty; // nothing meaningful to search for

  const hidden = await getNotRelevant(issue.id);
  const outcome = await runConflictCheck(
    { text, scope: { projectKey: issue.projectKey }, limit: PANEL_LIMIT, hiddenIds: hiddenIdSet(hidden) },
    { findCandidates: findConflictCandidates, canView: makeAccessChecker() },
  );
  const items = outcome.judged.map(toConflictItem);
  // Counts only in logs, never issue text.
  console.log(`[panel] issue=${issue.key} results=${items.length} hiddenNoAccess=${outcome.hiddenNoAccess} unverified=${outcome.unverified} ms=${Date.now() - startedAt}`);
  return {
    ...empty,
    conflicts: items.filter((i) => i.verdict === 'possible conflict'),
    related: items.filter((i) => i.verdict !== 'possible conflict'),
    hiddenNoAccess: outcome.hiddenNoAccess,
    unverified: outcome.unverified,
    hiddenNotRelevant: outcome.hiddenNotRelevant,
  };
});

/**
 * markNotRelevant({ decisionId }) -> { ok: true }
 * Hides one decision on this issue, for everyone, and remembers it.
 */
resolver.define('markNotRelevant', async ({ payload, context }) => {
  const decisionId = payload?.decisionId;
  if (!isDecisionId(decisionId)) throw new Error('Invalid decision id.');
  const issue = issueFromContext(context);
  // Only people who can see the issue may change what its panel shows.
  if (!(await readIssueAsUser(issue.key))) throw new Error('You do not have permission to view this issue.');

  const map = await getNotRelevant(issue.id);
  const next = markNotRelevant(map, decisionId, { by: context?.accountId || null, at: new Date().toISOString() });
  if (next !== map) await saveNotRelevant(issue.id, next);
  return { ok: true };
});

/**
 * showHidden() -> { ok: true }
 * Clears all "Not relevant" marks on this issue (undo).
 */
resolver.define('showHidden', async ({ context }) => {
  const issue = issueFromContext(context);
  if (!(await readIssueAsUser(issue.key))) throw new Error('You do not have permission to view this issue.');
  await saveNotRelevant(issue.id, {});
  return { ok: true };
});

export const handler = resolver.getDefinitions();

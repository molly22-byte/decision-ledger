/**
 * The heart of auto-capture: given one fetched page or comment, detect its
 * decisions and create / update / skip records. No Forge APIs are used here
 * directly; storage is passed in as `deps`, so tests can use an in-memory
 * fake (see test/capture.test.js) and the queue consumer passes real storage.
 */

import { createDecision } from '../model/decision.js';
import { applyUpdate } from '../model/decisionChanges.js';
import { detectDecisions } from './detector.js';
import { buildCapturedInput } from './extractor.js';
import { planCapture, sourceKey } from './dedupe.js';

// Keep each run small: at most this many decisions are saved per page/comment
// (a storage transaction holds at most 25 writes; we also write the index).
export const MAX_DECISIONS_PER_RUN = 20;

/**
 * @param {object} content  normalised content (see sources.js):
 *   { sourceType, sourceId, title, adf, url, scope, author: {accountId, accountType, displayName},
 *     date, issueKey? }
 * @param {object} deps
 *   loadIndex(key) -> Promise<object|undefined>
 *   getDecision(id) -> Promise<object|null>
 *   saveCapture(decisions[], key, index) -> Promise   (one transaction)
 *   now() -> Date
 * @returns {Promise<{skipped?: string, created: number, updated: number, unchanged: number, trimmed: number}>}
 */
export async function processContent(content, deps) {
  const summary = { created: 0, updated: 0, unchanged: 0, trimmed: 0 };

  // Never capture what an app wrote (including this app): avoids loops.
  if (content.author?.accountType === 'app') return { ...summary, skipped: 'written by an app' };

  let items = detectDecisions(content.adf);
  if (items.length > MAX_DECISIONS_PER_RUN) {
    summary.trimmed = items.length - MAX_DECISIONS_PER_RUN;
    items = items.slice(0, MAX_DECISIONS_PER_RUN);
  }

  const key = sourceKey(content.sourceType, content.sourceId);
  const previous = (await deps.loadIndex(key)) || {};
  const plan = planCapture(previous, items, content);
  summary.unchanged = plan.unchanged.length;

  // Nothing new or changed: don't write anything.
  if (plan.creates.length === 0 && plan.updates.length === 0) return summary;

  const meta = {
    sourceType: content.sourceType,
    sourceId: content.sourceId,
    url: content.url,
    scope: content.scope,
    author: content.author,
    date: content.date,
    issueKey: content.issueKey,
  };
  const toSave = [];

  for (const { decisionId, item } of plan.creates) {
    toSave.push(createDecision(buildCapturedInput(item, meta), { newId: () => decisionId, now: deps.now }));
    summary.created += 1;
  }

  for (const { decisionId, item } of plan.updates) {
    const fresh = buildCapturedInput(item, meta);
    const existing = await deps.getDecision(decisionId);
    if (!existing) {
      // The record was removed somehow: recreate it under the same id.
      toSave.push(createDecision(fresh, { newId: () => decisionId, now: deps.now }));
      summary.created += 1;
      continue;
    }
    // Update the text (title, rationale, issues) but keep the status the
    // team chose (e.g. a dismissed decision stays dismissed).
    const who = {
      by: content.author?.displayName || 'Unknown user',
      byAccountId: content.author?.accountId || null,
      at: content.date || deps.now().toISOString(),
      note: `Source ${content.sourceType === 'jira-comment' ? 'comment' : 'page'} was edited`,
    };
    const { decision, changed } = applyUpdate(
      existing,
      { title: fresh.title, rationale: fresh.rationale, affects: fresh.affects },
      who,
    );
    if (changed.length > 0) {
      toSave.push({ ...decision, source: { ...decision.source, excerpt: fresh.source.excerpt } });
      summary.updated += 1;
    } else {
      summary.unchanged += 1;
    }
  }

  await deps.saveCapture(toSave, key, plan.nextIndex);
  return summary;
}

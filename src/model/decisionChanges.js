/**
 * Changing decisions: updates, history entries and "replace with a new one".
 *
 * All functions here are pure: they take a decision and return a NEW decision
 * object (never modifying the one passed in). Saving is the store's job.
 * Tested in test/decisionChanges.test.js.
 *
 * Every change adds one history entry:
 *   { at: "2026-12-16T09:00:00.000Z", by: "Priya Sharma", byAccountId: "…",
 *     changes: ["status: active → dismissed"], note: "We moved to Teams" }
 */

import { normalizeTags } from './keywords.js';

// Keep history bounded so a decision always fits in one storage record.
export const MAX_HISTORY = 50;
const SNIPPET = 80; // characters of old/new text quoted in history

/** Shortens long text for history lines: "Reporting needs SQL jo…" */
function snippet(text) {
  if (!text) return 'none';
  const s = String(text);
  return s.length > SNIPPET ? `${s.slice(0, SNIPPET - 1)}…` : s;
}

/** Builds one history entry. */
export function historyEntry({ at, by, byAccountId, changes, note }) {
  return {
    at,
    by: by || 'Unknown user',
    byAccountId: byAccountId || null,
    changes,
    note: note || null,
  };
}

/** Appends an entry and keeps only the newest MAX_HISTORY entries. */
function appendHistory(history, entry) {
  return [...(history || []), entry].slice(-MAX_HISTORY);
}

/** Stamps "who changed it, when" and appends the history entry. */
function stamp(decision, changes, { by, byAccountId, at, note }) {
  return {
    ...decision,
    updatedAt: at,
    updatedBy: by || 'Unknown user',
    history: appendHistory(decision.history, historyEntry({ at, by, byAccountId, changes, note })),
  };
}

/**
 * Applies the requested changes to a decision.
 *
 * Only fields that are given AND actually different count as changes.
 * - title, rationale, status, sourceUrl: replaced
 * - tags: replaced by the new list
 * - affects: issue keys are ADDED to the existing list
 *
 * @param {object} decision   the current decision
 * @param {object} changes    { title?, rationale?, status?, tags?, sourceUrl?, affects?: string[] }
 * @param {object} who        { by, byAccountId, at (ISO date), note }
 * @returns {{ decision: object, changed: string[] }}  changed=[] means nothing to do
 */
export function applyUpdate(decision, changes, who) {
  const next = { ...decision, source: { ...decision.source } };
  const changed = [];

  if (changes.title !== undefined && changes.title !== decision.title) {
    changed.push(`title: "${snippet(decision.title)}" → "${snippet(changes.title)}"`);
    next.title = changes.title;
  }
  if (changes.rationale !== undefined && changes.rationale !== decision.rationale) {
    changed.push(`rationale: "${snippet(decision.rationale)}" → "${snippet(changes.rationale)}"`);
    next.rationale = changes.rationale;
  }
  if (changes.status !== undefined && changes.status !== decision.status) {
    changed.push(`status: ${decision.status} → ${changes.status}`);
    next.status = changes.status;
  }
  if (changes.tags !== undefined) {
    const tags = normalizeTags(changes.tags);
    if (tags.length > 0 && tags.join(',') !== (decision.tags || []).join(',')) {
      changed.push(`tags: ${(decision.tags || []).join(', ') || 'none'} → ${tags.join(', ')}`);
      next.tags = tags;
    }
  }
  if (changes.sourceUrl !== undefined && changes.sourceUrl !== decision.source?.url) {
    changed.push(`source link: ${decision.source?.url || 'none'} → ${changes.sourceUrl}`);
    next.source.url = changes.sourceUrl;
  }
  if (Array.isArray(changes.affects)) {
    const current = decision.affects || [];
    const added = changes.affects.filter((k) => !current.includes(k));
    if (added.length > 0) {
      changed.push(`affects: added ${added.join(', ')}`);
      next.affects = [...current, ...added];
    }
  }

  if (changed.length === 0) return { decision, changed };
  return { decision: stamp(next, changed, who), changed };
}

/**
 * Links a replacement: the old decision becomes "superseded" and points to the
 * new one; the new one points back to the old one. Both get a history entry.
 *
 * @param {object} oldDecision
 * @param {object} newDecision  freshly created (createDecision), not saved yet
 * @param {object} who          { by, byAccountId, at, note }
 * @returns {{ oldDecision: object, newDecision: object }}
 */
export function supersede(oldDecision, newDecision, who) {
  const oldChanges = [`status: ${oldDecision.status} → superseded`, `replaced by "${snippet(newDecision.title)}"`];
  const updatedOld = stamp({ ...oldDecision, status: 'superseded', supersededBy: newDecision.id }, oldChanges, who);

  const linkedNew = {
    ...newDecision,
    supersedes: oldDecision.id,
    history: appendHistory(
      newDecision.history,
      historyEntry({ ...who, changes: [`created to replace "${snippet(oldDecision.title)}"`] }),
    ),
  };
  return { oldDecision: updatedOld, newDecision: linkedNew };
}

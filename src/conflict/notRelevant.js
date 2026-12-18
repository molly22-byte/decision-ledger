/**
 * "Not relevant" marks for the Jira issue panel (Phase 3).
 *
 * When someone clicks "Not relevant" on a decision in an issue's panel, that
 * decision is hidden on THAT issue for everyone, and stays hidden. We keep one
 * small map per issue in Forge storage (see decisionStore.getNotRelevant):
 *
 *   { "<decisionId>": { by: "<accountId>", at: "<ISO date>" }, ... }
 *
 * Pure functions — tested in test/notRelevant.test.js.
 */

// Decision ids: letters, digits, - and _ (captured ids are cut at 200 chars, see capture/dedupe.js).
const DECISION_ID_RE = /^[A-Za-z0-9_-]{1,200}$/;
// Keeps one issue's record small; far more than anyone will click.
export const MAX_HIDDEN_PER_ISSUE = 200;

/** Is this a plausible decision id? (Inputs from the browser are untrusted.) */
export const isDecisionId = (id) => typeof id === 'string' && DECISION_ID_RE.test(id);

/**
 * Returns a NEW map with the decision marked "not relevant".
 * Marking twice keeps the first mark (who/when it was first hidden).
 */
export function markNotRelevant(map, decisionId, { by, at }) {
  const current = map && typeof map === 'object' ? map : {};
  if (!isDecisionId(decisionId)) throw new Error('invalid decision id');
  if (current[decisionId]) return current;
  if (Object.keys(current).length >= MAX_HIDDEN_PER_ISSUE) throw new Error('too many hidden decisions on this issue');
  return { ...current, [decisionId]: { by: by || null, at } };
}

/** The hidden decision ids as a Set, for runConflictCheck({ hiddenIds }). */
export const hiddenIdSet = (map) => new Set(Object.keys(map && typeof map === 'object' ? map : {}));

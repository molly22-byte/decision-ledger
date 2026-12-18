/**
 * The conflict check shared by the Rovo action (checkConflict), the Jira
 * issue panel and the evaluation (eval/):
 *
 *   1. find candidate decisions with the existing keyword search
 *      (active only; superseded matches swapped for their replacement)
 *   2. drop decisions the current user may not see (Part 3 permissions)
 *   3. drop decisions marked "Not relevant" on this issue (panel only)
 *   4. judge each one with the pure rules in src/model/conflict.js
 *   5. drop weak "related" matches (fewer than RELATED_MIN_TERMS topic words
 *      in common; candidates without matchedTerms are kept)
 *   6. possible conflicts first, then related; cut to `limit`
 *
 * Storage and permission checks are passed in (`deps`), so this file has no
 * Forge imports and is unit-tested in test/conflictCheck.test.js.
 */

import { judgeConflict, sortByVerdict, VERDICT_CONFLICT, RELATED_MIN_TERMS } from '../model/conflict.js';

// How many search matches we judge before cutting to `limit`: a conflicting
// decision is not always the best keyword match, so we look a bit wider.
export const CANDIDATE_POOL = 10;

/**
 * @param {object} input
 * @param {string} input.text
 * @param {object} [input.scope]        { projectKey?, spaceKey? } boosts ranking only
 * @param {number} [input.limit=3]
 * @param {Set<string>} [input.hiddenIds]  decision ids marked "Not relevant"
 * @param {object} deps
 * @param {(text, scope, max) => Promise<{decision, replaced}[]>} deps.findCandidates
 * @param {(decision) => Promise<'yes'|'no'|'unknown'>} [deps.canView]  default: everyone sees everything
 * @returns {Promise<{ judged: object[], hiddenNoAccess: number, unverified: number, hiddenNotRelevant: number }>}
 */
export async function runConflictCheck({ text, scope = {}, limit = 3, hiddenIds = new Set() }, deps) {
  const canView = deps.canView || (async () => 'yes');
  const candidates = await deps.findCandidates(text, scope, CANDIDATE_POOL);

  // Permission checks run in parallel; one failure never breaks the whole check.
  const access = await Promise.all(
    candidates.map(async (c) => {
      const [current, old] = await Promise.all([
        canView(c.decision).catch(() => 'unknown'),
        c.replaced ? canView(c.replaced).catch(() => 'unknown') : 'yes',
      ]);
      return { current, old };
    }),
  );

  let hiddenNoAccess = 0;
  let unverified = 0;
  let hiddenNotRelevant = 0;
  const visible = [];
  candidates.forEach((c, i) => {
    const { current, old } = access[i];
    if (current === 'no') return void (hiddenNoAccess += 1);
    if (current !== 'yes') return void (unverified += 1); // fail closed: can't check -> don't show
    if (hiddenIds.has(c.decision.id)) return void (hiddenNotRelevant += 1);
    // Only mention the replaced decision if the user may see it too.
    visible.push({ decision: c.decision, replaced: old === 'yes' ? c.replaced : null, matchedTerms: c.matchedTerms });
  });

  const strongEnough = (j) =>
    j.verdict === VERDICT_CONFLICT || !Array.isArray(j.matchedTerms) || j.matchedTerms.length >= RELATED_MIN_TERMS;
  const judged = sortByVerdict(visible.map((c) => ({ ...c, ...judgeConflict(text, c) })).filter(strongEnough))
    .slice(0, limit)
    .map(({ matchedTerms, ...rest }) => rest); // internal detail, not part of the result
  return { judged, hiddenNoAccess, unverified, hiddenNotRelevant };
}

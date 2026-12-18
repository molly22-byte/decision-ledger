/**
 * Rovo action: searchDecisions (manifest action key) -> function search-decisions-fn -> index.searchDecisions
 *
 * Answers "was this already decided?" questions, e.g.
 *   "Did we decide anything about databases?"
 * Rovo turns the question into keywords (query), we rank stored decisions and
 * return the best matches — or an explicit "no_matching_decisions" result.
 *
 * Status rules: only "active" decisions are returned by default. Superseded
 * matches come back separately with the decision that replaced them; dismissed
 * and proposed ones are only counted. includeAll=true returns every status.
 *
 * Special case: query "*" lists the most recent decisions ("Show recent decisions").
 */

import { searchDecisions as searchStore, listRecentDecisions } from '../store/decisionStore.js';
import { validateSearchInput, readIncludeAll } from './validation.js';
import { readInvocationContext } from './invocationContext.js';
import { makeAccessChecker, filterVisible } from '../permissions/sourceAccess.js';
import { decisionsFound, invalidInput, noMatchingDecisions, storageError } from './results.js';

export async function searchDecisions(payload, context) {
  const check = validateSearchInput(payload);
  if (!check.ok) return invalidInput(check.errors);
  const { query, listAll, limit, scope: explicitScope } = check.value;
  const includeAll = readIncludeAll(payload);

  // Scope only boosts ranking. Explicit inputs win; otherwise use where the user is.
  const where = readInvocationContext(payload, context);
  const hasExplicitScope = Boolean(explicitScope.projectKey || explicitScope.spaceKey);
  const scope = hasExplicitScope ? explicitScope : { projectKey: where.projectKey, spaceKey: where.spaceKey };

  let found;
  let hiddenNoAccess = 0;
  try {
    // Read a few extra, because some may be hidden by the permission check.
    const want = Math.min(limit * 2, 40);
    found = listAll
      ? { decisions: await listRecentDecisions(scope, want, { includeAll }), superseded: [], hiddenCount: 0 }
      : await searchStore(query, scope, want, { includeAll });

    // Phase 3: only decisions whose source page/issue the user can view.
    const canView = makeAccessChecker();
    const access = await filterVisible(found.decisions, canView);
    hiddenNoAccess = access.hiddenNoAccess + access.unverified;
    const superseded = [];
    for (const note of found.superseded) {
      if ((await canView(note.decision)) !== 'yes') continue;
      const replacementVisible = note.replacedBy && (await canView(note.replacedBy)) === 'yes';
      superseded.push({ ...note, replacedBy: replacementVisible ? note.replacedBy : null });
    }
    found = { ...found, decisions: access.visible.slice(0, limit), superseded };
  } catch (err) {
    if (err?.name === 'NEEDS_AUTHENTICATION_ERR') throw err; // let Forge ask for consent
    console.error(`[searchDecisions] storage query failed: ${err.message}`);
    return storageError();
  }

  const label = listAll ? 'recent decisions' : query;
  console.log(
    `[searchDecisions] query="${query}" includeAll=${includeAll} matches=${found.decisions.length} superseded=${found.superseded.length} hidden=${found.hiddenCount}`,
  );
  const result = found.decisions.length === 0 ? noMatchingDecisions(label, found) : decisionsFound(found.decisions, label, found);
  if (hiddenNoAccess > 0) result.hiddenNoAccessCount = hiddenNoAccess;
  return result;
}

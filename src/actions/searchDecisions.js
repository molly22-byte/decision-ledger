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
  try {
    found = listAll
      ? { decisions: await listRecentDecisions(scope, limit, { includeAll }), superseded: [], hiddenCount: 0 }
      : await searchStore(query, scope, limit, { includeAll });
  } catch (err) {
    console.error(`[searchDecisions] storage query failed: ${err.message}`);
    return storageError();
  }

  const label = listAll ? 'recent decisions' : query;
  console.log(
    `[searchDecisions] query="${query}" includeAll=${includeAll} matches=${found.decisions.length} superseded=${found.superseded.length} hidden=${found.hiddenCount}`,
  );
  if (found.decisions.length === 0) return noMatchingDecisions(label, found);
  return decisionsFound(found.decisions, label, found);
}

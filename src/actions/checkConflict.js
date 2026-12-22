/**
 * Rovo action: checkConflict (manifest action key) -> function check-conflict-fn -> index.checkConflict
 *
 * "Does this proposal go against something we already decided?"
 *   e.g. text = "Move client chats to Slack"
 *
 * Steps (see src/conflict/runConflictCheck.js):
 *   - find related ACTIVE decisions with the existing keyword search; a
 *     superseded match is replaced by the decision that replaced it; dismissed
 *     and proposed decisions are ignored
 *   - hide decisions whose source page/issue the current user cannot view
 *   - label each "possible conflict" (clear evidence only) or "related", with
 *     a short reason (rules in src/model/conflict.js)
 *
 * Rovo then judges the returned decisions in context; the agent prompt tells
 * it never to claim a conflict the decisions don't support.
 */

import { findConflictCandidates } from '../store/decisionStore.js';
import { makeAccessChecker } from '../permissions/sourceAccess.js';
import { runConflictCheck } from '../conflict/runConflictCheck.js';
import { validateConflictInput } from './validation.js';
import { readInvocationContext } from './invocationContext.js';
import { conflictCheckResult, invalidInput, storageError } from './results.js';

export async function checkConflict(payload, context) {
  // Start time, so the log line can say how long the check took (ms).
  const startedAt = Date.now();
  const check = validateConflictInput(payload);
  if (!check.ok) return invalidInput(check.errors);
  const { text, limit, scope: explicitScope } = check.value;

  // Scope only boosts ranking. Explicit inputs win; otherwise use where the user is.
  const where = readInvocationContext(payload, context);
  const hasExplicitScope = Boolean(explicitScope.projectKey || explicitScope.spaceKey);
  const scope = hasExplicitScope ? explicitScope : { projectKey: where.projectKey, spaceKey: where.spaceKey };

  let outcome;
  try {
    outcome = await runConflictCheck(
      { text, scope, limit },
      { findCandidates: findConflictCandidates, canView: makeAccessChecker() },
    );
  } catch (err) {
    // Forge shows its own consent prompt for this one; don't hide it.
    if (err?.name === 'NEEDS_AUTHENTICATION_ERR') throw err;
    console.error(`[checkConflict] failed: ${err.message}`);
    return storageError();
  }

  const conflicts = outcome.judged.filter((j) => j.verdict === 'possible conflict').length;
  // Log counts only, never the user's text (it may be sensitive).
  console.log(
    `[checkConflict] results=${outcome.judged.length} conflicts=${conflicts} hiddenNoAccess=${outcome.hiddenNoAccess} unverified=${outcome.unverified} ms=${Date.now() - startedAt}`,
  );
  return conflictCheckResult(outcome.judged, outcome);
}

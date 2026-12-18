/**
 * Rovo action: updateDecision (manifest action key) -> function update-decision-fn -> index.updateDecision
 *
 * Changes an existing decision, or replaces it with a new one. Examples:
 *   "Change the rationale of the Postgres decision to …"   (update)
 *   "Dismiss the Slack decision"                           (status -> dismissed)
 *   "Confirm the proposed decision about releases"          (status -> active)
 *   "Replace the release decision with: release weekly …"  (replace=true)
 *
 * Safety rules:
 *  - The action verb is UPDATE, and the agent prompt makes Rovo show the change
 *    to the user before calling us.
 *  - We never guess: if a query matches several decisions we return the
 *    candidates and change nothing. With a decisionId there's no ambiguity.
 *  - Every change records who, when, what and why in the decision's history.
 */

import { randomUUID } from 'node:crypto';
import { createDecision } from '../model/decision.js';
import { applyUpdate, supersede } from '../model/decisionChanges.js';
import { getDecision, saveDecision, saveDecisionsTogether, searchDecisions } from '../store/decisionStore.js';
import { validateUpdateInput } from './validation.js';
import { makeAccessChecker, filterVisible } from '../permissions/sourceAccess.js';
import { readInvocationContext } from './invocationContext.js';
import { getCurrentUserDisplayName } from './currentUser.js';
import {
  decisionNotFound,
  decisionReplaced,
  decisionUpdated,
  invalidInput,
  multipleMatches,
  noChanges,
  storageError,
} from './results.js';

// How many candidates we look at when a query is used instead of an id.
const CANDIDATE_LIMIT = 5;

/**
 * Finds the one decision to change.
 * @returns {Promise<{decision?: object, response?: object}>} either the decision,
 *          or a ready-made response for Rovo (not found / multiple matches).
 */
async function findTarget({ decisionId, query }) {
  // Phase 3: a decision whose source the user can't view is treated as not
  // found, so its existence isn't revealed (see src/permissions/sourceAccess.js).
  const canView = makeAccessChecker();
  if (decisionId) {
    const decision = await getDecision(decisionId);
    return decision && (await canView(decision)) === 'yes'
      ? { decision }
      : { response: decisionNotFound(`id "${decisionId}"`) };
  }
  // Any status can be updated (e.g. confirming a proposed one), so includeAll.
  const found = await searchDecisions(query, {}, CANDIDATE_LIMIT, { includeAll: true });
  const { visible: decisions } = await filterVisible(found.decisions, canView);
  if (decisions.length === 0) return { response: decisionNotFound(`"${query}"`) };
  if (decisions.length > 1) return { response: multipleMatches(decisions, query) };
  return { decision: decisions[0] };
}

export async function updateDecision(payload, context) {
  const check = validateUpdateInput(payload);
  if (!check.ok) return invalidInput(check.errors);
  const { decisionId, query, replace, changes, note } = check.value;

  const where = readInvocationContext(payload, context);

  try {
    const target = await findTarget({ decisionId, query });
    if (target.response) return target.response;
    const current = target.decision;

    // Who is making the change (always from the platform, never from inputs).
    const who = {
      by: (await getCurrentUserDisplayName(where.product)) || 'Unknown user',
      byAccountId: where.accountId,
      at: new Date().toISOString(),
      note,
    };

    if (replace) {
      if (current.status === 'superseded') {
        return invalidInput([`"${current.title}" was already replaced (supersededBy ${current.supersededBy}); update that decision instead`]);
      }
      // The new decision is decided by the person replacing it, keeps the old
      // scope, and takes the new title/rationale (+ optional tags/source/affects).
      const fresh = createDecision(
        {
          title: changes.title,
          rationale: changes.rationale,
          status: 'active',
          confidence: 1.0,
          captureMethod: 'manual',
          decidedBy: who.by,
          decidedByAccountId: who.byAccountId,
          decidedAt: who.at,
          source: { type: 'manual', url: changes.sourceUrl || where.url },
          scope: current.scope,
          tags: changes.tags,
          affects: [...new Set([...(current.affects || []), ...(changes.affects || [])])],
        },
        { newId: randomUUID, now: () => new Date(who.at) },
      );
      const linked = supersede(current, fresh, who);
      // Save both in one transaction so they can't end up half-linked.
      await saveDecisionsTogether([linked.newDecision, linked.oldDecision]);
      console.log(`[updateDecision] replaced ${current.id} with ${linked.newDecision.id}`);
      return decisionReplaced(linked.oldDecision, linked.newDecision);
    }

    const { decision: updated, changed } = applyUpdate(current, changes, who);
    if (changed.length === 0) return noChanges(current);
    await saveDecision(updated);
    console.log(`[updateDecision] updated ${updated.id}: ${changed.join('; ')}`);
    return decisionUpdated(updated, changed, note);
  } catch (err) {
    if (err?.name === 'NEEDS_AUTHENTICATION_ERR') throw err; // let Forge ask for consent
    console.error(`[updateDecision] failed: ${err.message}`);
    return storageError();
  }
}

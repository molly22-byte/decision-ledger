/**
 * Rovo action: listProposed (manifest action key) -> function list-proposed-fn -> index.listProposed
 *
 * Lists auto-captured decisions with status "proposed" (found by phrase
 * matching, e.g. "we decided to …") so a person can confirm or dismiss them.
 * Confirming/dismissing is done with updateDecision (status active/dismissed).
 */

import { listByStatus } from '../store/decisionStore.js';
import { validateListProposedInput } from './validation.js';
import { invalidInput, noProposed, proposedFound, storageError } from './results.js';

export async function listProposed(payload) {
  const check = validateListProposedInput(payload);
  if (!check.ok) return invalidInput(check.errors);
  const { limit, scope } = check.value;

  let decisions;
  try {
    decisions = await listByStatus('proposed', scope, limit);
  } catch (err) {
    console.error(`[listProposed] storage query failed: ${err.message}`);
    return storageError();
  }

  console.log(`[listProposed] scope=${JSON.stringify(scope)} found=${decisions.length}`);
  return decisions.length === 0 ? noProposed() : proposedFound(decisions);
}

/**
 * Rovo action: listProposed (manifest action key) -> function list-proposed-fn -> index.listProposed
 *
 * Lists auto-captured decisions with status "proposed" (found by phrase
 * matching, e.g. "we decided to …") so a person can confirm or dismiss them.
 * Confirming/dismissing is done with updateDecision (status active/dismissed).
 */

import { listByStatus } from '../store/decisionStore.js';
import { validateListProposedInput } from './validation.js';
import { makeAccessChecker, filterVisible } from '../permissions/sourceAccess.js';
import { invalidInput, noProposed, proposedFound, storageError } from './results.js';

export async function listProposed(payload) {
  const check = validateListProposedInput(payload);
  if (!check.ok) return invalidInput(check.errors);
  const { limit, scope } = check.value;

  let decisions;
  let hidden = 0;
  try {
    // Read a few extra, because some may be hidden by the permission check.
    const stored = await listByStatus('proposed', scope, limit * 2);
    // Phase 3: only decisions whose source page/issue the user can view.
    const access = await filterVisible(stored, makeAccessChecker());
    decisions = access.visible.slice(0, limit);
    hidden = access.hiddenNoAccess + access.unverified;
  } catch (err) {
    if (err?.name === 'NEEDS_AUTHENTICATION_ERR') throw err; // let Forge ask for consent
    console.error(`[listProposed] storage query failed: ${err.message}`);
    return storageError();
  }

  console.log(`[listProposed] scope=${JSON.stringify(scope)} found=${decisions.length} hiddenNoAccess=${hidden}`);
  const result = decisions.length === 0 ? noProposed() : proposedFound(decisions);
  if (hidden > 0) result.hiddenNoAccessCount = hidden;
  return result;
}

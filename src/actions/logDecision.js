/**
 * Rovo action: logDecision (manifest action key) -> function log-decision-fn -> index.logDecision
 *
 * Saves a decision the user states in chat, e.g.
 *   "Log decision: we use Postgres, not MongoDB, because reporting needs SQL joins"
 *
 * Flow: validate inputs -> fill defaults from the platform context
 *       -> build a Decision -> save it -> return a short summary to Rovo.
 */

import { randomUUID } from 'node:crypto';
import { createDecision } from '../model/decision.js';
import { saveDecision } from '../store/decisionStore.js';
import { validateLogDecisionInput } from './validation.js';
import { readInvocationContext } from './invocationContext.js';
import { getCurrentUserDisplayName } from './currentUser.js';
import { decisionLogged, invalidInput, storageError } from './results.js';

export async function logDecision(payload, context) {
  const check = validateLogDecisionInput(payload);
  if (!check.ok) return invalidInput(check.errors);
  const input = check.value;

  const where = readInvocationContext(payload, context);

  // Who decided? Use the name Rovo extracted from the chat if there is one;
  // otherwise it's the person logging it (the current user).
  let decidedBy = input.decidedBy;
  let decidedByAccountId = null;
  if (!decidedBy) {
    decidedByAccountId = where.accountId;
    decidedBy = (await getCurrentUserDisplayName(where.product)) || 'Unknown user';
  }

  // Scope: explicit inputs win; otherwise the project/space the user is in.
  const hasExplicitScope = Boolean(input.scope.projectKey || input.scope.spaceKey);
  const scope = hasExplicitScope ? input.scope : { projectKey: where.projectKey, spaceKey: where.spaceKey };

  const decision = createDecision(
    {
      title: input.title,
      rationale: input.rationale,
      status: 'active', // manual logs are agreed decisions
      confidence: 1.0, // a human told us directly
      captureMethod: 'manual',
      decidedBy,
      decidedByAccountId,
      // Source link: given explicitly, or the page/issue the chat is opened on.
      source: { type: 'manual', url: input.sourceUrl || where.url },
      scope,
      tags: input.tags,
      affects: where.issueKey ? [where.issueKey] : [],
    },
    { newId: randomUUID, now: () => new Date() },
  );

  try {
    await saveDecision(decision);
  } catch (err) {
    console.error(`[logDecision] failed to save decision: ${err.message}`);
    return storageError();
  }

  console.log(`[logDecision] saved ${decision.id} "${decision.title}" tags=${decision.tags.join(',')}`);
  return decisionLogged(decision);
}

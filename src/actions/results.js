/**
 * Shapes what our actions send back to Rovo.
 *
 * Rovo turns whatever we return into a chat answer, so we keep results short,
 * flat and explicit. Every result has a `result` field that tells Rovo what
 * happened in one word, plus a human-readable `message`.
 *
 * Pure functions — tested in test/results.test.js.
 */

// How many recent history entries we send back with a decision.
const HISTORY_IN_CITATION = 5;

/**
 * The compact view of a decision that Rovo should quote.
 * Update-related fields are only included when they have a value, so
 * never-changed decisions stay short.
 */
export function toCitation(decision) {
  const citation = {
    id: decision.id,
    title: decision.title,
    rationale: decision.rationale,
    status: decision.status,
    decidedBy: decision.decidedBy,
    decidedAt: decision.decidedAt,
    sourceUrl: decision.source?.url || null,
    tags: decision.tags,
    projectKey: decision.scope?.projectKey || null,
    spaceKey: decision.scope?.spaceKey || null,
  };
  if (decision.updatedAt) citation.updatedAt = decision.updatedAt;
  if (decision.updatedBy) citation.updatedBy = decision.updatedBy;
  if (decision.supersedes) citation.supersedes = decision.supersedes;
  if (decision.supersededBy) citation.supersededBy = decision.supersededBy;
  if (decision.history?.length) citation.history = decision.history.slice(-HISTORY_IN_CITATION);
  // Auto-captured decisions: say how they were found and quote the source text.
  if (decision.captureMethod && decision.captureMethod !== 'manual') {
    citation.captureMethod = decision.captureMethod;
    citation.confidence = decision.confidence;
    if (decision.source?.excerpt) citation.sourceExcerpt = decision.source.excerpt;
  }
  return citation;
}

// --- listProposed results ----------------------------------------------------------

export function proposedFound(decisions) {
  return {
    result: 'proposed_decisions',
    message: `${decisions.length} decision(s) are waiting for review.`,
    count: decisions.length,
    decisions: decisions.map(toCitation),
  };
}

export function noProposed() {
  return {
    result: 'no_proposed_decisions',
    message: 'No decisions are waiting for review.',
    count: 0,
    decisions: [],
  };
}

export function invalidInput(errors) {
  return {
    result: 'invalid_input',
    message: `Some inputs need fixing: ${errors.join('; ')}.`,
    errors,
  };
}

export function decisionLogged(decision) {
  return {
    result: 'decision_logged',
    message: `Logged decision "${decision.title}".`,
    decision: toCitation(decision),
  };
}

/**
 * @param {object[]} decisions
 * @param {string} query
 * @param {object} [extra]  { superseded: [{decision, replacedBy}], hiddenCount }
 */
export function decisionsFound(decisions, query, { superseded = [], hiddenCount = 0 } = {}) {
  const result = {
    result: 'decisions_found',
    message: `Found ${decisions.length} matching decision(s) for "${query}".`,
    count: decisions.length,
    decisions: decisions.map(toCitation),
  };
  if (superseded.length > 0) result.supersededMatches = superseded.map(toSupersededNote);
  if (hiddenCount > 0) result.hiddenNonActiveCount = hiddenCount;
  return result;
}

/**
 * Explicit "nothing found". If only superseded or dismissed decisions matched,
 * we say so, so Rovo can point to the replacement or offer includeAll.
 */
export function noMatchingDecisions(query, { superseded = [], hiddenCount = 0 } = {}) {
  const result = {
    result: 'no_matching_decisions',
    message: `No matching active decisions found for "${query}". Nothing current has been recorded about this.`,
    count: 0,
    decisions: [],
  };
  if (superseded.length > 0) {
    result.supersededMatches = superseded.map(toSupersededNote);
    result.message += ' Some older decisions about this were replaced; see supersededMatches.';
  }
  if (hiddenCount > 0) {
    result.hiddenNonActiveCount = hiddenCount;
    result.message += ` ${hiddenCount} dismissed or proposed decision(s) match; search with includeAll to see them.`;
  }
  return result;
}

/** A superseded match plus the decision that replaced it. */
function toSupersededNote({ decision, replacedBy }) {
  return {
    superseded: toCitation(decision),
    replacedBy: replacedBy ? toCitation(replacedBy) : null,
  };
}

// --- updateDecision results -------------------------------------------------------

export function decisionUpdated(decision, changed, note) {
  return {
    result: 'decision_updated',
    message: `Updated decision "${decision.title}": ${changed.join('; ')}.`,
    changes: changed,
    note: note || null,
    decision: toCitation(decision),
  };
}

export function decisionReplaced(oldDecision, newDecision) {
  return {
    result: 'decision_replaced',
    message: `Replaced "${oldDecision.title}" with "${newDecision.title}". The old decision is now superseded.`,
    oldDecision: toCitation(oldDecision),
    newDecision: toCitation(newDecision),
  };
}

export function noChanges(decision) {
  return {
    result: 'no_changes',
    message: `Decision "${decision.title}" already has these values; nothing was changed.`,
    decision: toCitation(decision),
  };
}

export function decisionNotFound(what) {
  return {
    result: 'decision_not_found',
    message: `No decision found for ${what}. Nothing was changed.`,
  };
}

/** Several decisions match the query: never guess, let the user choose. */
export function multipleMatches(candidates, query) {
  return {
    result: 'multiple_matches',
    message: `${candidates.length} decisions match "${query}". Nothing was changed. Ask the user which one, then call again with its decisionId.`,
    candidates: candidates.map(toCitation),
  };
}

export function storageError() {
  return {
    result: 'error',
    message: 'The decision ledger could not be reached right now. Please try again in a moment.',
  };
}

// --- checkConflict results (Phase 3) -------------------------------------------------

/** One judged decision, as Rovo and the Jira panel see it. */
export function toConflictItem({ decision, replaced, verdict, reason }) {
  const item = {
    id: decision.id,
    title: decision.title,
    rationale: decision.rationale,
    decidedBy: decision.decidedBy,
    decidedAt: decision.decidedAt,
    sourceUrl: decision.source?.url || null,
    verdict,
    reason,
  };
  if (replaced) item.replacedDecision = { id: replaced.id, title: replaced.title, decidedAt: replaced.decidedAt };
  return item;
}

/**
 * @param {object[]} judged  sorted, possible conflicts first (from runConflictCheck)
 * @param {object} [extra]   { hiddenNoAccess, unverified } counts
 */
export function conflictCheckResult(judged, { hiddenNoAccess = 0, unverified = 0 } = {}) {
  const conflicts = judged.filter((j) => j.verdict === 'possible conflict').length;
  const base =
    judged.length === 0
      ? { result: 'no_related_decisions', message: 'No related active decisions were found. Nothing recorded conflicts with this.' }
      : conflicts > 0
        ? {
            result: 'possible_conflicts',
            message: `${conflicts} decision(s) may conflict and ${judged.length - conflicts} are related. Check each one in context before saying there is a conflict.`,
          }
        : {
            result: 'related_decisions',
            message: `${judged.length} related decision(s) found; none clearly conflicts.`,
          };
  const result = { ...base, conflictCount: conflicts, decisions: judged.map(toConflictItem) };
  // Never silently drop decisions: say how many were left out and why.
  if (hiddenNoAccess > 0) result.hiddenNoAccessCount = hiddenNoAccess;
  if (unverified > 0) result.hiddenUnverifiedCount = unverified;
  return result;
}

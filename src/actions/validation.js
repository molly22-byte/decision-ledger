/**
 * Input validation for the Rovo actions.
 *
 * Rovo's AI fills in action inputs from the chat, so values can be missing,
 * have the wrong type ("3" instead of 3), or be empty strings. We check and
 * clean everything here, and return friendly error messages that Rovo can
 * relay to the user, instead of throwing.
 *
 * Pure functions — tested in test/validation.test.js.
 *
 * Every validator returns either
 *   { ok: true,  value: {...cleaned input} }
 *   { ok: false, errors: ["title is required", ...] }
 */

import { extractKeywords } from '../model/keywords.js';
import { STATUSES } from '../model/decision.js';

export const LIMITS = Object.freeze({
  titleMax: 200,
  rationaleMax: 2000,
  decidedByMax: 100,
  urlMax: 2000,
  tagsMax: 500,
  queryMax: 500,
  noteMax: 500,
  affectsMax: 20,
  defaultSearchLimit: 5,
  maxSearchLimit: 20,
});

// Special query meaning "no keywords, just show me the most recent ones".
export const LIST_ALL_QUERY = '*';

// Jira project keys: start with a letter, then letters/digits/underscores.
const PROJECT_KEY_RE = /^[A-Z][A-Z0-9_]{0,99}$/;
// Confluence space keys: letters/digits, personal spaces start with "~".
const SPACE_KEY_RE = /^~?[A-Za-z0-9_-]{1,255}$/;

/** Turns undefined / null / "   " into undefined, and trims strings. */
function clean(value) {
  if (value === undefined || value === null) return undefined;
  const s = String(value).trim();
  return s === '' ? undefined : s;
}

/** True for absolute http(s) URLs. */
export function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Shared checks for the optional projectKey / spaceKey inputs. */
function validateScope(payload, errors) {
  const scope = {};
  const projectKey = clean(payload.projectKey)?.toUpperCase();
  if (projectKey) {
    if (PROJECT_KEY_RE.test(projectKey)) scope.projectKey = projectKey;
    else errors.push(`projectKey "${projectKey}" is not a valid Jira project key (e.g. "PROJ")`);
  }
  const spaceKey = clean(payload.spaceKey);
  if (spaceKey) {
    if (SPACE_KEY_RE.test(spaceKey)) scope.spaceKey = spaceKey;
    else errors.push(`spaceKey "${spaceKey}" is not a valid Confluence space key`);
  }
  return scope;
}

/**
 * Validates the logDecision action inputs.
 * @param {object} payload  raw action payload from Rovo
 */
export function validateLogDecisionInput(payload = {}) {
  const errors = [];

  const title = clean(payload.title);
  if (!title) errors.push('title is required (a short summary of what was decided)');
  else if (title.length > LIMITS.titleMax) errors.push(`title must be at most ${LIMITS.titleMax} characters`);

  const rationale = clean(payload.rationale);
  if (!rationale) errors.push('rationale is required (why this was decided)');
  else if (rationale.length > LIMITS.rationaleMax)
    errors.push(`rationale must be at most ${LIMITS.rationaleMax} characters`);

  const decidedBy = clean(payload.decidedBy);
  if (decidedBy && decidedBy.length > LIMITS.decidedByMax)
    errors.push(`decidedBy must be at most ${LIMITS.decidedByMax} characters`);

  const sourceUrl = clean(payload.sourceUrl);
  if (sourceUrl && (sourceUrl.length > LIMITS.urlMax || !isHttpUrl(sourceUrl)))
    errors.push('sourceUrl must be a full http(s) link, e.g. https://example.atlassian.net/wiki/...');

  const tags = clean(payload.tags);
  if (tags && tags.length > LIMITS.tagsMax) errors.push(`tags must be at most ${LIMITS.tagsMax} characters`);

  const scope = validateScope(payload, errors);

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: { title, rationale, decidedBy, sourceUrl, tags, scope } };
}

/**
 * Validates the searchDecisions action inputs.
 * @param {object} payload  raw action payload from Rovo
 */
export function validateSearchInput(payload = {}) {
  const errors = [];

  const query = clean(payload.query);
  let listAll = false;
  if (!query) {
    errors.push(`query is required (keywords to search for, or "${LIST_ALL_QUERY}" for the most recent decisions)`);
  } else if (query.length > LIMITS.queryMax) {
    errors.push(`query must be at most ${LIMITS.queryMax} characters`);
  } else if (query === LIST_ALL_QUERY) {
    listAll = true;
  } else if (extractKeywords(query).length === 0) {
    errors.push('query needs at least one meaningful keyword (e.g. "database", "slack", "release")');
  }

  // Rovo may send the limit as a number or as a string like "3".
  let limit = LIMITS.defaultSearchLimit;
  const rawLimit = clean(payload.limit);
  if (rawLimit !== undefined) {
    const n = Number(rawLimit);
    if (!Number.isInteger(n) || n < 1 || n > LIMITS.maxSearchLimit)
      errors.push(`limit must be a whole number between 1 and ${LIMITS.maxSearchLimit}`);
    else limit = n;
  }

  const scope = validateScope(payload, errors);

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: { query, listAll, limit, scope } };
}

// ---------------------------------------------------------------------------
// updateDecision + includeAll
// ---------------------------------------------------------------------------

// Decision ids are UUIDs; accept letters, digits and dashes only.
const DECISION_ID_RE = /^[A-Za-z0-9-]{1,100}$/;
// Jira issue keys such as "PROJ-123".
const ISSUE_KEY_RE = /^[A-Z][A-Z0-9_]*-\d+$/;

/**
 * Reads a yes/no input. Rovo may send true/false or the strings "true"/"false".
 * Anything else counts as false.
 */
export function readBoolean(value) {
  if (value === true) return true;
  if (typeof value === 'string') return ['true', 'yes'].includes(value.trim().toLowerCase());
  return false;
}

/** The optional includeAll input of searchDecisions. */
export function readIncludeAll(payload = {}) {
  return readBoolean(payload?.includeAll);
}

/**
 * Validates the updateDecision action inputs.
 *
 * Which decision: decisionId (preferred) or a keyword query.
 * Two modes:
 *  - update  (default): change any of title, rationale, status, tags,
 *                       sourceUrl, affects. At least one is required.
 *  - replace (replace=true): title + rationale describe the NEW decision that
 *                       replaces the old one; status can't be set.
 *
 * @returns {{ok: true, value: {decisionId?, query?, replace, changes, note?}} | {ok: false, errors: string[]}}
 */
export function validateUpdateInput(payload = {}) {
  const errors = [];
  payload = payload || {};

  // --- Which decision -------------------------------------------------------
  const decisionId = clean(payload.decisionId);
  const query = clean(payload.query);
  if (decisionId) {
    if (!DECISION_ID_RE.test(decisionId)) errors.push('decisionId is not a valid decision id');
  } else if (!query) {
    errors.push('decisionId or query is required to identify the decision');
  } else if (query === LIST_ALL_QUERY || extractKeywords(query).length === 0) {
    errors.push('query needs at least one meaningful keyword that identifies the decision');
  } else if (query.length > LIMITS.queryMax) {
    errors.push(`query must be at most ${LIMITS.queryMax} characters`);
  }

  const replace = readBoolean(payload.replace);
  const changes = {};

  // --- Text fields ------------------------------------------------------------
  const title = clean(payload.title);
  if (title !== undefined) {
    if (title.length > LIMITS.titleMax) errors.push(`title must be at most ${LIMITS.titleMax} characters`);
    else changes.title = title;
  }
  const rationale = clean(payload.rationale);
  if (rationale !== undefined) {
    if (rationale.length > LIMITS.rationaleMax) errors.push(`rationale must be at most ${LIMITS.rationaleMax} characters`);
    else changes.rationale = rationale;
  }

  // --- Status -----------------------------------------------------------------
  const status = clean(payload.status)?.toLowerCase();
  if (status !== undefined) {
    if (replace) errors.push('status cannot be set when replacing; the old decision becomes "superseded" automatically');
    else if (!STATUSES.includes(status)) errors.push(`status must be one of: ${STATUSES.join(', ')}`);
    else changes.status = status;
  }

  // --- Tags, source, affects ------------------------------------------------
  const tags = clean(payload.tags);
  if (tags !== undefined) {
    if (tags.length > LIMITS.tagsMax) errors.push(`tags must be at most ${LIMITS.tagsMax} characters`);
    else changes.tags = tags;
  }
  const sourceUrl = clean(payload.sourceUrl);
  if (sourceUrl !== undefined) {
    if (sourceUrl.length > LIMITS.urlMax || !isHttpUrl(sourceUrl))
      errors.push('sourceUrl must be a full http(s) link');
    else changes.sourceUrl = sourceUrl;
  }
  const affectsRaw = clean(payload.affects);
  if (affectsRaw !== undefined) {
    const keys = [...new Set(affectsRaw.split(',').map((k) => k.trim().toUpperCase()).filter(Boolean))];
    const bad = keys.filter((k) => !ISSUE_KEY_RE.test(k));
    if (bad.length > 0) errors.push(`affects must be Jira issue keys like "PROJ-123" (invalid: ${bad.join(', ')})`);
    else if (keys.length > LIMITS.affectsMax) errors.push(`affects can list at most ${LIMITS.affectsMax} issue keys`);
    else changes.affects = keys;
  }

  // --- Note ----------------------------------------------------------------------
  const note = clean(payload.note);
  if (note !== undefined && note.length > LIMITS.noteMax) errors.push(`note must be at most ${LIMITS.noteMax} characters`);

  // --- Mode-specific requirements -----------------------------------------
  if (replace) {
    if (title === undefined) errors.push('title of the NEW decision is required when replacing');
    if (rationale === undefined) errors.push('rationale of the NEW decision is required when replacing');
  } else if (Object.keys(changes).length === 0 && errors.length === 0) {
    errors.push('nothing to change: give at least one of title, rationale, status, tags, sourceUrl or affects');
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: { decisionId, query: decisionId ? undefined : query, replace, changes, note } };
}

// ---------------------------------------------------------------------------
// listProposed
// ---------------------------------------------------------------------------

export const PROPOSED_DEFAULT_LIMIT = 10;

/**
 * Validates the listProposed action inputs: optional projectKey / spaceKey
 * and limit (1-20, default 10).
 */
export function validateListProposedInput(payload = {}) {
  const errors = [];
  payload = payload || {};

  let limit = PROPOSED_DEFAULT_LIMIT;
  const rawLimit = clean(payload.limit);
  if (rawLimit !== undefined) {
    const n = Number(rawLimit);
    if (!Number.isInteger(n) || n < 1 || n > LIMITS.maxSearchLimit)
      errors.push(`limit must be a whole number between 1 and ${LIMITS.maxSearchLimit}`);
    else limit = n;
  }
  const scope = validateScope(payload, errors);

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: { limit, scope } };
}

// ---------------------------------------------------------------------------
// checkConflict (Phase 3)
// ---------------------------------------------------------------------------

export const CONFLICT_DEFAULT_LIMIT = 3;
export const CONFLICT_MAX_LIMIT = 10;
// Issue descriptions can be long; we only need enough text to find the topic.
export const CONFLICT_TEXT_MAX = 5000;

/**
 * Validates the checkConflict action inputs: text (required), optional
 * projectKey / spaceKey and limit (1-10, default 3).
 */
export function validateConflictInput(payload = {}) {
  const errors = [];
  payload = payload || {};

  const text = clean(payload.text);
  if (!text) errors.push('text is required (the proposal or work to check, e.g. "Move client chats to Slack")');
  else if (text.length > CONFLICT_TEXT_MAX) errors.push(`text must be at most ${CONFLICT_TEXT_MAX} characters`);
  else if (extractKeywords(text).length === 0) errors.push('text needs at least one meaningful word to search for');

  let limit = CONFLICT_DEFAULT_LIMIT;
  const rawLimit = clean(payload.limit);
  if (rawLimit !== undefined) {
    const n = Number(rawLimit);
    if (!Number.isInteger(n) || n < 1 || n > CONFLICT_MAX_LIMIT)
      errors.push(`limit must be a whole number between 1 and ${CONFLICT_MAX_LIMIT}`);
    else limit = n;
  }
  const scope = validateScope(payload, errors);

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: { text, limit, scope } };
}

/**
 * The storage layer: the ONLY file that talks to Forge storage.
 *
 * We use the Forge Custom Entity Store (package @forge/kvs). The "decision"
 * entity and its indexes are declared in manifest.yml under app.storage:
 *   - by-created          range: createdAt                       (all decisions, newest first)
 *   - by-project-created  partition: projectKey, range: createdAt (one Jira project)
 *   - by-space-created    partition: spaceKey,   range: createdAt (one Confluence space)
 *
 * Search strategy (good for hackathon-sized data, i.e. hundreds of decisions):
 * storage has no full-text search, so we read the most recent decisions
 * (up to MAX_SCAN) and rank them in memory with the pure functions in
 * ranking.js. If the ledger grows large, a later phase can add a keyword
 * index entity without changing the functions exported here.
 */

import { kvs, Sort } from '@forge/kvs';
import { ENTITY_NAME, toEntity, fromEntity } from './entityMapping.js';
import { rankDecisions, sortRecent, filterByStatus, conflictCandidates } from './ranking.js';
import { extractKeywords, stem } from '../model/keywords.js';

const PAGE_SIZE = 100; // the maximum a single custom-entity query may return
export const MAX_SCAN = 500; // upper bound on decisions read per search

/** Shortcut to our entity. */
const decisions = () => kvs.entity(ENTITY_NAME);

/**
 * Saves (creates or overwrites) a decision. The decision id is the entity key.
 * @param {object} decision  built with createDecision() in src/model/decision.js
 * @returns {Promise<object>} the same decision
 */
export async function saveDecision(decision) {
  await decisions().set(decision.id, toEntity(decision));
  return decision;
}

/**
 * Saves several decisions in ONE transaction: either all are saved or none.
 * Used when replacing a decision (new one + old one marked superseded), so
 * the two can never end up half-linked.
 * @param {object[]} list  at most 25 decisions (transaction limit)
 */
export async function saveDecisionsTogether(list) {
  let tx = kvs.transact();
  for (const d of list) tx = tx.set(d.id, toEntity(d), { entityName: ENTITY_NAME });
  await tx.execute();
  return list;
}

// --- Auto-capture (Phase 2) -------------------------------------------------
// One small plain-KVS record per page/comment ("capture index") remembers which
// decisions we captured from it, so re-processing never creates duplicates.
// Plain kvs.get is strongly consistent (entity queries are only eventually
// consistent), which is why the index lives here and not in a query.

const captureIndexKey = (sourceKeyValue) => `capture-index:${sourceKeyValue}`;

/** @returns {Promise<object|undefined>} slot -> { decisionId, hash, text } */
export async function loadCaptureIndex(sourceKeyValue) {
  return kvs.get(captureIndexKey(sourceKeyValue));
}

/**
 * Saves captured decisions AND the updated capture index in ONE transaction,
 * so the index can never point to decisions that weren't saved.
 * @param {object[]} list  at most 24 decisions (transaction limit is 25 writes)
 */
export async function saveCapture(list, sourceKeyValue, index) {
  let tx = kvs.transact();
  for (const d of list) tx = tx.set(d.id, toEntity(d), { entityName: ENTITY_NAME });
  tx = tx.set(captureIndexKey(sourceKeyValue), index); // plain KVS key, no entity
  await tx.execute();
}

/**
 * Decisions with a given status (e.g. "proposed"), newest first.
 * With a projectKey or spaceKey, only that project/space.
 */
export async function listByStatus(status, scope = {}, limit = 10) {
  const rows = await readRecent(scope, MAX_SCAN);
  return rows.filter((d) => d.status === status).slice(0, limit);
}

/**
 * @param {string} id
 * @returns {Promise<object|null>} the decision, or null if it doesn't exist
 */
export async function getDecision(id) {
  const row = await decisions().get(id);
  return row ? fromEntity(id, row) : null;
}

/**
 * Reads up to `max` decisions, newest first, following cursors page by page.
 * If a projectKey or spaceKey is given we read only that partition.
 */
async function readRecent({ projectKey, spaceKey } = {}, max = MAX_SCAN) {
  const results = [];
  let cursor;

  do {
    let query = decisions().query();
    if (projectKey) query = query.index('by-project-created', { partition: [projectKey] });
    else if (spaceKey) query = query.index('by-space-created', { partition: [spaceKey] });
    else query = query.index('by-created');

    query = query.sort(Sort.DESC).limit(Math.min(PAGE_SIZE, max - results.length));
    if (cursor) query = query.cursor(cursor);

    const page = await query.getMany();
    for (const { key, value } of page.results) results.push(fromEntity(key, value));
    cursor = page.nextCursor;
  } while (cursor && results.length < max);

  return results;
}

/**
 * Lists decisions (any status), newest first.
 * - With a scope ({ projectKey } or { spaceKey }), only that project/space.
 * - Without a scope, everything.
 *
 * @param {{projectKey?: string, spaceKey?: string}} [scope]
 * @param {number} [limit=20]
 */
export async function listDecisions(scope = {}, limit = 20) {
  return readRecent(scope, limit);
}

/**
 * Lists the most recent decisions across the whole ledger, putting those in
 * the given scope first. Used for "Show recent decisions".
 * Only active decisions unless includeAll is true.
 */
export async function listRecentDecisions(scope = {}, limit = 5, { includeAll = false } = {}) {
  const all = await readRecent({}, MAX_SCAN);
  const pool = includeAll ? all : all.filter((d) => d.status === 'active');
  return sortRecent(pool, { scope, limit });
}

/**
 * Finds the decisions that best match a keyword query.
 * We search the WHOLE ledger (not only the scope) so that a company-wide
 * decision is still found from inside a project; scope only boosts ranking.
 *
 * @param {string} query   free-text keywords
 * @param {{projectKey?: string, spaceKey?: string}} [scope]
 * @param {number} [limit=5]
 * @param {{includeAll?: boolean}} [options]  include every status
 * @returns {Promise<{decisions: object[], superseded: {decision, replacedBy}[], hiddenCount: number}>}
 */
export async function searchDecisions(query, scope = {}, limit = 5, { includeAll = false } = {}) {
  const all = await readRecent({}, MAX_SCAN);
  // Rank everything first, then apply status rules, so the limit counts only
  // decisions we actually return.
  const ranked = rankDecisions(all, { query, scope, limit: all.length });
  return filterByStatus(ranked, all, { includeAll, limit });
}

/**
 * Decisions a conflict check should judge for a piece of text (Phase 3):
 * the best keyword matches, active ones only, with superseded matches swapped
 * for the decision that replaced them. See conflictCandidates() in ranking.js.
 *
 * @param {string} text   issue summary + description, or a proposal from chat
 * @param {{projectKey?: string, spaceKey?: string}} [scope]  boosts ranking only
 * @param {number} [max=10]
 * @returns {Promise<{decision: object, replaced: object|null}[]>}
 */
export async function findConflictCandidates(text, scope = {}, max = 10) {
  const all = await readRecent({}, MAX_SCAN);
  const ranked = rankDecisions(all, { query: text, scope, limit: all.length });
  const queryTerms = [...new Set(extractKeywords(text).map(stem))];
  return conflictCandidates(ranked, all, max, queryTerms);
}

/**
 * Hidden decisions per Jira issue ("Not relevant" in the issue panel).
 * One plain KVS record per issue: { [decisionId]: { by, at } }.
 */
const notRelevantKey = (issueId) => `not-relevant:${issueId}`;

/** @returns {Promise<object>} decisionId -> { by, at } (empty object if none) */
export async function getNotRelevant(issueId) {
  return (await kvs.get(notRelevantKey(issueId))) || {};
}

/** Saves the whole "not relevant" map for one issue. */
export async function saveNotRelevant(issueId, map) {
  await kvs.set(notRelevantKey(issueId), map);
}

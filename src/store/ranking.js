/**
 * Search ranking for decisions — a pure function, so it is unit-tested
 * without Forge (see test/ranking.test.js).
 *
 * Ranking order (most important first):
 *   1. Keyword / tag overlap with the query  (no overlap at all => not returned)
 *   2. Scope match (same Jira project or Confluence space as the user's scope)
 *   3. Most recent decision (decidedAt, falling back to createdAt)
 */

import { extractKeywords, stem } from '../model/keywords.js';
import { isGenericTerm } from '../model/conflict.js';

// How much each kind of hit is worth. Tags are curated, so they count most.
const WEIGHT_TAG = 3;
const WEIGHT_TITLE = 2;
const WEIGHT_RATIONALE = 1;
const WEIGHT_PARTIAL = 1; // e.g. "postgres" vs "postgresql"
// Partial matches need a reasonably long shared prefix, so that "data" does
// NOT match "database" but "postgres" does match "postgresql".
const MIN_PARTIAL_LENGTH = 5;
const MIN_PARTIAL_RATIO = 0.6; // shorter word must cover 60% of the longer one

/** Turns a list of words into a Set of their stemmed forms. */
function stemSet(words) {
  return new Set(words.map(stem));
}

/** True if one word is a long-enough prefix of the other. */
export function isPartialMatch(a, b) {
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  return (
    shorter.length >= MIN_PARTIAL_LENGTH &&
    shorter.length / longer.length >= MIN_PARTIAL_RATIO &&
    longer.startsWith(shorter)
  );
}

/** True if `term` partially matches any word in `words`. */
function hasPartialMatch(term, words) {
  return words.some((w) => isPartialMatch(term, w));
}

/**
 * How well a decision's words match the query terms.
 * Each query term is counted once, using its best kind of hit.
 *
 * @param {object} decision
 * @param {string[]} queryTerms  already stemmed
 * @returns {number}
 */
export function keywordScore(decision, queryTerms) {
  const tagStems = stemSet((decision.tags || []).flatMap((t) => extractKeywords(t.replace(/-/g, ' ')).concat(t)));
  const titleStems = stemSet(extractKeywords(decision.title));
  const rationaleStems = stemSet(extractKeywords(decision.rationale));
  const allStems = [...tagStems, ...titleStems, ...rationaleStems];

  let score = 0;
  for (const term of queryTerms) {
    if (tagStems.has(term)) score += WEIGHT_TAG;
    else if (titleStems.has(term)) score += WEIGHT_TITLE;
    else if (rationaleStems.has(term)) score += WEIGHT_RATIONALE;
    else if (hasPartialMatch(term, allStems)) score += WEIGHT_PARTIAL;
  }
  return score;
}

/**
 * How well a decision's scope matches the scope the user is asking about.
 *   2 per matching key (projectKey / spaceKey)
 *   1 if the decision has no scope at all (it applies everywhere)
 *   0 if it belongs to a different project/space, or no scope was requested
 */
export function scopeScore(decision, scope) {
  if (!scope || (!scope.projectKey && !scope.spaceKey)) return 0;
  const d = decision.scope || {};
  if (!d.projectKey && !d.spaceKey) return 1;
  let score = 0;
  if (scope.projectKey && d.projectKey === scope.projectKey) score += 2;
  if (scope.spaceKey && d.spaceKey === scope.spaceKey) score += 2;
  return score;
}

/** Milliseconds timestamp used for "most recent first" (0 if unknown). */
export function recency(decision) {
  const t = Date.parse(decision.decidedAt || decision.createdAt || '');
  return Number.isNaN(t) ? 0 : t;
}

/**
 * Ranks decisions against a free-text query.
 *
 * @param {object[]} decisions
 * @param {object} options
 * @param {string} options.query
 * @param {{projectKey?: string, spaceKey?: string}} [options.scope]
 * @param {number} [options.limit=5]
 * @returns {object[]} best matches first, each with a `relevance` number added
 */
export function rankDecisions(decisions, { query, scope, limit = 5 }) {
  const queryTerms = [...new Set(extractKeywords(query).map(stem))];
  if (queryTerms.length === 0) return [];

  return decisions
    .map((decision) => ({
      decision,
      kw: keywordScore(decision, queryTerms),
      sc: scopeScore(decision, scope),
      rc: recency(decision),
    }))
    .filter((r) => r.kw > 0) // must match at least one keyword
    .sort((a, b) => b.kw - a.kw || b.sc - a.sc || b.rc - a.rc)
    .slice(0, limit)
    .map((r) => ({ ...r.decision, relevance: r.kw }));
}

// How many superseded matches we mention (with their replacement) per search.
const MAX_SUPERSEDED_NOTES = 3;

/**
 * Applies the status rules to already-ranked search matches.
 *
 * By default only "active" decisions are returned. Superseded matches are not
 * hidden silently: they come back separately, each paired with the decision
 * that replaced it, so Rovo can say "this was replaced by …". Dismissed and
 * proposed matches are only counted. With includeAll, everything is returned.
 *
 * @param {object[]} ranked        best match first (from rankDecisions)
 * @param {object[]} allDecisions  used to look up replacements by id
 * @param {object}   options       { includeAll=false, limit=5 }
 * @returns {{ decisions: object[], superseded: {decision, replacedBy}[], hiddenCount: number }}
 */
export function filterByStatus(ranked, allDecisions, { includeAll = false, limit = 5 } = {}) {
  if (includeAll) return { decisions: ranked.slice(0, limit), superseded: [], hiddenCount: 0 };

  const byId = new Map(allDecisions.map((d) => [d.id, d]));
  const decisions = ranked.filter((d) => d.status === 'active').slice(0, limit);
  const superseded = ranked
    .filter((d) => d.status === 'superseded')
    .slice(0, MAX_SUPERSEDED_NOTES)
    .map((d) => ({ decision: d, replacedBy: (d.supersededBy && byId.get(d.supersededBy)) || null }));
  const hiddenCount = ranked.filter((d) => d.status !== 'active' && d.status !== 'superseded').length;

  return { decisions, superseded, hiddenCount };
}

/**
 * Picks the decisions a conflict check should judge, from ranked search
 * matches (best first):
 *   - active decisions are kept;
 *   - a superseded match is swapped for the decision that replaced it (if that
 *     one is active), remembering the old one so the verdict can explain it;
 *   - dismissed and proposed decisions are ignored;
 *   - every decision appears at most once, in the order it was first reached.
 *
 * @param {object[]} ranked        best match first (from rankDecisions)
 * @param {object[]} allDecisions  to look up replacements by id
 * @param {number}   [max=10]
 * @returns {{decision: object, replaced: object|null}[]}
 */
export function conflictCandidates(ranked, allDecisions, max = 10, queryTerms = []) {
  // Topic words of the query that this decision (or the old one it replaced)
  // contains, ignoring everyday words; used to drop weak "related" matches.
  const topicTerms = queryTerms.filter((t) => !isGenericTerm(t));
  const matchedTerms = (...ds) => topicTerms.filter((t) => ds.some((d) => d && keywordScore(d, [t]) > 0));

  const byId = new Map(allDecisions.map((d) => [d.id, d]));
  const out = [];
  const seen = new Set();
  for (const d of ranked) {
    let current = null;
    let replaced = null;
    if (d.status === 'active') current = d;
    else if (d.status === 'superseded' && d.supersededBy) {
      // Follow the chain (A replaced by B replaced by C) to the active end.
      let next = byId.get(d.supersededBy);
      const visited = new Set([d.id]);
      while (next && next.status === 'superseded' && next.supersededBy && !visited.has(next.id)) {
        visited.add(next.id);
        next = byId.get(next.supersededBy);
      }
      if (next && next.status === 'active') {
        current = next;
        replaced = d;
      }
    }
    if (!current) continue;
    const existing = out.find((c) => c.decision.id === current.id);
    if (existing) {
      if (!existing.replaced && replaced) {
        existing.replaced = replaced;
        existing.matchedTerms = matchedTerms(current, replaced);
      }
      continue;
    }
    if (seen.size >= max) continue;
    seen.add(current.id);
    out.push({ decision: current, replaced, matchedTerms: matchedTerms(current, replaced) });
  }
  return out;
}

/**
 * Sorts decisions by scope match then recency — used for "show recent
 * decisions" (no keywords).
 */
export function sortRecent(decisions, { scope, limit = 5 }) {
  return [...decisions]
    .sort((a, b) => scopeScore(b, scope) - scopeScore(a, scope) || recency(b) - recency(a))
    .slice(0, limit);
}

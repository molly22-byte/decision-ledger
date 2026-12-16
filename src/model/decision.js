/**
 * The Decision data model.
 *
 * A "decision" is one thing a team agreed on, plus who agreed, when, why and
 * where it was recorded. This file only describes and builds decision objects;
 * it never touches storage (see src/store/) or Rovo (see src/actions/).
 *
 * Shape of a decision:
 * {
 *   id:            "8b0c…" (uuid)
 *   title:         "Use Postgres, not MongoDB"
 *   rationale:     "Reporting needs SQL joins"
 *   status:        "proposed" | "active" | "superseded" | "dismissed"
 *   decidedBy:     "Priya Sharma"          (human-readable name)
 *   decidedByAccountId: "712020:…"         (Atlassian account id, if known)
 *   decidedAt:     "2026-12-15T10:00:00.000Z" (ISO date)
 *   source:        { type: "manual" | "confluence-page" | "jira-comment", url, excerpt, id }
 *   scope:         { projectKey, spaceKey }
 *   tags:          ["postgres", "mongodb", "reporting"]
 *   affects:       ["PROJ-12"]               (Jira issue keys)
 *   confidence:    1.0                      (0..1; how sure we are it IS a decision)
 *   captureMethod: "manual"                 (Phase 2 adds automatic capture methods)
 *   createdAt:     "2026-12-15T10:00:00.000Z"
 *   updatedAt:     "2026-12-16T09:00:00.000Z" | null  (last change)
 *   updatedBy:     "Priya Sharma" | null              (who made the last change)
 *   history:       [{ at, by, changes: ["status: active → dismissed"], note }]
 *   supersedes:    "<id of the decision this one replaced>" | null
 *   supersededBy:  "<id of the decision that replaced this one>" | null
 * }
 *
 * Records saved before updates existed simply lack the last five fields; the
 * storage layer fills them with null / [] when reading (see entityMapping.js).
 */

import { generateTags, normalizeTags } from './keywords.js';

export const STATUSES = Object.freeze(['proposed', 'active', 'superseded', 'dismissed']);
export const SOURCE_TYPES = Object.freeze(['manual', 'confluence-page', 'jira-comment']);
// manual: logged in Rovo chat. The other two are Phase 2 auto-capture:
// native-decision-item: a Confluence decision item marked as decided (high confidence)
// phrase-match: a sentence like "we decided to …" (medium confidence, needs review)
export const CAPTURE_METHODS = Object.freeze(['manual', 'native-decision-item', 'phrase-match']);

/**
 * Builds a complete, normalised decision object.
 *
 * It is deliberately generic: Phase 1 manual logging and Phase 2 automatic
 * capture (from Confluence pages / Jira comments) both call this, passing
 * different `status`, `confidence`, `source` and `captureMethod` values.
 *
 * Inputs are assumed to be validated already (see src/actions/validation.js).
 *
 * @param {object} input
 * @param {string} input.title
 * @param {string} input.rationale
 * @param {string} [input.status='active']
 * @param {string} [input.decidedBy]
 * @param {string} [input.decidedByAccountId]
 * @param {string} [input.decidedAt]       ISO date; defaults to "now"
 * @param {object} [input.source]          { type, url, excerpt }
 * @param {object} [input.scope]           { projectKey, spaceKey }
 * @param {string|string[]} [input.tags]   tags; generated from text if empty
 * @param {string[]} [input.affects]
 * @param {number} [input.confidence=1]
 * @param {string} [input.captureMethod='manual']
 * @param {object} deps  Injected so tests are deterministic.
 * @param {() => string} deps.newId
 * @param {() => Date} deps.now
 * @returns {object} decision
 */
export function createDecision(input, { newId, now }) {
  const nowIso = now().toISOString();
  const title = input.title.trim();
  const rationale = input.rationale.trim();

  // Use the tags we were given; otherwise derive them from the text.
  let tags = normalizeTags(input.tags);
  if (tags.length === 0) tags = generateTags(title, rationale);

  const status = STATUSES.includes(input.status) ? input.status : 'active';
  const sourceType = SOURCE_TYPES.includes(input.source?.type) ? input.source.type : 'manual';
  const confidence = clamp01(input.confidence ?? 1);

  return {
    id: newId(),
    title,
    rationale,
    status,
    decidedBy: input.decidedBy?.trim() || 'Unknown',
    decidedByAccountId: input.decidedByAccountId || null,
    decidedAt: input.decidedAt || nowIso,
    source: {
      type: sourceType,
      url: input.source?.url || null,
      excerpt: input.source?.excerpt || null,
      id: input.source?.id || null, // page id or comment id for captured decisions
    },
    scope: {
      projectKey: input.scope?.projectKey || null,
      spaceKey: input.scope?.spaceKey || null,
    },
    tags,
    affects: Array.isArray(input.affects) ? [...new Set(input.affects)] : [],
    confidence,
    captureMethod: input.captureMethod || 'manual',
    createdAt: nowIso,
    updatedAt: null,
    updatedBy: null,
    history: Array.isArray(input.history) ? input.history : [],
    supersedes: input.supersedes || null,
    supersededBy: null,
  };
}

/** Keeps a number between 0 and 1 (and turns garbage into 0). */
function clamp01(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

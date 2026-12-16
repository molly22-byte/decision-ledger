/**
 * Converts between our nested Decision object and the flat row stored in the
 * Forge Custom Entity Store (entity name: "decision", declared in manifest.yml).
 *
 * Why flatten? Custom entity indexes can only point at top-level attributes,
 * so e.g. scope.projectKey is stored as `projectKey` to make it indexable.
 *
 * Why drop empty values? The Custom Entity Store rejects empty strings and
 * enforces attribute types, so we simply leave out anything that is empty.
 *
 * Pure functions — tested in test/entityMapping.test.js.
 */

export const ENTITY_NAME = 'decision';

/** @param {object} d  a Decision (see src/model/decision.js) */
export function toEntity(d) {
  const row = {
    title: d.title,
    rationale: d.rationale,
    status: d.status,
    decidedBy: d.decidedBy,
    decidedByAccountId: d.decidedByAccountId,
    decidedAt: d.decidedAt,
    sourceType: d.source?.type,
    sourceUrl: d.source?.url,
    sourceExcerpt: d.source?.excerpt,
    sourceId: d.source?.id,
    projectKey: d.scope?.projectKey,
    spaceKey: d.scope?.spaceKey,
    tags: d.tags,
    affects: d.affects,
    confidence: d.confidence,
    captureMethod: d.captureMethod,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
    updatedBy: d.updatedBy,
    history: d.history,
    supersedes: d.supersedes,
    supersededBy: d.supersededBy,
  };

  // Remove null / undefined / blank strings / empty arrays.
  for (const [k, v] of Object.entries(row)) {
    const empty =
      v === null ||
      v === undefined ||
      (typeof v === 'string' && v.trim() === '') ||
      (Array.isArray(v) && v.length === 0);
    if (empty) delete row[k];
  }
  return row;
}

/**
 * @param {string} key   the entity key (we use the decision id)
 * @param {object} row   the stored attributes
 */
export function fromEntity(key, row) {
  return {
    id: key,
    title: row.title,
    rationale: row.rationale,
    status: row.status || 'active',
    decidedBy: row.decidedBy || 'Unknown',
    decidedByAccountId: row.decidedByAccountId || null,
    decidedAt: row.decidedAt || row.createdAt || null,
    source: {
      type: row.sourceType || 'manual',
      url: row.sourceUrl || null,
      excerpt: row.sourceExcerpt || null,
      id: row.sourceId || null,
    },
    scope: {
      projectKey: row.projectKey || null,
      spaceKey: row.spaceKey || null,
    },
    tags: Array.isArray(row.tags) ? row.tags : [],
    affects: Array.isArray(row.affects) ? row.affects : [],
    confidence: typeof row.confidence === 'number' ? row.confidence : 1,
    captureMethod: row.captureMethod || 'manual',
    createdAt: row.createdAt || null,
    // Fields added with updates; older records don't have them.
    updatedAt: row.updatedAt || null,
    updatedBy: row.updatedBy || null,
    history: Array.isArray(row.history) ? row.history : [],
    supersedes: row.supersedes || null,
    supersededBy: row.supersededBy || null,
  };
}

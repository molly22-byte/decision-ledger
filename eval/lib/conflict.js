/**
 * Conflict check evaluation (Phase 3).
 *
 * Runs the real checkConflict ACTION (as Rovo calls it: text only, default
 * limit 3) on the queries that are proposals or statements:
 *   - contradiction              -> the labelled `contradicts` decision must be
 *                                   flagged "possible conflict"
 *   - similar-not-contradiction  -> nothing may be flagged (same topic, compatible)
 *   - no-answer                  -> nothing may be flagged, ideally nothing returned
 * Direct / paraphrase / history queries are questions, not proposals, so they
 * are not used here (Rovo is told to call checkConflict only for proposals).
 *
 * The fake REST API answers 200 to every permission check, so all decisions
 * are visible; permissions are covered by unit tests instead.
 */

import { checkConflict } from '../../src/actions/checkConflict.js';

export const CONFLICT_QUERY_TYPES = ['contradiction', 'similar-not-contradiction', 'no-answer'];

const ratio = (num, den) => ({ num, den });

/** Calls checkConflict for each proposal-type query. */
export async function runConflictQueries(queries, toLabel) {
  const results = [];
  const errors = [];
  for (const q of queries.filter((x) => CONFLICT_QUERY_TYPES.includes(x.type))) {
    let res;
    const log = console.log;
    console.log = () => {}; // the action logs one line per call; keep the eval output short
    try {
      res = await checkConflict({ text: q.text }, {});
    } catch (err) {
      errors.push(`checkConflict ${q.id}: ${err.message}`);
      res = { result: 'error', decisions: [] };
    } finally {
      console.log = log;
    }
    if (res.result === 'error' || res.result === 'invalid_input') errors.push(`checkConflict ${q.id}: ${res.result}`);
    results.push({
      id: q.id,
      result: res.result,
      returned: (res.decisions || []).map((d) => ({ id: toLabel(d.id), verdict: d.verdict, reason: d.reason })),
    });
  }
  return { results, errors };
}

/** Per-query outcome. */
export function scoreConflictQueries(labels, raw) {
  const byId = new Map(raw.map((r) => [r.id, r]));
  return labels.queries
    .filter((q) => CONFLICT_QUERY_TYPES.includes(q.type))
    .map((q) => {
      const r = byId.get(q.id);
      const flagged = r.returned.filter((d) => d.verdict === 'possible conflict').map((d) => d.id);
      const returned = r.returned.map((d) => d.id);
      const truePos = q.contradicts && flagged.includes(q.contradicts) ? 1 : 0;
      return {
        id: q.id,
        type: q.type,
        text: q.text,
        contradicts: q.contradicts || null,
        relevant: q.relevant,
        result: r.result,
        returned: r.returned,
        flagged,
        truePos,
        falsePos: flagged.length - truePos,
        // Returned decisions that are not labelled relevant to this query: noise in the panel.
        unrelated: returned.filter((id) => !q.relevant.includes(id)).length,
        returnedCount: returned.length,
        // Success: the right call for this kind of query.
        success:
          q.type === 'contradiction'
            ? truePos === 1 && flagged.length === 1
            : q.type === 'no-answer'
              ? r.result === 'no_related_decisions'
              : flagged.length === 0,
      };
    });
}

/** Totals for one or more projects. */
export function summarizeConflict(rows) {
  const contra = rows.filter((r) => r.type === 'contradiction');
  const notContra = rows.filter((r) => r.type !== 'contradiction');
  const similar = rows.filter((r) => r.type === 'similar-not-contradiction');
  const noAns = rows.filter((r) => r.type === 'no-answer');
  const answerable = rows.filter((r) => r.type !== 'no-answer');
  const tp = rows.reduce((a, r) => a + r.truePos, 0);
  const flags = rows.reduce((a, r) => a + r.flagged.length, 0);
  const precision = ratio(tp, flags);
  const recall = ratio(tp, contra.length);
  const p = flags ? tp / flags : 0;
  const rc = contra.length ? tp / contra.length : 0;
  return {
    precision,
    recall,
    f1: { value: p + rc ? (2 * p * rc) / (p + rc) : 0 },
    falseConflictRate: ratio(notContra.filter((r) => r.flagged.length > 0).length, notContra.length),
    similarNotFlagged: ratio(similar.filter((r) => r.flagged.length === 0).length, similar.length),
    noAnswerNothingFound: ratio(noAns.filter((r) => r.result === 'no_related_decisions').length, noAns.length),
    conflictReturned: ratio(contra.filter((r) => r.returned.some((d) => d.id === r.contradicts)).length, contra.length),
    relatedPrecision: ratio(
      answerable.reduce((a, r) => a + (r.returnedCount - r.unrelated), 0),
      answerable.reduce((a, r) => a + r.returnedCount, 0),
    ),
    successRate: ratio(rows.filter((r) => r.success).length, rows.length),
  };
}

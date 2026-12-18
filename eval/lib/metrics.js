/**
 * Metrics. Two steps:
 *   1. score*()     turn raw pipeline output + labels into per-item OUTCOMES
 *                   (one row per labelled decision, trap, operation or query);
 *   2. summarize*() count outcomes into metrics. Summaries work on one project
 *                   or on the outcomes of all projects pooled ("overall").
 *
 * Every metric is { num, den } (plus a value for averages) so the report can
 * always show counts, e.g. 83% (30/36). A metric the app cannot do yet is
 * { unsupported: 'reason' } and is reported as "not supported yet".
 */

import { matchRecords, containment, sameName, words } from './matching.js';

const NO_RATIONALE = 'No rationale stated in the source.'; // same text the app uses (src/capture/extractor.js)
export const RATIONALE_OK = 0.5; // share of the labelled rationale's words present
export const TAGS_OK = 0.5; // share of labelled tags present

const ratio = (num, den) => ({ num, den });

/** Label items (decisions + traps) in the shape matchRecords() needs. */
function labelItems(labels, sourceIdOf) {
  return [
    ...labels.decisions.map((d) => ({ id: d.id, kind: 'decision', sourceId: sourceIdOf(d.source), evidence: d.evidence })),
    ...labels.traps.map((t) => ({ id: t.id, kind: 'trap', sourceId: sourceIdOf(t.source), evidence: [t.evidence] })),
  ];
}

/** Share of labelled tags found in the saved tags ("feature-flags" needs "feature" and "flag"). */
export function tagRecall(expected, actual) {
  if (!expected.length) return 1;
  const have = new Set(actual.flatMap((t) => words(t.replace(/-/g, ' '))));
  const hit = expected.filter((t) => words(t.replace(/-/g, ' ')).every((w) => have.has(w))).length;
  return hit / expected.length;
}

// ---------------------------------------------------------------------------
// Ingestion
// ---------------------------------------------------------------------------

export function scoreIngestion(data, labels, run) {
  const sourceByKey = new Map(data.sources.map((s) => [s.key, s]));
  const sourceIdOf = (key) => sourceByKey.get(key).id;
  const typeOf = (key) => sourceByKey.get(key).type;
  const recById = new Map(run.records.map((r) => [r.id, r]));
  const match = matchRecords(run.records, labelItems(labels, sourceIdOf));
  const recordFor = (itemId) => match.byItem.get(itemId)?.recordId || null;

  // Per labelled decision: detected? fields right? status right?
  const decisions = labels.decisions.map((d) => {
    const rid = recordFor(d.id);
    const r = rid ? recById.get(rid) : null;
    const row = { id: d.id, wording: d.wording, sourceType: typeOf(d.source), detected: Boolean(r), recordId: rid };
    if (!r) return row;
    const ratScore = r.rationale === NO_RATIONALE ? 0 : containment(d.rationale, r.rationale);
    const tags = tagRecall(d.tags, r.tags);
    row.matchScore = match.byItem.get(d.id).score;
    row.fields = {
      rationale: { ok: ratScore >= RATIONALE_OK, score: ratScore, expected: d.rationale, actual: r.rationale },
      owner: { ok: sameName(d.decidedBy, r.decidedBy), expected: d.decidedBy, actual: r.decidedBy },
      date: { ok: String(r.decidedAt).slice(0, 10) === d.date, expected: d.date, actual: String(r.decidedAt).slice(0, 10) },
      tags: { ok: tags >= TAGS_OK, score: tags, expected: d.tags, actual: r.tags },
      affects: {
        ok: [...d.affects].sort().join(',') === [...r.affects].sort().join(','),
        expected: d.affects,
        actual: r.affects,
      },
    };
    row.status = { ok: r.status === d.status, expected: d.status, actual: r.status };
    row.title = r.title;
    row.missingRationale = r.rationale === NO_RATIONALE;
    // Tags generated from the "No rationale stated in the source." placeholder.
    row.placeholderTags = ['rationale', 'stated'].every((w) => r.tags.includes(w)) && !/rationale/i.test(d.rationale);
    return row;
  });

  // Per trap: did the app save it as a decision?
  const traps = labels.traps.map((t) => ({
    id: t.id,
    kind: t.kind,
    sourceType: typeOf(t.source),
    falseAlarm: match.byItem.has(t.id),
    recordId: recordFor(t.id),
    excerpt: recordFor(t.id) ? recById.get(recordFor(t.id)).source.excerpt : null,
  }));

  // Saved records that match no label at all.
  const extras = run.records
    .filter((r) => !match.byRecord.has(r.id))
    .map((r) => ({
      recordId: r.id,
      sourceType: r.source.type,
      excerpt: r.source.excerpt,
      status: r.status,
      duplicateOf: match.duplicates.get(r.id)?.itemId || null, // a second record for an already-captured decision
    }));

  // Operations, event by event.
  const eventsById = new Map(run.perEvent.map((e) => [e.event, e]));
  const ops = [];
  for (const step of labels.ingestion) {
    const ev = eventsById.get(step.event) || { created: [], updated: [] };
    const created = new Set(ev.created);
    const updated = new Set(ev.updated);
    for (const exp of step.expected) {
      const itemId = exp.decision || exp.trap;
      const rid = recordFor(itemId);
      const actual = rid && created.has(rid) ? 'create' : rid && updated.has(rid) ? 'update' : 'ignore';
      let ok;
      if (exp.op === 'create') ok = actual === 'create';
      else if (exp.op === 'update') ok = actual === 'update';
      else if (exp.op === 'ignore') ok = actual === 'ignore';
      else {
        // supersede: the new decision is created AND the old one is marked superseded by it.
        const oldRid = recordFor(exp.replaces);
        const oldRec = oldRid ? recById.get(oldRid) : null;
        const newRec = rid ? recById.get(rid) : null;
        ok = actual === 'create' && Boolean(oldRec && oldRec.status === 'superseded' && oldRec.supersededBy === rid);
        ops.push({
          event: step.event,
          op: exp.op,
          item: itemId,
          replaces: exp.replaces,
          actual: actual === 'create' ? 'create (old decision left unchanged)' : actual,
          ok,
          // "Contradiction detection": the reversal is recognised in any way (status or link).
          reversalRecognised: Boolean(
            (oldRec && (oldRec.status === 'superseded' || oldRec.supersededBy)) || (newRec && newRec.supersedes && newRec.supersedes === oldRid),
          ),
        });
        continue;
      }
      ops.push({ event: step.event, op: exp.op, item: itemId, actual, ok });
    }
  }

  return {
    decisions,
    traps,
    extras,
    ops,
    duplicates: { pass1Records: run.records.length, pass2Created: run.pass2.created.length, pass2Updated: run.pass2.updated.length },
    uncertainMatches: match.uncertain.map((u) => ({ ...u, excerpt: recById.get(u.recordId)?.source.excerpt })),
    nearMisses: match.nearMisses.map((u) => ({ ...u, excerpt: recById.get(u.recordId)?.source.excerpt })),
    recordToLabel: Object.fromEntries([...match.byRecord].map(([rid, m]) => [rid, m.itemId])),
    proposedRecords: run.records.filter((r) => r.status === 'proposed').map((r) => ({ recordId: r.id, label: match.byRecord.get(r.id)?.itemId || null, kind: match.byRecord.get(r.id)?.kind || null })),
    errors: run.errors,
  };
}

/** True if the capture code can mark an old decision as replaced at all. */
export function reversalSupported(ingestionOutcomes) {
  return ingestionOutcomes.some((o) => o.ops.some((op) => op.reversalRecognised));
}

export function summarizeIngestion(outs, { captureCanSupersede }) {
  const decisions = outs.flatMap((o) => o.decisions);
  const traps = outs.flatMap((o) => o.traps);
  const extras = outs.flatMap((o) => o.extras);
  const ops = outs.flatMap((o) => o.ops);
  const tp = decisions.filter((d) => d.detected);
  const fp = traps.filter((t) => t.falseAlarm).length + extras.length;

  const p = ratio(tp.length, tp.length + fp);
  const r = ratio(tp.length, decisions.length);
  const f1 = p.den && r.den && tp.length ? (2 * (p.num / p.den) * (r.num / r.den)) / (p.num / p.den + r.num / r.den) : 0;

  const field = (name) => ratio(tp.filter((d) => d.fields[name].ok).length, tp.length);
  const opsOf = (op) => ops.filter((o) => o.op === op);
  const reversals = opsOf('supersede');
  const dup = outs.reduce((a, o) => ({ p1: a.p1 + o.duplicates.pass1Records, c: a.c + o.duplicates.pass2Created, u: a.u + o.duplicates.pass2Updated }), { p1: 0, c: 0, u: 0 });

  const groupRecall = (key) =>
    Object.fromEntries(
      [...new Set(decisions.map((d) => d[key]))].sort().map((g) => {
        const all = decisions.filter((d) => d[key] === g);
        return [g, ratio(all.filter((d) => d.detected).length, all.length)];
      }),
    );
  const falseAlarmsBySource = Object.fromEntries(
    [...new Set([...traps.map((t) => t.sourceType), ...extras.map((e) => e.sourceType)])].sort().map((g) => {
      const tr = traps.filter((t) => t.sourceType === g);
      return [g, ratio(tr.filter((t) => t.falseAlarm).length, tr.length)];
    }),
  );
  const proposed = outs.flatMap((o) => o.proposedRecords);

  return {
    detection: {
      precision: p,
      recall: r,
      f1: { value: f1 },
      truePositives: tp.length,
      falsePositives: fp, // trap false alarms + duplicates + records matching no label
      duplicateRecords: extras.filter((e) => e.duplicateOf).length,
      unlabelledExtras: extras.filter((e) => !e.duplicateOf).length,
    },
    falseAlarmRate: ratio(traps.filter((t) => t.falseAlarm).length, traps.length),
    fieldAccuracy: { rationale: field('rationale'), owner: field('owner'), date: field('date'), tags: field('tags'), affects: field('affects') },
    operationAccuracy: {
      overall: ratio(ops.filter((o) => o.ok).length, ops.length),
      create: ratio(opsOf('create').filter((o) => o.ok).length, opsOf('create').length),
      update: ratio(opsOf('update').filter((o) => o.ok).length, opsOf('update').length),
      supersede: ratio(reversals.filter((o) => o.ok).length, reversals.length),
      ignore: ratio(opsOf('ignore').filter((o) => o.ok).length, opsOf('ignore').length),
    },
    contradictionDetection: captureCanSupersede
      ? ratio(reversals.filter((o) => o.reversalRecognised).length, reversals.length)
      : { unsupported: `capture never links a new decision to the one it reverses (0 of ${reversals.length} reversals recognised)`, den: reversals.length },
    duplicateRate: ratio(dup.c, dup.p1),
    editDuplicateRate: ratio(extras.filter((e) => e.duplicateOf).length, dup.p1),
    duplicateUpdatesOnReplay: dup.u,
    statusAccuracy: ratio(tp.filter((d) => d.status.ok).length, tp.length),
    recallByWording: groupRecall('wording'),
    recallBySourceType: groupRecall('sourceType'),
    falseAlarmsBySourceType: falseAlarmsBySource,
    // Extra metrics
    reviewQueuePrecision: ratio(proposed.filter((x) => x.kind === 'decision').length, proposed.length),
    missingRationaleRate: ratio(tp.filter((d) => d.missingRationale).length, tp.length),
  };
}

// ---------------------------------------------------------------------------
// Retrieval
// ---------------------------------------------------------------------------

/** Per-query outcome from the raw search result. */
export function scoreQueries(labels, raw) {
  const byId = new Map(raw.map((r) => [r.id, r]));
  return labels.queries.map((q) => {
    const r = byId.get(q.id);
    const top = (k) => r.returned.slice(0, k);
    const rankIdx = r.returned.findIndex((id) => q.relevant.includes(id));
    const stale = !q.includeAll && (q.staleRisk || []).some((id) => r.returned.includes(id));
    const answered = r.result === 'decisions_found';
    const relevantIn3 = q.relevant.some((id) => top(3).includes(id));
    let success;
    if (q.noAnswer) success = r.result === 'no_matching_decisions';
    else success = relevantIn3 && !stale;
    return {
      id: q.id,
      type: q.type,
      text: q.text,
      noAnswer: q.noAnswer,
      relevant: q.relevant,
      contradicts: q.contradicts,
      returned: r.returned,
      result: r.result,
      hidden: r.hidden,
      rank: rankIdx >= 0 ? rankIdx + 1 : null,
      foundIn3: q.relevant.filter((id) => top(3).includes(id)).length,
      foundIn5: q.relevant.filter((id) => top(5).includes(id)).length,
      conflictIn3: q.contradicts ? top(3).includes(q.contradicts) : null,
      stale,
      staleChecked: !q.includeAll && (q.staleRisk || []).length > 0,
      answered,
      success,
      contradictionFlagged: r.resultKeys.some((k) => /contradict|conflict/i.test(k)),
    };
  });
}

export function summarizeRetrieval(rows) {
  const answerable = rows.filter((r) => !r.noAnswer);
  const relevantTotal = answerable.reduce((a, r) => a + r.relevant.length, 0);
  const mrr = answerable.length ? answerable.reduce((a, r) => a + (r.rank ? 1 / r.rank : 0), 0) / answerable.length : 0;
  const contra = rows.filter((r) => r.contradicts);
  const noAns = rows.filter((r) => r.noAnswer);
  const staleRows = rows.filter((r) => r.staleChecked);
  const byType = Object.fromEntries(
    [...new Set(rows.map((r) => r.type))].map((t) => {
      const rs = rows.filter((r) => r.type === t);
      return [t, ratio(rs.filter((r) => r.success).length, rs.length)];
    }),
  );
  return {
    hitAt1: ratio(answerable.filter((r) => r.rank === 1).length, answerable.length),
    recallAt3: ratio(answerable.reduce((a, r) => a + r.foundIn3, 0), relevantTotal),
    recallAt5: ratio(answerable.reduce((a, r) => a + r.foundIn5, 0), relevantTotal),
    mrr: { value: mrr, den: answerable.length },
    conflictFoundTop3: ratio(contra.filter((r) => r.conflictIn3).length, contra.length),
    contradictionPRF: rows.some((r) => r.contradictionFlagged)
      ? { unsupported: 'contradiction flag found but not scored' }
      : { unsupported: 'search returns no contradiction judgement (no such field in the result)' },
    noAnswerAccuracy: ratio(noAns.filter((r) => r.success).length, noAns.length),
    falseNothingFound: ratio(answerable.filter((r) => r.result === 'no_matching_decisions').length, answerable.length),
    staleAnswerRate: ratio(staleRows.filter((r) => r.stale).length, staleRows.length),
    successRate: ratio(rows.filter((r) => r.success).length, rows.length),
    byType,
  };
}

/**
 * Decision Ledger evaluation.
 *
 *   npm run eval                     -> eval/results/report.md + results.json
 *   npm run eval -- --baseline       -> also saves a copy in eval/results/baseline/
 *
 * For each project in eval/data (A, B = development, C = held out):
 *   1. Ingestion   – every page/comment version, in date order, through the
 *                    real capture code; then everything delivered again to
 *                    measure duplicates. Compared with labels.json.
 *   2. Retrieval   – the CORRECT decisions (from labels.json) loaded into an
 *                    empty store; every query run through the real
 *                    searchDecisions action. Ingestion mistakes can't affect it.
 *   3. End to end  – the same queries on what ingestion actually saved, both
 *                    as deployed (proposed decisions hidden) and as if every
 *                    proposed decision had been confirmed.
 *
 * Must be started with the fakes loaded (the npm script does this).
 */

import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runIngestion, loadGoldStore, restoreStore, runQueries } from './lib/pipeline.js';
import { runConflictQueries, scoreConflictQueries, summarizeConflict } from './lib/conflict.js';
import { scoreIngestion, summarizeIngestion, reversalSupported, scoreQueries, summarizeRetrieval } from './lib/metrics.js';
import { buildReport } from './lib/report.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const DATA = join(ROOT, 'data');
const RESULTS = join(ROOT, 'results');

const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));

async function evaluateProject(dir) {
  const data = readJson(join(DATA, dir, 'sources.json'));
  const labels = readJson(join(DATA, dir, 'labels.json'));
  const key = labels.project;

  // 1. Ingestion
  const run = await runIngestion(data);
  const ingestion = scoreIngestion(data, labels, run);

  // 2. Retrieval on the correct decisions (gold ids are the label ids)
  await loadGoldStore(data, labels);
  const gold = await runQueries(labels.queries, (id) => id);
  const retrieval = scoreQueries(labels, gold.results);
  // 2b. Conflict check (Phase 3) on the correct decisions
  const goldConflictRaw = await runConflictQueries(labels.queries, (id) => id);
  const conflict = scoreConflictQueries(labels, goldConflictRaw.results);

  // 3. End to end on what ingestion saved
  const toLabel = (rid) => ingestion.recordToLabel[rid] || `unlabelled:${rid}`;
  await restoreStore(run.storeAfterPass1);
  const strictRaw = await runQueries(labels.queries, toLabel);
  const e2eConflictRaw = await runConflictQueries(labels.queries, toLabel);
  const e2eConflict = scoreConflictQueries(labels, e2eConflictRaw.results);
  await restoreStore(run.storeAfterPass1, { promoteProposed: true });
  const lenientRaw = await runQueries(labels.queries, toLabel);
  const e2eStrict = scoreQueries(labels, strictRaw.results);
  const e2eLenient = scoreQueries(labels, lenientRaw.results);

  return {
    key,
    dir,
    split: labels.split,
    counts: { decisions: labels.decisions.length, traps: labels.traps.length, queries: labels.queries.length, events: data.sources.length },
    ingestion,
    retrieval,
    e2eStrict,
    e2eLenient,
    conflict,
    e2eConflict,
    errors: [...run.errors, ...gold.errors, ...strictRaw.errors, ...lenientRaw.errors, ...goldConflictRaw.errors, ...e2eConflictRaw.errors],
  };
}

function summarize(projects, captureCanSupersede) {
  const e2eHidden = (ps) => {
    const strict = ps.flatMap((p) => p.e2eStrict);
    const lenient = new Map(ps.flatMap((p) => p.e2eLenient).map((r) => [r.id, r]));
    const answerable = strict.filter((r) => !r.noAnswer);
    return { num: answerable.filter((r) => !r.success && lenient.get(r.id).success && r.hidden > 0).length, den: answerable.length };
  };
  const one = (ps) => ({
    ingestion: summarizeIngestion(ps.map((p) => p.ingestion), { captureCanSupersede }),
    retrieval: summarizeRetrieval(ps.flatMap((p) => p.retrieval)),
    e2eStrict: summarizeRetrieval(ps.flatMap((p) => p.e2eStrict)),
    e2eLenient: summarizeRetrieval(ps.flatMap((p) => p.e2eLenient)),
    e2eHiddenPendingReview: e2eHidden(ps),
    conflict: summarizeConflict(ps.flatMap((p) => p.conflict)),
    e2eConflict: summarizeConflict(ps.flatMap((p) => p.e2eConflict)),
  });
  const summary = Object.fromEntries(projects.map((p) => [p.key, one([p])]));
  summary.overall = one(projects);
  return summary;
}

/** Groups failures into categories, each with a count, one example and the cause. */
function collectFailures(projects) {
  const all = (fn) => projects.flatMap((p) => fn(p).map((x) => ({ ...x, project: p.key })));
  const decisions = all((p) => p.ingestion.decisions);
  const traps = all((p) => p.ingestion.traps);
  const ops = all((p) => p.ingestion.ops);
  const gold = all((p) => p.retrieval);
  const strict = all((p) => p.e2eStrict);
  const lenient = new Map(all((p) => p.e2eLenient).map((r) => [r.id, r]));
  const detected = decisions.filter((d) => d.detected);
  const cnt = (n, d, what) => `${n} of ${d} ${what}`;

  const cats = [];
  const add = (items, den, what, title, example, cause) => {
    if (items.length) cats.push({ title, count: cnt(items.length, den, what), example: example(items[0]), cause });
  };

  const reversals = ops.filter((o) => o.op === 'supersede');
  add(
    reversals.filter((o) => !o.ok),
    reversals.length,
    'reversals',
    'Reversed decisions are not linked; the old decision stays current',
    (o) => `${o.event}: ${o.item} replaces ${o.replaces}; the app created ${o.item} as a separate record and left ${o.replaces} unchanged.`,
    'Capture only deduplicates within one page/comment (src/capture/dedupe.js). It never compares a new decision with existing ones, so it cannot mark the old one superseded.',
  );
  add(
    decisions.filter((d) => !d.detected && d.wording === 'indirect'),
    decisions.filter((d) => d.wording === 'indirect').length,
    'indirect decisions',
    'Indirectly worded decisions are missed',
    (d) => `${d.id} (${d.sourceType}) was not captured.`,
    'The detector only knows fixed phrases ("we decided", "agreed to", "Decision:"…) (src/capture/detector.js DECISION_PHRASE_RE). "ok let\'s go with X then", "X it is", "Final answer:" or "Going with X" never match.',
  );
  const fa = traps.filter((t) => t.falseAlarm);
  const reported = fa.filter((t) => ['quoted-old', 'counterfactual'].includes(t.kind));
  add(
    reported,
    traps.filter((t) => ['quoted-old', 'counterfactual'].includes(t.kind)).length,
    'quoted-old / hypothetical traps',
    'Old or hypothetical decisions are captured as new ones',
    (t) => `${t.id} (${t.kind}) saved as a decision: "${t.excerpt}"`,
    'Phrase match with no check for reported speech ("back in March the team decided…", "Reminder that we agreed…", "if we had decided…"). Only text inside quote marks or block quotes is skipped.',
  );
  add(
    strict.filter((r) => !r.noAnswer && !r.success && lenient.get(r.id)?.success && r.hidden > 0),
    strict.filter((r) => !r.noAnswer).length,
    'answerable queries (end to end)',
    'Right decision was captured but is invisible until someone reviews it',
    (r) => `${r.id} "${r.text}": the matching decision is "proposed", so search hides it (hiddenNonActiveCount ${r.hidden}).`,
    'Phrase-matched decisions are saved as "proposed" and searchDecisions returns active decisions only by default (src/store/ranking.js filterByStatus).',
  );
  add(
    detected.filter((d) => !d.fields.owner.ok),
    detected.length,
    'detected decisions',
    'Wrong owner',
    (d) => `${d.id}: expected "${d.fields.owner.expected}", saved "${d.fields.owner.actual}".`,
    'decidedBy is always the author of the page/comment (src/capture/extractor.js buildCapturedInput), even when the text names who made the call.',
  );
  const para = gold.filter((r) => r.type === 'paraphrase');
  add(
    para.filter((r) => !r.success),
    para.length,
    'paraphrased queries',
    'Paraphrased questions miss the right decision (correct decisions loaded)',
    (r) => `${r.id} "${r.text}" → ${r.returned.length ? `returned unrelated ${r.returned.slice(0, 3).join(', ')}` : r.result}; expected ${r.relevant.join(', ')}.`,
    'Search is keyword overlap with plural stemming only (src/store/ranking.js); no synonyms or semantic matching. Rovo may add synonyms in chat, but the action itself cannot.',
  );
  const na = gold.filter((r) => r.noAnswer);
  add(
    na.filter((r) => !r.success),
    na.length,
    'no-answer queries',
    'Questions with no decision still return "decisions found"',
    (r) => `${r.id} "${r.text}" → returned ${r.returned.slice(0, 3).join(', ')}.`,
    'Any single shared keyword (e.g. "launch", "v1", "sms") is enough to return a decision; there is no minimum relevance score.',
  );
  const staleL = [...lenient.values()].filter((r) => r.staleChecked);
  add(
    staleL.filter((r) => r.stale),
    staleL.length,
    'queries about a replaced decision (end to end, all confirmed)',
    'Replaced decisions are presented as current',
    (r) => `${r.id} "${r.text}" → returned ${r.returned.slice(0, 3).join(', ')}.`,
    'Follows from failure 1: because capture never supersedes, the old decision remains active and ranks next to (or above) its replacement.',
  );
  const extras = all((p) => p.ingestion.extras);
  const updates = ops.filter((o) => o.op === 'update');
  add(
    extras.filter((e) => e.duplicateOf),
    updates.length,
    'expected in-place updates',
    'Editing a decision sentence can create a duplicate instead of an update',
    (e) => `${e.project}: the original "${e.excerpt}" stayed as a separate record after the edit (duplicate of ${e.duplicateOf}).`,
    'An edited phrase sentence is paired with the old one only if word overlap (Jaccard) is at least 0.5 (src/capture/dedupe.js EDIT_SIMILARITY); adding a long reason to a short sentence drops it below that.',
  );
  add(
    detected.filter((d) => d.placeholderTags),
    detected.length,
    'detected decisions',
    'Tags made from the "No rationale stated" placeholder',
    (d) => `${d.id}: tags [${d.fields.tags.actual.join(', ')}].`,
    'createDecision() generates tags from title + rationale; when the rationale is the placeholder, its words become tags, and a later edit that adds the real rationale does not regenerate them (src/capture/processContent.js update path).',
  );
  const otherFa = fa.filter((t) => !['quoted-old', 'counterfactual'].includes(t.kind));
  add(
    otherFa,
    traps.filter((t) => !['quoted-old', 'counterfactual'].includes(t.kind)).length,
    'other traps',
    'Jokes, suggestions or questions captured as decisions',
    (t) => `${t.id} (${t.kind}) saved as a decision: "${t.excerpt}"`,
    'Phrase list matches idioms such as "we agreed to disagree"; questions without a question-word start or "?" are not recognised.',
  );
  add(
    extras.filter((e) => !e.duplicateOf),
    extras.length,
    'extra records',
    'Text that is not a decision and not a labelled trap was captured',
    (e) => `${e.project}: "${e.excerpt}"`,
    'Phrase match on any text block, including headings ("Things we won\'t do" matches "we won\'t").',
  );
  const contra = gold.filter((r) => r.contradicts);
  add(
    contra.filter((r) => !r.conflictIn3),
    contra.length,
    'contradicting statements',
    'Conflicting decision not in the top 3 for a contradicting statement',
    (r) => `${r.id} "${r.text}" → ${r.returned.slice(0, 3).join(', ') || r.result}; expected ${r.contradicts}.`,
    'The statement shares few keywords with the decision it contradicts (e.g. "PAS database" vs "FHIR appointment API … no direct database reads").',
  );
  add(
    detected.filter((d) => !d.fields.rationale.ok),
    detected.length,
    'detected decisions',
    'Rationale missing or wrong',
    (d) => `${d.id}: expected "${d.fields.rationale.expected}", saved "${d.fields.rationale.actual}".`,
    'The rationale is only the text after "because / since / due to / so that" in the same sentence; reasons in neighbouring sentences are lost.',
  );
  add(
    detected.filter((d) => !d.fields.affects.ok),
    detected.length,
    'detected decisions',
    'Affected issues wrong',
    (d) => `${d.id}: expected [${d.fields.affects.expected}], saved [${d.fields.affects.actual}].`,
    'Only issue keys in the decision sentence itself (plus the commented issue) are recorded.',
  );
  add(
    detected.filter((d) => !d.status.ok),
    detected.length,
    'detected decisions',
    'Wrong status',
    (d) => `${d.id}: expected ${d.status.expected}, saved ${d.status.actual}.`,
    'Status comes only from the capture method; superseding is never applied.',
  );
  return cats.slice(0, 10);
}

async function main() {
  const baseline = process.argv.includes('--baseline');
  const dirs = readdirSync(DATA).filter((d) => existsSync(join(DATA, d, 'labels.json'))).sort();
  const projects = [];
  for (const dir of dirs) {
    process.stdout.write(`Evaluating ${dir}... `);
    projects.push(await evaluateProject(dir));
    console.log('done');
  }

  const captureCanSupersede = reversalSupported(projects.map((p) => p.ingestion));
  const summary = summarize(projects, captureCanSupersede);
  const unsupported = [];
  if (!captureCanSupersede) unsupported.push('**Contradiction detection at ingestion** – capture never links a new decision to the one it reverses.');

  const uncertain = projects.flatMap((p) => [
    ...p.ingestion.uncertainMatches.map((u) => ({ project: p.key, kind: 'uncertain match', label: u.itemId, score: u.score, excerpt: u.excerpt })),
    ...p.ingestion.nearMisses.map((u) => ({ project: p.key, kind: 'near miss', label: `closest: ${u.closestItem}`, score: u.score, excerpt: u.excerpt })),
  ]);

  const totals = projects.reduce(
    (a, p) => ({ decisions: a.decisions + p.counts.decisions, traps: a.traps + p.counts.traps, queries: a.queries + p.counts.queries }),
    { decisions: 0, traps: 0, queries: 0 },
  );
  // Before vs after: compare with the saved baseline, if there is one.
  const baselineFile = join(RESULTS, 'baseline', 'results.json');
  const before = !baseline && existsSync(baselineFile) ? readJson(baselineFile) : null;

  const results = {
    runAt: new Date().toISOString(),
    label: baseline ? 'baseline (first run, no app changes)' : 'latest run',
    capabilities: { captureCanSupersede, contradictionJudgement: true },
    baseline: before ? { runAt: before.runAt, summary: before.summary } : null,
    totals,
    summary,
    failures: collectFailures(projects),
    uncertain,
    unsupported,
    projects,
  };

  mkdirSync(RESULTS, { recursive: true });
  writeFileSync(join(RESULTS, 'results.json'), `${JSON.stringify(results, null, 2)}\n`);
  writeFileSync(join(RESULTS, 'report.md'), `${buildReport(results)}\n`);
  if (baseline) {
    mkdirSync(join(RESULTS, 'baseline'), { recursive: true });
    copyFileSync(join(RESULTS, 'results.json'), join(RESULTS, 'baseline', 'results.json'));
    copyFileSync(join(RESULTS, 'report.md'), join(RESULTS, 'baseline', 'report.md'));
  }

  const errs = projects.flatMap((p) => p.errors.map((e) => `${p.key}: ${e}`));
  if (errs.length) console.log(`\n${errs.length} app error(s) logged during the run:\n${errs.slice(0, 20).join('\n')}`);
  const o = summary.overall;
  const f = (m) => (m.unsupported ? 'not supported yet' : m.den ? `${Math.round((m.num / m.den) * 100)}% (${m.num}/${m.den})` : 'n/a');
  console.log(`\nOverall: detection recall ${f(o.ingestion.detection.recall)}, precision ${f(o.ingestion.detection.precision)}, ` +
    `Recall@3 ${f(o.retrieval.recallAt3)}, end-to-end ${f(o.e2eStrict.successRate)}`);
  console.log(`Conflict check: precision ${f(o.conflict.precision)}, recall ${f(o.conflict.recall)}, ` +
    `false conflicts ${f(o.conflict.falseConflictRate)}, related precision ${f(o.conflict.relatedPrecision)}`);
  console.log(`Report: ${join(RESULTS, 'report.md')}${baseline ? ' (baseline saved)' : ''}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

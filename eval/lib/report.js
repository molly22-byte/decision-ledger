/**
 * Writes eval/results/report.md from the results object built in eval/run.js.
 * Every percentage is shown with its counts, e.g. "83% (30/36)".
 */

/** "83% (30/36)", "not supported yet", or "n/a (0/0)". */
export function fmt(m) {
  if (!m) return '–';
  if (m.unsupported) return 'not supported yet';
  if (m.value !== undefined && m.num === undefined) {
    return m.den !== undefined ? `${m.value.toFixed(2)} (${m.den} queries)` : `${Math.round(m.value * 100)}%`;
  }
  if (!m.den) return `n/a (0/0)`;
  return `${Math.round((m.num / m.den) * 100)}% (${m.num}/${m.den})`;
}

/** F1 with the counts it comes from. */
const fmtF1 = (det) =>
  det.truePositives === 0 && det.falsePositives === 0 && det.recall.den === 0
    ? 'n/a'
    : `${Math.round(det.f1.value * 100)}% (P ${det.precision.num}/${det.precision.den}, R ${det.recall.num}/${det.recall.den})`;

const table = (header, rows) =>
  [`| ${header.join(' | ')} |`, `| ${header.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');

const COLS = ['A', 'B', 'C', 'overall'];

function summaryRows(res) {
  const s = (col) => res.summary[col];
  const row = (label, get) => [label, ...COLS.map((c) => get(s(c)))];
  return [
    ['**Ingestion**', '', '', '', ''],
    row('Detection precision', (x) => fmt(x.ingestion.detection.precision)),
    row('Detection recall', (x) => fmt(x.ingestion.detection.recall)),
    row('Detection F1', (x) => fmtF1(x.ingestion.detection)),
    row('False alarm rate on traps (lower is better)', (x) => fmt(x.ingestion.falseAlarmRate)),
    row('Field accuracy – rationale', (x) => fmt(x.ingestion.fieldAccuracy.rationale)),
    row('Field accuracy – owner', (x) => fmt(x.ingestion.fieldAccuracy.owner)),
    row('Field accuracy – date', (x) => fmt(x.ingestion.fieldAccuracy.date)),
    row('Field accuracy – tags', (x) => fmt(x.ingestion.fieldAccuracy.tags)),
    row('Field accuracy – affected issues', (x) => fmt(x.ingestion.fieldAccuracy.affects)),
    row('Operation accuracy – all', (x) => fmt(x.ingestion.operationAccuracy.overall)),
    row('  create', (x) => fmt(x.ingestion.operationAccuracy.create)),
    row('  update', (x) => fmt(x.ingestion.operationAccuracy.update)),
    row('  supersede', (x) => fmt(x.ingestion.operationAccuracy.supersede)),
    row('  ignore', (x) => fmt(x.ingestion.operationAccuracy.ignore)),
    row('Contradiction detection (reversal recognised)', (x) => fmt(x.ingestion.contradictionDetection)),
    row('Duplicate rate after ingesting twice', (x) => fmt(x.ingestion.duplicateRate)),
    row('Duplicate records created by page/comment edits', (x) => fmt(x.ingestion.editDuplicateRate)),
    row('Status accuracy (active / proposed / superseded)', (x) => fmt(x.ingestion.statusAccuracy)),
    ['**Retrieval (correct decisions loaded)**', '', '', '', ''],
    row('Hit@1', (x) => fmt(x.retrieval.hitAt1)),
    row('Recall@3', (x) => fmt(x.retrieval.recallAt3)),
    row('Recall@5', (x) => fmt(x.retrieval.recallAt5)),
    row('MRR', (x) => fmt(x.retrieval.mrr)),
    row('Conflicting decision in top 3', (x) => fmt(x.retrieval.conflictFoundTop3)),
    row('No-answer accuracy', (x) => fmt(x.retrieval.noAnswerAccuracy)),
    row('Stale answer rate (lower is better)', (x) => fmt(x.retrieval.staleAnswerRate)),
    ['**Conflict check – checkConflict (correct decisions loaded)**', '', '', '', ''],
    row('Contradiction precision / recall / F1', (x) => (x.conflict ? fmtPRF(x.conflict) : 'not supported yet')),
    row('Contradiction precision (flags that are right)', (x) => fmt(x.conflict?.precision)),
    row('Contradiction recall (conflicts flagged)', (x) => fmt(x.conflict?.recall)),
    row('False conflict rate on compatible / unrelated proposals (lower is better)', (x) => fmt(x.conflict?.falseConflictRate)),
    row('Similar-but-compatible proposals not flagged', (x) => fmt(x.conflict?.similarNotFlagged)),
    row('Unrelated proposals: "no related decisions"', (x) => fmt(x.conflict?.noAnswerNothingFound)),
    row('Related precision (returned decisions that are on topic)', (x) => fmt(x.conflict?.relatedPrecision)),
    row('Conflict check success rate', (x) => fmt(x.conflict?.successRate)),
    ['**End to end (queries on what ingestion saved)**', '', '', '', ''],
    row('Success rate – as deployed (proposed hidden)', (x) => fmt(x.e2eStrict.successRate)),
    row('Success rate – if every proposed decision were confirmed', (x) => fmt(x.e2eLenient.successRate)),
    row('Stale answer rate – if every proposed were confirmed', (x) => fmt(x.e2eLenient.staleAnswerRate)),
    row('Answer hidden because it is still "proposed"', (x) => fmt(x.e2eHiddenPendingReview)),
    row('Conflict check – contradiction recall (as deployed)', (x) => fmt(x.e2eConflict?.recall)),
    row('Conflict check – false conflict rate (as deployed)', (x) => fmt(x.e2eConflict?.falseConflictRate)),
    ['**Extra metrics**', '', '', '', ''],
    row('Review queue precision (proposed records that are real decisions)', (x) => fmt(x.ingestion.reviewQueuePrecision)),
    row('Missing rationale rate (detected decisions)', (x) => fmt(x.ingestion.missingRationaleRate)),
    row('False "nothing found" on answerable queries', (x) => fmt(x.retrieval.falseNothingFound)),
  ];
}

/** "75% (P 3/4, R 3/3)" for the conflict check. */
const fmtPRF = (c) =>
  c.precision.den === 0 && c.recall.den === 0
    ? 'n/a'
    : `${Math.round(c.f1.value * 100)}% (P ${c.precision.num}/${c.precision.den}, R ${c.recall.num}/${c.recall.den})`;

// Metrics compared with the baseline. lowerIsBetter marks rates where a rise is worse.
const COMPARE = [
  ['Detection precision', (s) => s.ingestion.detection.precision],
  ['Detection recall', (s) => s.ingestion.detection.recall],
  ['False alarm rate on traps', (s) => s.ingestion.falseAlarmRate, true],
  ['Operation accuracy – all', (s) => s.ingestion.operationAccuracy.overall],
  ['Status accuracy', (s) => s.ingestion.statusAccuracy],
  ['Hit@1 (search)', (s) => s.retrieval.hitAt1],
  ['Recall@3 (search)', (s) => s.retrieval.recallAt3],
  ['No-answer accuracy (search)', (s) => s.retrieval.noAnswerAccuracy],
  ['Stale answer rate (search)', (s) => s.retrieval.staleAnswerRate, true],
  ['Conflicting decision in top 3 (search)', (s) => s.retrieval.conflictFoundTop3],
  ['Contradiction precision (checkConflict)', (s) => s.conflict?.precision],
  ['Contradiction recall (checkConflict)', (s) => s.conflict?.recall],
  ['False conflict rate (checkConflict)', (s) => s.conflict?.falseConflictRate, true],
  ['Related precision (checkConflict)', (s) => s.conflict?.relatedPrecision],
  ['End-to-end success – as deployed', (s) => s.e2eStrict.successRate],
  ['End-to-end success – all confirmed', (s) => s.e2eLenient.successRate],
];

const asRate = (m) => (m && !m.unsupported && m.den ? m.num / m.den : null);

/** Before vs after table for one column (project or overall); flags what got worse. */
function compareTable(res, col) {
  const worse = [];
  const rows = COMPARE.map(([label, get, lowerIsBetter]) => {
    const b = res.baseline.summary[col] ? get(res.baseline.summary[col]) : undefined;
    const a = get(res.summary[col]);
    const rb = asRate(b);
    const ra = asRate(a);
    let change = '–';
    if (rb !== null && ra !== null) {
      const pts = Math.round((ra - rb) * 100);
      change = pts === 0 ? 'same' : `${pts > 0 ? '+' : ''}${pts} pts`;
      if ((lowerIsBetter && pts > 0) || (!lowerIsBetter && pts < 0)) {
        change += ' ⚠ worse';
        worse.push(label);
      }
    } else if (rb === null && ra !== null) change = 'new';
    return [label, b ? fmt(b) : 'not supported yet', fmt(a), change];
  });
  return { md: table(['Metric', 'Before (baseline)', 'After', 'Change'], rows), worse };
}

function groupTable(res, title, get) {
  const keys = [...new Set(COLS.flatMap((c) => Object.keys(get(res.summary[c]))))];
  return `**${title}**\n\n${table(['', ...COLS], keys.map((k) => [k, ...COLS.map((c) => fmt(get(res.summary[c])[k]))]))}`;
}

export function buildReport(res) {
  const out = [];
  out.push(`# Decision Ledger – evaluation report`);
  out.push('');
  out.push(`Run: ${res.runAt} · ${res.label}. Generated by \`npm run eval\`; raw data in \`results.json\`.`);
  out.push('');
  out.push(
    '> **Read this first.** Projects A and B are the development set; **C is held out** (the app must not be tuned on it). ' +
      'Labels were written from the intended meaning of the text and have **not yet been reviewed by a second person**. ' +
      `All data is synthetic and small (3 projects, ${res.totals.decisions} decisions, ${res.totals.traps} traps, ${res.totals.queries} queries), so one item moves a project score by several points.`,
  );
  out.push('');
  out.push('## Summary');
  out.push('');
  out.push(table(['Metric', 'A (dev)', 'B (dev)', 'C (held out)', 'Overall'], summaryRows(res)));
  out.push('');
  out.push('"Not supported yet" means the app has no code for it today, so no number is reported. ' +
    'Detection precision counts as false positives: traps saved as decisions, duplicate records, and saved records that match no label.');
  out.push('');

  if (res.baseline) {
    out.push('## Before vs after (Phase 3)');
    out.push('');
    out.push(`Baseline: ${res.baseline.runAt} (first run, no app changes). After: this run. Tuning used projects A and B only; C is the held-out test.`);
    out.push('');
    for (const [col, title] of [['overall', 'All projects'], ['C', 'Project C only (held out)']]) {
      const { md, worse } = compareTable(res, col);
      out.push(`**${title}**`);
      out.push('');
      out.push(md);
      out.push('');
      out.push(worse.length ? `Got worse: ${worse.join('; ')}.` : 'Nothing got worse.');
      out.push('');
    }
  }

  if (res.baseline) {
    out.push('**Notes on the conflict check (Phase 3)**');
    out.push('');
    out.push('- **Tuned on A and B only.** The verdict rules were written using A/B wording (rejections such as "no X", "instead of X", "X is out", "will not …"; replaced days/dates/durations). One tuning step was made after the first conflict run: a "related" decision must share at least 2 topic words with the text, ignoring everyday words (related precision on all projects 42% → 66%; contradiction precision/recall unchanged). Nothing was changed after looking at C.');
    out.push('- **A/B score better than C.** A and B were seen while writing the rules, so their scores are optimistic; C is the honest number.');
    out.push('- **Known weakness (seen on C, not fixed to keep C held out):** the "matches a replaced decision" rule fires on a single shared word. C-Q14 and C-Q20 mention "SMS" and are flagged against the 72h/24h reminder decision because the replaced 48h decision also said "SMS". Fix for the next round: require 2 topic words for that rule, then re-test on fresh held-out data.');
    out.push('- **Normal search is unchanged.** The 2-word rule applies to checkConflict only, so every search and capture metric is identical to the baseline.');
    out.push('');
  }

  out.push('## Conflict check results per query');
  out.push('');
  out.push('checkConflict on the correct decisions, as Rovo calls it (text only, up to 3 results). ✓ = the right call for this kind of query.');
  out.push('');
  out.push(
    table(
      ['Query', 'Type', 'Text', 'Expected conflict', 'Flagged', 'Also returned', 'OK'],
      res.projects.flatMap((p) =>
        p.conflict.map((r) => [
          r.id,
          r.type,
          r.text.replace(/\|/g, '/'),
          r.contradicts || '–',
          r.flagged.join(', ') || '–',
          r.returned.filter((d) => d.verdict !== 'possible conflict').map((d) => d.id).join(', ') || '–',
          r.success ? '✓' : '✗',
        ]),
      ),
    ),
  );
  out.push('');

  out.push('## Breakdowns');
  out.push('');
  out.push(groupTable(res, 'Detection recall by wording', (s) => s.ingestion.recallByWording));
  out.push('');
  out.push(groupTable(res, 'Detection recall by source type', (s) => s.ingestion.recallBySourceType));
  out.push('');
  out.push(groupTable(res, 'False alarms on traps by source type', (s) => s.ingestion.falseAlarmsBySourceType));
  out.push('');
  out.push(groupTable(res, 'Retrieval success by query type (correct decisions loaded)', (s) => s.retrieval.byType));
  out.push('');
  out.push(groupTable(res, 'End-to-end success by query type (as deployed)', (s) => s.e2eStrict.byType));
  out.push('');
  out.push(
    'Success per query: answerable query → a relevant decision is in the top 3 and no replaced decision is shown as current; ' +
      'no-answer query → the search returns "no_matching_decisions".',
  );
  out.push('');

  out.push('## The 10 most useful failures');
  out.push('');
  res.failures.forEach((f, i) => {
    out.push(`**${i + 1}. ${f.title}** — ${f.count}`);
    out.push('');
    out.push(`- Example: ${f.example}`);
    out.push(`- Cause: ${f.cause}`);
    out.push('');
  });

  out.push('## Matches to check by hand');
  out.push('');
  out.push(
    'A saved decision matches a label when it comes from the same page/comment and contains at least 40% of the label\'s evidence words. ' +
      'Scores of 0.4–0.7 are uncertain; "near misses" are saved decisions that matched nothing but came close (0.2–0.4).',
  );
  out.push('');
  const unc = res.uncertain;
  if (unc.length === 0) out.push('_No uncertain matches or near misses._');
  else
    out.push(
      table(
        ['Project', 'Kind', 'Saved excerpt', 'Label', 'Score'],
        unc.map((u) => [u.project, u.kind, (u.excerpt || '').replace(/\|/g, '/').slice(0, 110), u.label, u.score.toFixed(2)]),
      ),
    );
  out.push('');

  out.push('## Not supported yet');
  out.push('');
  for (const line of res.unsupported) out.push(`- ${line}`);
  out.push('');

  out.push('## More metrics worth tracking');
  out.push('');
  out.push('Implemented in this run (in the summary table):');
  out.push('');
  out.push('1. **Review queue precision** – share of "proposed" records that are real decisions; low means reviewers waste time.');
  out.push('2. **Missing rationale rate** – detected decisions saved with "No rationale stated", i.e. the "why" is lost.');
  out.push('3. **False "nothing found"** – answerable questions where search says nothing was decided; the most damaging answer for trust.');
  out.push('4. **Answer hidden pending review** – the right decision was captured but stays invisible because nobody confirmed it.');
  out.push('');
  out.push('Suggested, not implemented:');
  out.push('');
  out.push('5. **Rovo-expanded retrieval** – rerun queries with the synonyms Rovo adds (from the live checklist) to measure the gap to raw-text search.');
  out.push('');

  out.push('## Recommended metrics for the presentation');
  out.push('');
  out.push('1. **Detection recall by wording** (native / phrase / indirect) – shows exactly where capture works and where it does not.');
  out.push('2. **False alarm rate on traps** – proves we do not flood the ledger with questions and jokes.');
  out.push('3. **Recall@3 on correct decisions** – how often the right decision is on screen when someone asks.');
  out.push('4. **No-answer accuracy** – whether the agent says "nothing decided" instead of inventing an answer.');
  out.push('5. **End-to-end success rate (deployed vs all confirmed)** – the honest headline, and how much the review step matters.');
  out.push('6. **Stale answer rate** – whether people get an outdated decision presented as current; the core promise of a ledger.');
  out.push('');

  out.push('## Limitations');
  out.push('');
  out.push('- **Synthetic data.** Written by one author for this evaluation; real pages are messier (tables, long threads, other languages).');
  out.push(`- **Small sample.** ${res.totals.decisions} decisions and ${res.totals.queries} queries: treat differences under ~10 points as noise.`);
  out.push('- **Labels not independently reviewed.** A second reviewer may disagree with some trap labels (e.g. "reminder of an earlier decision").');
  out.push('- **Raw query text.** Queries are sent to `searchDecisions` as written. In Rovo chat the model first adds keywords and synonyms, so real paraphrase results are likely better; the live Rovo checklist measures that.');
  out.push('- **Tests our code, not Rovo.** Whether Rovo phrases answers correctly, cites sources and avoids inventing facts is only covered by `eval/live-rovo-checklist.md`.');
  out.push('- **Fakes.** Forge storage, REST APIs and the queue are in-memory fakes; eventual consistency, rate limits and permissions are not exercised.');
  out.push('- **Text matching.** Field checks (rationale, tags) use word overlap with thresholds (rationale ≥ 50% of words, tags ≥ 50%); borderline cases are listed above.');
  out.push('');
  return out.join('\n');
}

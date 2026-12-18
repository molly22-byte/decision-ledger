/**
 * Builds the evaluation data and checks the labels are consistent.
 *
 *   npm run eval:data
 *
 * For every eval/data/<project>/ folder with a sources.src.js:
 *   1. writes sources.json: the source events (pages, comments, edits) in
 *      date order, each with its ADF body — this is what `npm run eval` reads;
 *   2. checks labels.json against the TEXT (never against the app's output):
 *      every evidence snippet is really in its source, every event and id
 *      referenced exists, and every decision is created exactly once.
 *
 * It exits with code 1 if a check fails, so broken labels are caught early.
 */

import { readdirSync, existsSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resetIds } from './lib/adf.js';

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), 'data');

/** All text in an ADF tree (including code and quotes), for evidence checks. */
export function allText(node) {
  if (!node || typeof node !== 'object') return '';
  if (node.type === 'text') return node.text || '';
  if (node.type === 'mention') return node.attrs?.text || '';
  if (node.type === 'hardBreak') return '\n';
  const inner = (node.content || []).map(allText);
  // Blocks are separated by a newline so words from two blocks don't merge.
  return inner.join(['paragraph', 'text'].includes(node.type) ? '' : '\n');
}

/** Event id used in labels: "<source key>@<version>". */
export const eventId = (s) => `${s.key}@${s.version}`;

function checkLabels(sources, labels) {
  const errors = [];
  const latestText = new Map(); // source key -> text of every version, joined
  for (const s of sources) latestText.set(s.key, `${latestText.get(s.key) || ''}\n${allText(s.adf)}`);
  const events = new Set(sources.map(eventId));
  const decisionIds = new Set(labels.decisions.map((d) => d.id));
  const trapIds = new Set(labels.traps.map((t) => t.id));

  for (const d of labels.decisions) {
    if (!latestText.has(d.source)) errors.push(`${d.id}: unknown source ${d.source}`);
    for (const ev of d.evidence) {
      if (!(latestText.get(d.source) || '').includes(ev)) errors.push(`${d.id}: evidence not found in ${d.source}: "${ev}"`);
    }
    if (d.supersededBy && !decisionIds.has(d.supersededBy)) errors.push(`${d.id}: unknown supersededBy ${d.supersededBy}`);
  }
  for (const t of labels.traps) {
    if (!(latestText.get(t.source) || '').includes(t.evidence)) errors.push(`${t.id}: evidence not found in ${t.source}: "${t.evidence}"`);
  }

  const created = new Map();
  const ignored = new Set();
  for (const step of labels.ingestion) {
    if (!events.has(step.event)) errors.push(`ingestion: unknown event ${step.event}`);
    for (const op of step.expected) {
      if (op.decision && !decisionIds.has(op.decision)) errors.push(`${step.event}: unknown decision ${op.decision}`);
      if (op.trap && !trapIds.has(op.trap)) errors.push(`${step.event}: unknown trap ${op.trap}`);
      if (op.op === 'create' || op.op === 'supersede') created.set(op.decision, (created.get(op.decision) || 0) + 1);
      if (op.op === 'ignore' && op.trap) ignored.add(op.trap);
    }
  }
  for (const id of decisionIds) if (created.get(id) !== 1) errors.push(`${id}: must be created exactly once (got ${created.get(id) || 0})`);
  for (const id of trapIds) if (!ignored.has(id)) errors.push(`${id}: trap is not listed in any ingestion step`);
  for (const ev of events) if (!labels.ingestion.some((s) => s.event === ev)) errors.push(`event ${ev} has no ingestion step`);

  for (const q of labels.queries) {
    for (const id of [...q.relevant, ...(q.staleRisk || []), ...(q.contradicts ? [q.contradicts] : [])]) {
      if (!decisionIds.has(id)) errors.push(`${q.id}: unknown decision ${id}`);
    }
    if (q.noAnswer && q.relevant.length) errors.push(`${q.id}: noAnswer query must have no relevant decisions`);
    if (q.contradicts && !q.relevant.includes(q.contradicts)) errors.push(`${q.id}: contradicted decision must also be relevant`);
  }
  return errors;
}

async function main() {
  let failed = false;
  for (const dir of readdirSync(DATA_DIR).sort()) {
    const srcFile = join(DATA_DIR, dir, 'sources.src.js');
    if (!existsSync(srcFile)) continue;
    resetIds();
    const mod = await import(pathToFileURL(srcFile).href);
    const sources = [...mod.sources].sort((a, b) => a.date.localeCompare(b.date));

    const out = { project: mod.project, people: mod.people, sources };
    writeFileSync(join(DATA_DIR, dir, 'sources.json'), `${JSON.stringify(out, null, 2)}\n`);

    const labelsFile = join(DATA_DIR, dir, 'labels.json');
    const labels = JSON.parse(readFileSync(labelsFile, 'utf8'));
    const errors = checkLabels(sources, labels);
    const pages = new Set(sources.filter((s) => s.type === 'confluence-page').map((s) => s.key)).size;
    const comments = new Set(sources.filter((s) => s.type === 'jira-comment').map((s) => s.key)).size;
    console.log(
      `${dir}: ${pages} pages, ${comments} comments, ${sources.length} events, ` +
        `${labels.decisions.length} decisions, ${labels.traps.length} traps, ${labels.queries.length} queries` +
        (errors.length ? ` — ${errors.length} label error(s):` : ' — labels OK'),
    );
    for (const e of errors) console.log(`  - ${e}`);
    if (errors.length) failed = true;
  }
  if (failed) process.exit(1);
}

main();

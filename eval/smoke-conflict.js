// Quick manual smoke test of the checkConflict ACTION with the fake Forge
// modules: node --import ./eval/lib/register-fakes.js eval/smoke-conflict.js
import { readFileSync } from 'node:fs';
import { loadGoldStore } from './lib/pipeline.js';
import { __setResponder } from './lib/fakes/api.js';
import { checkConflict } from '../src/actions/checkConflict.js';

const dir = new URL('./data/A-fintech/', import.meta.url);
const data = JSON.parse(readFileSync(new URL('sources.json', dir), 'utf8'));
const labels = JSON.parse(readFileSync(new URL('labels.json', dir), 'utf8'));
await loadGoldStore(data, labels);

// Pretend the user can't see one page (permission check returns 404).
const hiddenPage = data.sources.find((s) => s.type === 'confluence-page').id;
__setResponder((product, path) => (path.includes(`/pages/${hiddenPage}`) ? { status: 404, body: {} } : { status: 200, body: {} }));

for (const text of process.argv.slice(2).length ? process.argv.slice(2) : [
  "Let's add the LaunchDarkly SDK for the onboarding experiment",
  'Book the next release for Tuesday',
  'Cache the full card number on the device',
  'Order new office chairs',
]) {
  const res = await checkConflict({ text }, {});
  console.log(`\n> ${text}\n  ${res.result}: ${res.message}`, res.hiddenNoAccessCount ? `(hidden ${res.hiddenNoAccessCount})` : '');
  for (const d of res.decisions || []) console.log(`  - [${d.verdict}] ${d.title} | ${d.decidedBy} ${d.decidedAt.slice(0, 10)} | ${d.reason}`);
}

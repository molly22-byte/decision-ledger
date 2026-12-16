// updateDecision tests: validation, history, supersede links, search status
// filtering and reading old records. Run with `npm test` (no Forge needed).
import { describe, it, expect } from 'vitest';
import { validateUpdateInput, readBoolean, readIncludeAll } from '../src/actions/validation.js';
import { applyUpdate, supersede, MAX_HISTORY } from '../src/model/decisionChanges.js';
import { createDecision } from '../src/model/decision.js';
import { filterByStatus, rankDecisions } from '../src/store/ranking.js';
import { toEntity, fromEntity } from '../src/store/entityMapping.js';
import { decisionsFound, noMatchingDecisions, multipleMatches, decisionReplaced } from '../src/actions/results.js';

let n = 0;
const make = (input) =>
  createDecision(input, { newId: () => `id-${++n}`, now: () => new Date('2026-12-01T00:00:00Z') });
const who = { by: 'Priya', byAccountId: 'acc-1', at: '2026-12-16T09:00:00.000Z', note: 'Team agreed' };

// ---------------------------------------------------------------------------
describe('validateUpdateInput', () => {
  it('accepts an id plus one change', () => {
    const r = validateUpdateInput({ decisionId: 'abc-123', rationale: 'New reason' });
    expect(r).toEqual({
      ok: true,
      value: { decisionId: 'abc-123', query: undefined, replace: false, changes: { rationale: 'New reason' }, note: undefined },
    });
  });

  it('accepts a query instead of an id', () => {
    const r = validateUpdateInput({ query: 'postgres', status: 'Dismissed' });
    expect(r.ok).toBe(true);
    expect(r.value.query).toBe('postgres');
    expect(r.value.changes.status).toBe('dismissed');
  });

  it('requires a decisionId or a meaningful query', () => {
    expect(validateUpdateInput({ status: 'active' }).errors[0]).toMatch(/decisionId or query/);
    expect(validateUpdateInput({ query: '*', status: 'active' }).ok).toBe(false);
    expect(validateUpdateInput({ query: 'the decision', status: 'active' }).ok).toBe(false);
  });

  it('rejects invalid ids, statuses, links and issue keys', () => {
    expect(validateUpdateInput({ decisionId: 'bad id!', status: 'active' }).ok).toBe(false);
    expect(validateUpdateInput({ decisionId: 'a1', status: 'archived' }).errors[0]).toMatch(/status must be one of/);
    expect(validateUpdateInput({ decisionId: 'a1', sourceUrl: 'ftp://x' }).ok).toBe(false);
    expect(validateUpdateInput({ decisionId: 'a1', affects: 'PROJ-1, nope' }).errors[0]).toMatch(/invalid: NOPE/);
  });

  it('requires at least one change in update mode', () => {
    const r = validateUpdateInput({ decisionId: 'a1', note: 'just a note' });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/nothing to change/);
  });

  it('normalises affects to unique uppercase keys', () => {
    expect(validateUpdateInput({ decisionId: 'a1', affects: 'proj-1, PROJ-1, web-22' }).value.changes.affects).toEqual([
      'PROJ-1',
      'WEB-22',
    ]);
  });

  it('replace mode needs the new title and rationale and forbids status', () => {
    expect(validateUpdateInput({ decisionId: 'a1', replace: true, title: 'New' }).errors[0]).toMatch(/rationale of the NEW/);
    expect(validateUpdateInput({ decisionId: 'a1', replace: 'true', title: 'T', rationale: 'R', status: 'active' }).ok).toBe(false);
    const ok = validateUpdateInput({ decisionId: 'a1', replace: 'true', title: 'T', rationale: 'R', note: 'why' });
    expect(ok.ok).toBe(true);
    expect(ok.value.replace).toBe(true);
    expect(ok.value.note).toBe('why');
  });

  it('reads yes/no inputs safely', () => {
    expect(readBoolean(true)).toBe(true);
    expect(readBoolean('TRUE')).toBe(true);
    expect(readBoolean('false')).toBe(false);
    expect(readBoolean(undefined)).toBe(false);
    expect(readIncludeAll({ includeAll: 'yes' })).toBe(true);
    expect(readIncludeAll(undefined)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
describe('applyUpdate (history entries)', () => {
  const base = make({ title: 'Use Postgres', rationale: 'SQL joins', tags: 'db' });

  it('changes fields and records who, when, what and why', () => {
    const { decision, changed } = applyUpdate(base, { rationale: 'Reporting needs joins', status: 'dismissed' }, who);
    expect(changed).toEqual(['rationale: "SQL joins" → "Reporting needs joins"', 'status: active → dismissed']);
    expect(decision.rationale).toBe('Reporting needs joins');
    expect(decision.status).toBe('dismissed');
    expect(decision.updatedAt).toBe(who.at);
    expect(decision.updatedBy).toBe('Priya');
    expect(decision.history).toEqual([
      { at: who.at, by: 'Priya', byAccountId: 'acc-1', changes: changed, note: 'Team agreed' },
    ]);
  });

  it('does not modify the original object', () => {
    applyUpdate(base, { title: 'Other' }, who);
    expect(base.title).toBe('Use Postgres');
    expect(base.history).toEqual([]);
  });

  it('reports no changes when values are the same', () => {
    const r = applyUpdate(base, { title: 'Use Postgres', status: 'active', tags: 'db' }, who);
    expect(r.changed).toEqual([]);
    expect(r.decision).toBe(base);
  });

  it('adds affected issues instead of replacing them', () => {
    const one = applyUpdate(base, { affects: ['PROJ-1'] }, who).decision;
    const two = applyUpdate(one, { affects: ['PROJ-1', 'PROJ-2'] }, who);
    expect(two.decision.affects).toEqual(['PROJ-1', 'PROJ-2']);
    expect(two.changed).toEqual(['affects: added PROJ-2']);
  });

  it('keeps history bounded', () => {
    let d = base;
    for (let i = 0; i < MAX_HISTORY + 5; i++) d = applyUpdate(d, { title: `T${i}` }, who).decision;
    expect(d.history).toHaveLength(MAX_HISTORY);
    expect(d.history.at(-1).changes[0]).toMatch(/→ "T54"/);
  });
});

// ---------------------------------------------------------------------------
describe('supersede', () => {
  it('links old and new decisions both ways', () => {
    const oldD = make({ title: 'Release every two weeks', rationale: 'Avoid Friday incidents' });
    const newD = make({ title: 'Release weekly on Tuesday', rationale: 'Faster feedback' });
    const { oldDecision, newDecision } = supersede(oldD, newD, who);

    expect(oldDecision.status).toBe('superseded');
    expect(oldDecision.supersededBy).toBe(newD.id);
    expect(newDecision.supersedes).toBe(oldD.id);
    expect(newDecision.status).toBe('active');
    expect(oldDecision.history[0].changes).toEqual([
      'status: active → superseded',
      'replaced by "Release weekly on Tuesday"',
    ]);
    expect(newDecision.history[0].changes).toEqual(['created to replace "Release every two weeks"']);
    expect(oldDecision.history[0].note).toBe('Team agreed');
  });

  it('describes the replacement for Rovo', () => {
    const oldD = make({ title: 'A', rationale: 'r' });
    const newD = make({ title: 'B', rationale: 'r' });
    const linked = supersede(oldD, newD, who);
    const r = decisionReplaced(linked.oldDecision, linked.newDecision);
    expect(r.result).toBe('decision_replaced');
    expect(r.oldDecision.supersededBy).toBe(newD.id);
    expect(r.newDecision.supersedes).toBe(oldD.id);
  });
});

// ---------------------------------------------------------------------------
describe('search status filtering', () => {
  const oldRelease = make({ title: 'Release every two weeks', rationale: 'Avoid Friday incidents' });
  const newRelease = make({ title: 'Release weekly', rationale: 'Faster feedback' });
  const linked = supersede(oldRelease, newRelease, who);
  const dismissed = { ...make({ title: 'Release on Fridays', rationale: 'more time' }), status: 'dismissed' };
  const all = [linked.oldDecision, linked.newDecision, dismissed];
  const ranked = rankDecisions(all, { query: 'release', limit: all.length });

  it('returns only active decisions by default', () => {
    const r = filterByStatus(ranked, all);
    expect(r.decisions.map((d) => d.id)).toEqual([newRelease.id]);
  });

  it('points superseded matches to their replacement', () => {
    const r = filterByStatus(ranked, all);
    expect(r.superseded).toHaveLength(1);
    expect(r.superseded[0].decision.id).toBe(oldRelease.id);
    expect(r.superseded[0].replacedBy.id).toBe(newRelease.id);
  });

  it('counts dismissed matches without returning them', () => {
    expect(filterByStatus(ranked, all).hiddenCount).toBe(1);
  });

  it('returns everything with includeAll', () => {
    const r = filterByStatus(ranked, all, { includeAll: true });
    expect(r.decisions).toHaveLength(3);
    expect(r.superseded).toEqual([]);
    expect(r.hiddenCount).toBe(0);
  });

  it('applies the limit to active decisions only', () => {
    const many = Array.from({ length: 4 }, () => make({ title: 'Release notes', rationale: 'r' }));
    const pool = [...many, linked.oldDecision];
    const rk = rankDecisions(pool, { query: 'release', limit: pool.length });
    expect(filterByStatus(rk, pool, { limit: 2 }).decisions).toHaveLength(2);
  });

  it('shapes found / not-found results with superseded notes', () => {
    const r = filterByStatus(ranked, all);
    const found = decisionsFound(r.decisions, 'release', r);
    expect(found.supersededMatches[0].replacedBy.title).toBe('Release weekly');
    expect(found.hiddenNonActiveCount).toBe(1);

    const none = noMatchingDecisions('release', { superseded: r.superseded, hiddenCount: 1 });
    expect(none.result).toBe('no_matching_decisions');
    expect(none.message).toMatch(/replaced/);
    expect(none.message).toMatch(/includeAll/);
  });

  it('never picks one of several candidates', () => {
    const r = multipleMatches([oldRelease, newRelease], 'release');
    expect(r.result).toBe('multiple_matches');
    expect(r.candidates).toHaveLength(2);
    expect(r.message).toMatch(/Nothing was changed/);
  });
});

// ---------------------------------------------------------------------------
describe('stored records', () => {
  it('reads records saved before updates existed', () => {
    const oldRow = { title: 'Use Postgres', rationale: 'SQL', status: 'active', createdAt: '2026-12-15T00:00:00Z' };
    const d = fromEntity('k1', oldRow);
    expect(d).toMatchObject({ updatedAt: null, updatedBy: null, history: [], supersedes: null, supersededBy: null });
  });

  it('round-trips history and links', () => {
    const oldD = make({ title: 'A', rationale: 'r' });
    const newD = make({ title: 'B', rationale: 'r' });
    const { oldDecision } = supersede(oldD, newD, who);
    expect(fromEntity(oldDecision.id, toEntity(oldDecision))).toEqual(oldDecision);
  });
});

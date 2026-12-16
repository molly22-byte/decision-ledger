// Search ranking tests: run with `npm test` (no Forge environment needed).
import { describe, it, expect } from 'vitest';
import { rankDecisions, sortRecent, keywordScore, scopeScore, isPartialMatch } from '../src/store/ranking.js';
import { createDecision } from '../src/model/decision.js';

// Helper that builds a decision with a fixed id and date.
let counter = 0;
function decision({ title, rationale, tags, scope, decidedAt }) {
  counter += 1;
  return createDecision(
    { title, rationale, tags, scope, decidedAt },
    { newId: () => `d${counter}`, now: () => new Date('2026-12-01T00:00:00Z') },
  );
}

const postgres = decision({
  title: 'Use Postgres, not MongoDB',
  rationale: 'Reporting needs SQL joins',
  tags: 'database, postgres, mongodb, reporting',
  decidedAt: '2026-10-01T00:00:00Z',
});
const slack = decision({
  title: 'No Slack for client chats',
  rationale: 'Client data must stay in approved tools',
  decidedAt: '2026-11-01T00:00:00Z',
});
const releases = decision({
  title: 'Release every two weeks on Tuesday',
  rationale: 'Avoid Friday incidents',
  scope: { projectKey: 'WEB' },
  decidedAt: '2026-09-01T00:00:00Z',
});
const all = [postgres, slack, releases];

describe('rankDecisions', () => {
  it('finds a decision by a tag the user asked about', () => {
    const result = rankDecisions(all, { query: 'databases' });
    expect(result.map((d) => d.id)).toEqual([postgres.id]);
  });

  it('matches words in the title or rationale', () => {
    expect(rankDecisions(all, { query: 'slack' })[0].id).toBe(slack.id);
    expect(rankDecisions(all, { query: 'friday incidents' })[0].id).toBe(releases.id);
  });

  it('returns nothing when no keyword overlaps', () => {
    expect(rankDecisions(all, { query: 'kubernetes' })).toEqual([]);
    expect(rankDecisions(all, { query: 'the of and' })).toEqual([]);
  });

  it('puts stronger keyword overlap first', () => {
    // "postgres reporting sql" hits postgres 3 times, nothing else.
    const result = rankDecisions(all, { query: 'client postgres reporting sql' });
    expect(result[0].id).toBe(postgres.id);
    expect(result[1].id).toBe(slack.id);
  });

  it('breaks keyword ties by scope match', () => {
    const webOld = decision({ title: 'Cache API responses', rationale: 'speed', scope: { projectKey: 'WEB' }, decidedAt: '2025-01-01T00:00:00Z' });
    const opsNew = decision({ title: 'Cache API responses', rationale: 'speed', scope: { projectKey: 'OPS' }, decidedAt: '2026-01-01T00:00:00Z' });
    const result = rankDecisions([opsNew, webOld], { query: 'cache', scope: { projectKey: 'WEB' } });
    expect(result.map((d) => d.id)).toEqual([webOld.id, opsNew.id]);
  });

  it('breaks keyword and scope ties by most recent', () => {
    const older = decision({ title: 'Cache API responses', rationale: 'speed', decidedAt: '2025-01-01T00:00:00Z' });
    const newer = decision({ title: 'Cache API responses', rationale: 'speed', decidedAt: '2026-01-01T00:00:00Z' });
    const result = rankDecisions([older, newer], { query: 'cache' });
    expect(result.map((d) => d.id)).toEqual([newer.id, older.id]);
  });

  it('respects the limit', () => {
    const many = Array.from({ length: 10 }, () => decision({ title: 'Cache things', rationale: 'speed' }));
    expect(rankDecisions(many, { query: 'cache', limit: 3 })).toHaveLength(3);
  });

  it('partially matches longer product names (postgresql vs postgres)', () => {
    expect(rankDecisions(all, { query: 'postgresql' })[0].id).toBe(postgres.id);
  });
});

describe('isPartialMatch', () => {
  it('matches long shared prefixes only', () => {
    expect(isPartialMatch('postgre', 'postgresql')).toBe(true);
    expect(isPartialMatch('database', 'data')).toBe(false); // too short
    expect(isPartialMatch('version', 'versioning')).toBe(true);
    expect(isPartialMatch('relea', 'releasemanagement')).toBe(false); // covers too little
  });
});

describe('scoring helpers', () => {
  it('weights tags above title above rationale', () => {
    const d = decision({ title: 'alpha', rationale: 'bravo', tags: 'charlie' });
    expect(keywordScore(d, ['charlie'])).toBeGreaterThan(keywordScore(d, ['alpha']));
    expect(keywordScore(d, ['alpha'])).toBeGreaterThan(keywordScore(d, ['bravo']));
  });

  it('scores scope: match > unscoped > other scope', () => {
    const scope = { projectKey: 'WEB' };
    expect(scopeScore(releases, scope)).toBe(2);
    expect(scopeScore(slack, scope)).toBe(1);
    expect(scopeScore({ scope: { projectKey: 'OPS' } }, scope)).toBe(0);
    expect(scopeScore(releases, {})).toBe(0);
  });
});

describe('sortRecent', () => {
  it('lists newest first', () => {
    expect(sortRecent(all, { limit: 2 }).map((d) => d.id)).toEqual([slack.id, postgres.id]);
  });
});

// Input validation tests: run with `npm test` (no Forge environment needed).
import { describe, it, expect } from 'vitest';
import { validateLogDecisionInput, validateSearchInput, isHttpUrl, LIMITS } from '../src/actions/validation.js';

describe('validateLogDecisionInput', () => {
  it('accepts the minimum: title + rationale', () => {
    const r = validateLogDecisionInput({ title: ' Use Postgres ', rationale: 'SQL joins' });
    expect(r.ok).toBe(true);
    expect(r.value).toMatchObject({ title: 'Use Postgres', rationale: 'SQL joins', scope: {} });
  });

  it('requires title and rationale', () => {
    const r = validateLogDecisionInput({ title: '  ', rationale: '' });
    expect(r.ok).toBe(false);
    expect(r.errors).toHaveLength(2);
    expect(r.errors[0]).toMatch(/title is required/);
    expect(r.errors[1]).toMatch(/rationale is required/);
  });

  it('treats a missing payload as missing inputs', () => {
    expect(validateLogDecisionInput(undefined).ok).toBe(false);
  });

  it('rejects overly long titles', () => {
    const r = validateLogDecisionInput({ title: 'x'.repeat(LIMITS.titleMax + 1), rationale: 'ok' });
    expect(r.ok).toBe(false);
  });

  it('rejects non-http source URLs', () => {
    const r = validateLogDecisionInput({ title: 't', rationale: 'r', sourceUrl: 'javascript:alert(1)' });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/sourceUrl/);
  });

  it('accepts and normalises optional fields', () => {
    const r = validateLogDecisionInput({
      title: 't',
      rationale: 'r',
      decidedBy: 'Priya',
      sourceUrl: 'https://example.atlassian.net/wiki/x',
      tags: 'db, sql',
      projectKey: 'proj',
      spaceKey: 'ENG',
    });
    expect(r.ok).toBe(true);
    expect(r.value.scope).toEqual({ projectKey: 'PROJ', spaceKey: 'ENG' });
    expect(r.value.decidedBy).toBe('Priya');
  });

  it('rejects invalid project keys', () => {
    const r = validateLogDecisionInput({ title: 't', rationale: 'r', projectKey: '12-bad' });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/projectKey/);
  });

  it('ignores empty optional strings sent by Rovo', () => {
    const r = validateLogDecisionInput({ title: 't', rationale: 'r', sourceUrl: '', projectKey: ' ' });
    expect(r.ok).toBe(true);
    expect(r.value.sourceUrl).toBeUndefined();
    expect(r.value.scope).toEqual({});
  });
});

describe('validateSearchInput', () => {
  it('requires a query', () => {
    expect(validateSearchInput({}).ok).toBe(false);
  });

  it('defaults the limit to 5', () => {
    const r = validateSearchInput({ query: 'database' });
    expect(r).toEqual({ ok: true, value: { query: 'database', listAll: false, limit: 5, scope: {} } });
  });

  it('accepts a numeric string limit', () => {
    expect(validateSearchInput({ query: 'database', limit: '3' }).value.limit).toBe(3);
  });

  it('rejects out-of-range or fractional limits', () => {
    expect(validateSearchInput({ query: 'db', limit: 0 }).ok).toBe(false);
    expect(validateSearchInput({ query: 'db', limit: 21 }).ok).toBe(false);
    expect(validateSearchInput({ query: 'db', limit: 2.5 }).ok).toBe(false);
  });

  it('treats "*" as list-most-recent', () => {
    expect(validateSearchInput({ query: '*' }).value.listAll).toBe(true);
  });

  it('rejects queries made only of stop words', () => {
    const r = validateSearchInput({ query: 'did we decide anything' });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/meaningful keyword/);
  });
});

describe('isHttpUrl', () => {
  it('accepts http and https only', () => {
    expect(isHttpUrl('https://a.b/c')).toBe(true);
    expect(isHttpUrl('http://a.b')).toBe(true);
    expect(isHttpUrl('ftp://a.b')).toBe(false);
    expect(isHttpUrl('not a url')).toBe(false);
  });
});

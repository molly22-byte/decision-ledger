// Data model, storage mapping, context and result-shape tests (no Forge needed).
import { describe, it, expect } from 'vitest';
import { createDecision } from '../src/model/decision.js';
import { toEntity, fromEntity } from '../src/store/entityMapping.js';
import { readInvocationContext } from '../src/actions/invocationContext.js';
import { decisionsFound, noMatchingDecisions } from '../src/actions/results.js';

const deps = { newId: () => 'id-1', now: () => new Date('2026-12-15T10:00:00Z') };

describe('createDecision', () => {
  it('applies manual-log defaults and auto-generates tags', () => {
    const d = createDecision({ title: 'Use Postgres, not MongoDB', rationale: 'Reporting needs SQL joins' }, deps);
    expect(d).toMatchObject({
      id: 'id-1',
      status: 'active',
      confidence: 1,
      captureMethod: 'manual',
      decidedBy: 'Unknown',
      decidedAt: '2026-12-15T10:00:00.000Z',
      createdAt: '2026-12-15T10:00:00.000Z',
      source: { type: 'manual', url: null, excerpt: null },
      scope: { projectKey: null, spaceKey: null },
      affects: [],
    });
    expect(d.tags).toEqual(['postgres', 'mongodb', 'reporting', 'sql', 'joins']);
  });

  it('keeps given tags and clamps confidence (for Phase 2 auto-capture)', () => {
    const d = createDecision(
      { title: 't', rationale: 'r', tags: 'A, b', confidence: 7, status: 'proposed', source: { type: 'jira-comment' } },
      deps,
    );
    expect(d.tags).toEqual(['a', 'b']);
    expect(d.confidence).toBe(1);
    expect(d.status).toBe('proposed');
    expect(d.source.type).toBe('jira-comment');
  });
});

describe('entity mapping', () => {
  it('round-trips a decision and drops empty attributes', () => {
    const d = createDecision({ title: 't', rationale: 'r', scope: { projectKey: 'WEB' } }, deps);
    const row = toEntity(d);
    expect(row).not.toHaveProperty('sourceUrl');
    expect(row).not.toHaveProperty('spaceKey');
    expect(row).not.toHaveProperty('affects');
    expect(row.projectKey).toBe('WEB');
    expect(fromEntity('id-1', row)).toEqual(d);
  });
});

describe('readInvocationContext', () => {
  it('reads user and Jira context', () => {
    const r = readInvocationContext(
      { context: { jira: { projectKey: 'FAA', issueKey: 'FAA-1', url: 'https://x/browse/FAA-1' } } },
      { principal: { accountId: 'abc' } },
    );
    expect(r).toEqual({ accountId: 'abc', product: 'jira', projectKey: 'FAA', spaceKey: null, issueKey: 'FAA-1', url: 'https://x/browse/FAA-1' });
  });

  it('reads Confluence context and copes with no context', () => {
    expect(readInvocationContext({ context: { confluence: { spaceKey: 'ENG', url: 'u' } } }, {}).spaceKey).toBe('ENG');
    expect(readInvocationContext(undefined, undefined).accountId).toBeNull();
  });
});

describe('results', () => {
  it('returns an explicit no-match result', () => {
    expect(noMatchingDecisions('kubernetes')).toMatchObject({ result: 'no_matching_decisions', count: 0, decisions: [] });
  });

  it('returns quotable citations', () => {
    const d = createDecision({ title: 't', rationale: 'r', decidedBy: 'Priya', source: { url: 'https://s' } }, deps);
    const r = decisionsFound([d], 't');
    expect(r.decisions[0]).toEqual({
      id: 'id-1', title: 't', rationale: 'r', status: 'active', decidedBy: 'Priya',
      decidedAt: '2026-12-15T10:00:00.000Z', sourceUrl: 'https://s', tags: d.tags,
      projectKey: null, spaceKey: null,
    });
  });
});

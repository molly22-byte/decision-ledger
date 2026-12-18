// Permission helpers (Phase 3): run with `npm test`. The REST calls themselves
// need a real site; here we test what we check and how answers are read.
import { describe, it, expect } from 'vitest';
import { sourceRef, accessFromStatus, filterVisible } from '../src/permissions/sourceAccess.js';

describe('sourceRef: what to check for each decision', () => {
  it('captured from a Confluence page -> that page', () => {
    expect(sourceRef({ source: { type: 'confluence-page', id: '123', url: 'https://x.atlassian.net/wiki/spaces/A/pages/123' } })).toEqual({
      kind: 'confluence-page',
      pageId: '123',
    });
  });

  it('captured from a Jira comment -> that comment on its issue', () => {
    const d = { source: { type: 'jira-comment', id: '10001', url: 'https://x.atlassian.net/browse/FERN-12?focusedCommentId=10001' } };
    expect(sourceRef(d)).toEqual({ kind: 'jira-comment', issueKey: 'FERN-12', commentId: '10001' });
  });

  it('Jira comment without a link falls back to the last affected issue', () => {
    expect(sourceRef({ source: { type: 'jira-comment', id: '7' }, affects: ['A-1', 'A-2'] })).toEqual({
      kind: 'jira-comment',
      issueKey: 'A-2',
      commentId: '7',
    });
  });

  it('logged in chat with a link to a page or an issue -> that page or issue', () => {
    expect(sourceRef({ source: { type: 'manual', url: 'https://x.atlassian.net/wiki/spaces/A/pages/55/Title' } })).toEqual({
      kind: 'confluence-page',
      pageId: '55',
    });
    expect(sourceRef({ source: { type: 'manual', url: 'https://x.atlassian.net/browse/WEB-9' } })).toEqual({
      kind: 'jira-issue',
      issueKey: 'WEB-9',
    });
  });

  it('logged in chat without such a link -> nothing to check (known gap)', () => {
    expect(sourceRef({ source: { type: 'manual', url: null } })).toEqual({ kind: 'none' });
    expect(sourceRef({ source: { type: 'manual', url: 'https://docs.google.com/x' } })).toEqual({ kind: 'none' });
    expect(sourceRef({})).toEqual({ kind: 'none' });
  });
});

describe('accessFromStatus', () => {
  it('reads HTTP answers, failing closed on anything unclear', () => {
    expect(accessFromStatus(200)).toBe('yes');
    expect(accessFromStatus(403)).toBe('no');
    expect(accessFromStatus(404)).toBe('no');
    expect(accessFromStatus(401)).toBe('unknown');
    expect(accessFromStatus(429)).toBe('unknown');
    expect(accessFromStatus(500)).toBe('unknown');
  });
});

describe('filterVisible', () => {
  it('keeps only "yes" and counts the rest', async () => {
    const ds = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const answers = { a: 'yes', b: 'no', c: 'unknown' };
    const out = await filterVisible(ds, async (d) => answers[d.id]);
    expect(out).toEqual({ visible: [{ id: 'a' }], hiddenNoAccess: 1, unverified: 1 });
  });
});

// "Not relevant" marks and issue text for the Jira panel (Phase 3): run with `npm test`.
import { describe, it, expect } from 'vitest';
import { markNotRelevant, hiddenIdSet, isDecisionId, MAX_HIDDEN_PER_ISSUE } from '../src/conflict/notRelevant.js';
import { issueText } from '../src/conflict/issueText.js';
import { runConflictCheck } from '../src/conflict/runConflictCheck.js';

// Minimal ADF builders (Jira descriptions are ADF documents).
const doc = (...content) => ({ version: 1, type: 'doc', content });
const p = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
const codeBlock = (t) => ({ type: 'codeBlock', content: [{ type: 'text', text: t }] });

const at = '2026-12-18T10:00:00.000Z';

describe('markNotRelevant', () => {
  it('adds a mark with who and when, without changing the old map', () => {
    const before = {};
    const after = markNotRelevant(before, 'dec-1', { by: 'acc-1', at });
    expect(after).toEqual({ 'dec-1': { by: 'acc-1', at } });
    expect(before).toEqual({});
  });

  it('marking twice keeps the first mark', () => {
    const once = markNotRelevant({}, 'dec-1', { by: 'acc-1', at });
    const twice = markNotRelevant(once, 'dec-1', { by: 'acc-2', at: '2027-01-01T00:00:00Z' });
    expect(twice).toBe(once);
  });

  it('rejects ids that are not decision ids', () => {
    for (const bad of ['', 'a b', '../x', null, 42, 'x'.repeat(201)]) {
      expect(isDecisionId(bad)).toBe(false);
      expect(() => markNotRelevant({}, bad, { by: 'acc', at })).toThrow();
    }
  });

  it('caps the number of hidden decisions per issue', () => {
    const full = Object.fromEntries(Array.from({ length: MAX_HIDDEN_PER_ISSUE }, (_, i) => [`d${i}`, { by: null, at }]));
    expect(() => markNotRelevant(full, 'one-more', { by: null, at })).toThrow();
  });

  it('copes with a missing map', () => {
    expect(markNotRelevant(undefined, 'dec-1', { at })).toEqual({ 'dec-1': { by: null, at } });
    expect(hiddenIdSet(undefined).size).toBe(0);
  });

  it('a hidden decision stays hidden in the check, others still show', async () => {
    const map = markNotRelevant({}, 'slack', { by: 'acc-1', at });
    const d = (id, title) => ({ decision: { id, title, rationale: 'r', status: 'active', source: {} }, replaced: null });
    const out = await runConflictCheck(
      { text: 'Move client chats to Slack', hiddenIds: hiddenIdSet(map) },
      { findCandidates: async () => [d('slack', 'No Slack for client chats'), d('teams', 'Client calls in Teams')] },
    );
    expect(out.judged.map((j) => j.decision.id)).toEqual(['teams']);
    expect(out.hiddenNotRelevant).toBe(1);
  });
});

describe('issueText', () => {
  it('joins the summary and the description text', () => {
    const text = issueText({ summary: 'Move client chats to Slack', description: doc(p('Teams is slow for quick replies.')) });
    expect(text).toBe('Move client chats to Slack.\nTeams is slow for quick replies.');
  });

  it('skips code blocks and works without a description', () => {
    expect(issueText({ summary: 'Upgrade build', description: doc(codeBlock('npm i slack')) })).toBe('Upgrade build');
    expect(issueText({ summary: 'Only a summary', description: null })).toBe('Only a summary');
    expect(issueText({})).toBe('');
  });

  it('caps very long descriptions', () => {
    expect(issueText({ summary: 'x', description: 'y'.repeat(10000) }).length).toBe(5000);
  });
});

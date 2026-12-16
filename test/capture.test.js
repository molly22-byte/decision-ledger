// Phase 2 auto-capture tests: detector, extractor, dedupe, processing, jobs.
// Run with `npm test` (no Forge environment needed).
import { describe, it, expect } from 'vitest';
import {
  pageWithDecisionItems,
  pageWithPhrases,
  pageWithoutDecisions,
  pageWithNonDecisions,
  jiraComment,
  pageWithText,
} from './fixtures/adf.js';
import { adfToBlocks } from '../src/capture/adfText.js';
import { detectDecisions, isDecisionSentence, isQuestion, splitSentences } from '../src/capture/detector.js';
import { splitRationale, cleanTitle, findIssueKeys, buildCapturedInput, shorten, NO_RATIONALE } from '../src/capture/extractor.js';
import { planCapture, slotOf, textHash, capturedDecisionId, similarity } from '../src/capture/dedupe.js';
import { processContent, MAX_DECISIONS_PER_RUN } from '../src/capture/processContent.js';
import { confluenceJob, jiraCommentJob, concurrencyKey } from '../src/capture/captureJobs.js';
import { confluencePageUrl, jiraCommentUrl } from '../src/capture/sources.js';
import { validateListProposedInput } from '../src/actions/validation.js';
import { toCitation } from '../src/actions/results.js';

// ---------------------------------------------------------------------------
describe('adfToBlocks', () => {
  it('reads decision items, paragraphs and list items; skips code and quotes', () => {
    const blocks = adfToBlocks(pageWithPhrases);
    const texts = blocks.map((b) => b.text);
    expect(texts).toContain('Decision: adopt Postgres for reporting due to SQL joins');
    expect(texts.join(' ')).not.toMatch(/tabs/); // code block
    expect(texts.join(' ')).not.toMatch(/2019/); // blockquote
    expect(texts.join(' ')).not.toMatch(/inline code/); // inline code mark
  });
});

// ---------------------------------------------------------------------------
describe('detectDecisions', () => {
  it('Method A: finds decided Confluence decision items only', () => {
    expect(detectDecisions(pageWithDecisionItems)).toEqual([
      {
        method: 'native-decision-item',
        text: 'No Slack for client chats because client data must stay in approved tools.',
        localId: 'dec-1',
      },
    ]);
  });

  it('Method B: one decision per sentence or list item', () => {
    const found = detectDecisions(pageWithPhrases);
    expect(found.map((f) => f.text)).toEqual([
      'We decided to release every Tuesday since Friday releases caused incidents.',
      'Decision: adopt Postgres for reporting due to SQL joins',
      'We will not support IE11.',
    ]);
    expect(found.every((f) => f.method === 'phrase-match')).toBe(true);
  });

  it('finds nothing on a page without decisions', () => {
    expect(detectDecisions(pageWithoutDecisions)).toEqual([]);
  });

  it('ignores questions, negations and quoted text', () => {
    expect(detectDecisions(pageWithNonDecisions)).toEqual([]);
    expect(isQuestion('Should we decide on a database')).toBe(true);
    expect(isDecisionSentence('Should we decide on a database this week?')).toBe(false);
    expect(isDecisionSentence('We decided to use Postgres.')).toBe(true);
    expect(isDecisionSentence('we AGREED to ship weekly')).toBe(true);
  });

  it('counts the same sentence only once per document', () => {
    const adf = pageWithText('We decided to use Postgres.', 'We decided to use Postgres.');
    expect(detectDecisions(adf)).toHaveLength(1);
  });

  it('handles empty or odd input safely', () => {
    expect(detectDecisions(null)).toEqual([]);
    expect(detectDecisions({ type: 'doc', content: [{ type: 'paragraph' }] })).toEqual([]);
  });

  it('splits sentences on punctuation and line breaks', () => {
    expect(splitSentences('One. Two!\nThree? four')).toEqual(['One.', 'Two!', 'Three? four']);
  });
});

// ---------------------------------------------------------------------------
describe('extractor', () => {
  it('splits title and rationale', () => {
    expect(splitRationale('No Slack for client chats because client data must stay in approved tools.')).toEqual({
      decision: 'No Slack for client chats',
      rationale: 'client data must stay in approved tools',
    });
    expect(splitRationale('We decided to release every Tuesday since Friday releases caused incidents.')).toEqual({
      decision: 'We decided to release every Tuesday',
      rationale: 'Friday releases caused incidents',
    });
    expect(splitRationale('We will not support IE11.')).toEqual({ decision: 'We will not support IE11', rationale: null });
  });

  it('cleans titles: removes lead-ins and trailing "see KEY-1"', () => {
    expect(cleanTitle('We decided to release every Tuesday')).toBe('Release every Tuesday');
    expect(cleanTitle('Decision: adopt Postgres for reporting')).toBe('Adopt Postgres for reporting');
    expect(cleanTitle('We agreed to version all public APIs (v1, v2), see DL-12')).toBe('Version all public APIs (v1, v2)');
    expect(cleanTitle('We will not support IE11')).toBe('We will not support IE11');
  });

  it('shortens long titles at a word boundary', () => {
    const long = 'word '.repeat(60).trim();
    const out = shorten(long, 120);
    expect(out.length).toBeLessThanOrEqual(120);
    expect(out.endsWith('…')).toBe(true);
  });

  it('finds Jira issue keys but not things like UTF-8', () => {
    expect(findIssueKeys('see DL-12 and ABC-7, not UTF-8 or v1-2')).toEqual(['DL-12', 'ABC-7']);
  });

  it('builds a proposed decision from a phrase match', () => {
    const input = buildCapturedInput(
      { method: 'phrase-match', text: 'We decided to release every Tuesday since Friday releases caused incidents.' },
      {
        sourceType: 'confluence-page',
        sourceId: '123',
        url: 'https://x/wiki/p/123',
        scope: { spaceKey: 'ENG' },
        author: { displayName: 'Priya', accountId: 'acc-1' },
        date: '2026-12-16T10:00:00.000Z',
      },
    );
    expect(input).toMatchObject({
      title: 'Release every Tuesday',
      rationale: 'Friday releases caused incidents',
      status: 'proposed',
      confidence: 0.6,
      captureMethod: 'phrase-match',
      decidedBy: 'Priya',
      decidedAt: '2026-12-16T10:00:00.000Z',
      source: { type: 'confluence-page', id: '123', url: 'https://x/wiki/p/123' },
      scope: { spaceKey: 'ENG' },
    });
    expect(input.source.excerpt.length).toBeLessThanOrEqual(300);
  });

  it('marks native decision items active with full confidence, and fills a missing rationale', () => {
    const input = buildCapturedInput({ method: 'native-decision-item', text: 'Use Postgres' }, { sourceType: 'confluence-page', sourceId: '1' });
    expect(input).toMatchObject({ status: 'active', confidence: 1, rationale: NO_RATIONALE, decidedBy: 'Unknown user' });
  });
});

// ---------------------------------------------------------------------------
describe('dedupe planning', () => {
  const ids = { sourceType: 'confluence-page', sourceId: '42' };

  it('uses localId for decision items and a text hash for phrases', () => {
    expect(slotOf({ localId: 'dec-1', text: 'x' })).toBe('n:dec-1');
    expect(slotOf({ text: 'We decided X.' })).toBe(`p:${textHash('we decided x')}`);
  });

  it('builds stable, storage-safe decision ids', () => {
    expect(capturedDecisionId('confluence-page', '42', 'n:dec-1')).toBe('cap-cp-42-n-dec-1');
    expect(capturedDecisionId('jira-comment', '9', 'p:abc')).toBe('cap-jc-9-p-abc');
  });

  it('creates everything the first time, nothing the second time', () => {
    const items = detectDecisions(pageWithPhrases);
    const first = planCapture({}, items, ids);
    expect(first.creates).toHaveLength(3);
    const second = planCapture(first.nextIndex, items, ids);
    expect(second.creates).toHaveLength(0);
    expect(second.updates).toHaveLength(0);
    expect(second.unchanged).toHaveLength(3);
  });

  it('measures how similar two sentences are', () => {
    expect(similarity('We decided to release every Tuesday', 'We decided to release every Wednesday')).toBeGreaterThan(0.5);
    expect(similarity('We decided to release every Tuesday', 'We will not support IE11')).toBeLessThan(0.2);
    expect(similarity('We decided to use Postgres', 'We decided to drop Slack')).toBeLessThan(0.5);
  });
});

// ---------------------------------------------------------------------------
// In-memory storage so processContent can run without Forge.
function fakeStore() {
  const decisions = new Map();
  const indexes = new Map();
  return {
    decisions,
    deps: {
      loadIndex: async (k) => indexes.get(k),
      getDecision: async (id) => decisions.get(id) || null,
      saveCapture: async (list, k, index) => {
        for (const d of list) decisions.set(d.id, d);
        indexes.set(k, index);
      },
      now: () => new Date('2026-12-16T12:00:00.000Z'),
    },
  };
}

const page = (adf, overrides = {}) => ({
  sourceType: 'confluence-page',
  sourceId: '555',
  title: 'Weekly sync',
  adf,
  url: 'https://site/wiki/spaces/ENG/pages/555',
  scope: { spaceKey: 'ENG' },
  author: { accountId: 'acc-1', accountType: 'atlassian', displayName: 'Priya' },
  date: '2026-12-16T10:00:00.000Z',
  ...overrides,
});

describe('processContent (re-edited page: no duplicates)', () => {
  it('saves captured decisions once, then skips unchanged ones', async () => {
    const { decisions, deps } = fakeStore();
    const adf = pageWithText(
      'We decided to release every Tuesday since Friday releases caused incidents.',
      'We will not support IE11.',
    );
    expect(await processContent(page(adf), deps)).toMatchObject({ created: 2, updated: 0, unchanged: 0 });
    expect(await processContent(page(adf), deps)).toMatchObject({ created: 0, updated: 0, unchanged: 2 });
    expect(decisions.size).toBe(2);
  });

  it('updates a decision whose sentence was edited, with a history entry', async () => {
    const { decisions, deps } = fakeStore();
    await processContent(page(pageWithText('We decided to release every Tuesday since Friday releases caused incidents.')), deps);
    const [id] = decisions.keys();

    const edited = pageWithText('We decided to release every Wednesday since Friday releases caused incidents.');
    const s = await processContent(page(edited, { author: { accountId: 'acc-2', displayName: 'Sam' }, date: '2026-12-17T09:00:00.000Z' }), deps);

    expect(s).toMatchObject({ created: 0, updated: 1 });
    expect(decisions.size).toBe(1);
    const d = decisions.get(id);
    expect(d.title).toBe('Release every Wednesday');
    expect(d.history).toHaveLength(1);
    expect(d.history[0]).toMatchObject({ by: 'Sam', at: '2026-12-17T09:00:00.000Z', note: 'Source page was edited' });
    expect(d.history[0].changes[0]).toMatch(/Tuesday.*→.*Wednesday/);
    expect(d.source.excerpt).toMatch(/Wednesday/);
  });

  it('updates an edited decision item in place (same localId)', async () => {
    const { decisions, deps } = fakeStore();
    await processContent(page(pageWithDecisionItems), deps);
    const edited = structuredClone(pageWithDecisionItems);
    edited.content[1].content[0].content[0].text = 'No Slack or WhatsApp for client chats because client data must stay in approved tools.';
    const s = await processContent(page(edited), deps);
    expect(s).toMatchObject({ created: 0, updated: 1 });
    expect(decisions.get('cap-cp-555-n-dec-1').title).toBe('No Slack or WhatsApp for client chats');
  });

  it('keeps the status the team chose when the text changes', async () => {
    const { decisions, deps } = fakeStore();
    await processContent(page(pageWithText('We decided to release every Tuesday.')), deps);
    const [id] = decisions.keys();
    decisions.set(id, { ...decisions.get(id), status: 'dismissed' });
    await processContent(page(pageWithText('We decided to release every Tuesday morning.')), deps);
    expect(decisions.get(id).status).toBe('dismissed');
  });

  it('leaves decisions removed from the page as they are', async () => {
    const { decisions, deps } = fakeStore();
    await processContent(page(pageWithText('We decided to release every Tuesday.', 'We will not support IE11.')), deps);
    const s = await processContent(page(pageWithText('We will not support IE11.')), deps);
    expect(s).toMatchObject({ created: 0, updated: 0, unchanged: 1 });
    expect(decisions.size).toBe(2);
  });

  it('stores native items as active and phrases as proposed', async () => {
    const { decisions, deps } = fakeStore();
    await processContent(page(pageWithDecisionItems), deps);
    await processContent(page(pageWithText('We decided to release every Tuesday.'), { sourceId: '556' }), deps);
    const all = [...decisions.values()];
    expect(all.find((d) => d.captureMethod === 'native-decision-item')).toMatchObject({ status: 'active', confidence: 1 });
    expect(all.find((d) => d.captureMethod === 'phrase-match')).toMatchObject({ status: 'proposed', confidence: 0.6 });
  });

  it('skips content written by an app', async () => {
    const { decisions, deps } = fakeStore();
    const s = await processContent(page(pageWithPhrases, { author: { accountType: 'app' } }), deps);
    expect(s.skipped).toMatch(/app/);
    expect(decisions.size).toBe(0);
  });

  it(`saves at most ${MAX_DECISIONS_PER_RUN} decisions per run`, async () => {
    const { decisions, deps } = fakeStore();
    const sentences = Array.from({ length: 25 }, (_, i) => `We decided to adopt tool number ${i + 1}.`);
    const s = await processContent(page(pageWithText(...sentences)), deps);
    expect(s.created).toBe(MAX_DECISIONS_PER_RUN);
    expect(s.trimmed).toBe(5);
    expect(decisions.size).toBe(MAX_DECISIONS_PER_RUN);
  });
});

// ---------------------------------------------------------------------------
describe('Jira comment with an issue key', () => {
  const event = {
    eventType: 'avi:jira:commented:issue',
    selfGenerated: false,
    issue: { id: '10073', key: 'DL-5', fields: { project: { key: 'DL' } } },
    comment: { id: '10038', author: { accountId: 'acc-1', accountType: 'atlassian' }, body: jiraComment },
  };

  it('turns the event into a small queue job', () => {
    expect(jiraCommentJob(event)).toEqual({ type: 'jira-comment', id: '10038', issueKey: 'DL-5', projectKey: 'DL' });
  });

  it('captures the decision with the issue keys it affects', async () => {
    const { decisions, deps } = fakeStore();
    const s = await processContent(
      {
        sourceType: 'jira-comment',
        sourceId: '10038',
        adf: jiraComment,
        url: jiraCommentUrl('https://site.atlassian.net/rest/api/3/issue/10073/comment/10038', 'DL-5', '10038'),
        scope: { projectKey: 'DL' },
        author: { accountId: 'acc-1', accountType: 'atlassian', displayName: 'Priya' },
        date: '2026-12-16T10:00:00.000Z',
        issueKey: 'DL-5',
      },
      deps,
    );
    expect(s.created).toBe(1);
    const d = [...decisions.values()][0];
    expect(d).toMatchObject({
      title: 'Version all public APIs (v1, v2)',
      status: 'proposed',
      affects: ['DL-12', 'DL-5'],
      scope: { projectKey: 'DL', spaceKey: null },
      source: { type: 'jira-comment', id: '10038', url: 'https://site.atlassian.net/browse/DL-5?focusedCommentId=10038' },
    });
    expect(d.id).toMatch(/^cap-jc-10038-p-/);
  });
});

// ---------------------------------------------------------------------------
describe('trigger jobs', () => {
  const pageEvent = {
    eventType: 'avi:confluence:created:page',
    selfGenerated: false,
    content: { id: '838205441', type: 'page', status: 'current', space: { key: 'SP' }, version: { by: { accountType: 'atlassian' } } },
  };

  it('queues current pages', () => {
    expect(confluenceJob(pageEvent)).toEqual({ type: 'confluence-page', id: '838205441', spaceKey: 'SP' });
  });

  it('ignores self-generated events, drafts, blog posts and app edits', () => {
    expect(confluenceJob({ ...pageEvent, selfGenerated: true })).toBeNull();
    expect(confluenceJob({ ...pageEvent, content: { ...pageEvent.content, status: 'draft' } })).toBeNull();
    expect(confluenceJob({ ...pageEvent, content: { ...pageEvent.content, type: 'blogpost' } })).toBeNull();
    expect(confluenceJob({ ...pageEvent, content: { ...pageEvent.content, version: { by: { accountType: 'app' } } } })).toBeNull();
    expect(jiraCommentJob({ issue: { key: 'A-1' }, comment: { id: '1', author: { accountType: 'app' } } })).toBeNull();
  });

  it('limits concurrency per page/comment with a safe key', () => {
    expect(concurrencyKey({ type: 'confluence-page', id: '838205441' })).toBe('confluence-page-838205441');
  });
});

// ---------------------------------------------------------------------------
describe('links, review input and citations', () => {
  it('builds page and comment links', () => {
    expect(confluencePageUrl({ base: 'https://s.atlassian.net/wiki', webui: '/spaces/ENG/pages/1/X' })).toBe(
      'https://s.atlassian.net/wiki/spaces/ENG/pages/1/X',
    );
    expect(confluencePageUrl({ webui: '/spaces/x' })).toBeNull();
    expect(jiraCommentUrl('not a url', 'A-1', '2')).toBeNull();
  });

  it('validates listProposed inputs', () => {
    expect(validateListProposedInput({})).toEqual({ ok: true, value: { limit: 10, scope: {} } });
    expect(validateListProposedInput({ spaceKey: 'ENG', limit: '3' }).value).toEqual({ limit: 3, scope: { spaceKey: 'ENG' } });
    expect(validateListProposedInput({ limit: 50 }).ok).toBe(false);
  });

  it('quotes the source text for captured decisions', () => {
    const c = toCitation({
      id: 'x', title: 't', rationale: 'r', status: 'proposed', tags: [], scope: {},
      captureMethod: 'phrase-match', confidence: 0.6, source: { url: 'u', excerpt: 'We decided t.' },
    });
    expect(c).toMatchObject({ captureMethod: 'phrase-match', confidence: 0.6, sourceExcerpt: 'We decided t.' });
  });
});

// Sample ADF documents (shaped like real Confluence page / Jira comment bodies).

const text = (t, marks) => (marks ? { type: 'text', text: t, marks } : { type: 'text', text: t });
const p = (...content) => ({ type: 'paragraph', content });
const doc = (...content) => ({ version: 1, type: 'doc', content });
const bullets = (...items) => ({
  type: 'bulletList',
  content: items.map((t) => ({ type: 'listItem', content: [p(text(t))] })),
});

/** "Weekly sync" page with native decision items (one decided, one not). */
export const pageWithDecisionItems = doc(
  { type: 'heading', attrs: { level: 2 }, content: [text('Weekly sync')] },
  {
    type: 'decisionList',
    attrs: { localId: 'list-1' },
    content: [
      {
        type: 'decisionItem',
        attrs: { localId: 'dec-1', state: 'DECIDED' },
        content: [text('No Slack for client chats because client data must stay in approved tools.')],
      },
      {
        type: 'decisionItem',
        attrs: { localId: 'dec-2', state: 'UNDECIDED' },
        content: [text('Maybe move standup to 10am')],
      },
    ],
  },
);

/** Page with phrase decisions in paragraphs and list items, plus noise. */
export const pageWithPhrases = doc(
  p(text('Notes from planning. We decided to release every Tuesday since Friday releases caused incidents. Lunch was great.')),
  bullets('Decision: adopt Postgres for reporting due to SQL joins', 'Bob will send the agenda'),
  p(text('We will not support IE11.')),
  { type: 'codeBlock', content: [text('// we decided to use tabs')] },
  { type: 'blockquote', content: [p(text('We agreed to ship on Fridays (quoted from 2019).'))] },
  p(text('Use '), text('we decided to inline code', [{ type: 'code' }]), text(' here.')),
);

/** Page with no decisions at all. */
export const pageWithoutDecisions = doc(
  p(text('Agenda: review the roadmap, discuss hiring.')),
  bullets('Alice: demo', 'Bob: retro'),
);

/** Questions, negations and quotes that must NOT be captured. */
export const pageWithNonDecisions = doc(
  p(text('Should we decide on a database this week?')),
  p(text('Did we agree to the new release plan?')),
  p(text("We haven't decided to drop MongoDB yet.")),
  p(text('He said "we decided to rewrite everything" but that was a joke.')),
);

/** Jira comment body. */
export const jiraComment = doc(p(text('We agreed to version all public APIs (v1, v2), see DL-12.')));

/** Builds a one-paragraph page, for edit tests. */
export const pageWithText = (...sentences) => doc(...sentences.map((s) => p(text(s))));

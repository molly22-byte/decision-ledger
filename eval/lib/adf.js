/**
 * Tiny builders for ADF (Atlassian Document Format), the JSON that Confluence
 * pages and Jira comments are stored in. We use them to WRITE the synthetic
 * evaluation data in a readable way; eval/build-data.js then saves the result
 * as plain ADF JSON (eval/data/<project>/sources.json), which is what the
 * evaluation actually reads.
 *
 *   doc(h(2, 'Weekly sync'), p('Some text ', mention('Priya Raman'), '.'))
 *
 * Strings passed where inline content is expected become text nodes.
 */

let idCounter = 0;
/** Deterministic local ids, so regenerating the data gives identical files. */
const nextId = (prefix) => `${prefix}-${String(++idCounter).padStart(4, '0')}`;

/** Resets the local-id counter (called once per project so ids are stable). */
export function resetIds() {
  idCounter = 0;
}

/** Turns strings into text nodes; leaves ADF nodes untouched. */
function inline(parts) {
  return parts.filter((x) => x !== null && x !== undefined && x !== '').map((x) => (typeof x === 'string' ? { type: 'text', text: x } : x));
}

export const doc = (...content) => ({ version: 1, type: 'doc', content });
export const p = (...parts) => ({ type: 'paragraph', content: inline(parts) });
export const h = (level, text) => ({ type: 'heading', attrs: { level }, content: inline([text]) });
export const strong = (text) => ({ type: 'text', text, marks: [{ type: 'strong' }] });
export const em = (text) => ({ type: 'text', text, marks: [{ type: 'em' }] });
export const codeSpan = (text) => ({ type: 'text', text, marks: [{ type: 'code' }] });
export const br = () => ({ type: 'hardBreak' });
export const rule = () => ({ type: 'rule' });

/** @-mention of a (fictional) person. */
export const mention = (name) => ({
  type: 'mention',
  attrs: { id: `acc-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`, text: `@${name}` },
});

/** Bullet list; each item is a string or an array of inline parts. */
export const ul = (...items) => ({
  type: 'bulletList',
  content: items.map((item) => ({ type: 'listItem', content: [p(...(Array.isArray(item) ? item : [item]))] })),
});

/** Numbered list. */
export const ol = (...items) => ({
  type: 'orderedList',
  attrs: { order: 1 },
  content: items.map((item) => ({ type: 'listItem', content: [p(...(Array.isArray(item) ? item : [item]))] })),
});

/**
 * Confluence decision list. Each item: { text, state: 'DECIDED'|'UNDECIDED', id? }.
 * `id` becomes the item's localId, which the app uses to recognise the same
 * decision item across page edits — so give the SAME id in both versions.
 */
export const decisions = (...items) => ({
  type: 'decisionList',
  attrs: { localId: nextId('dl') },
  content: items.map((it) => ({
    type: 'decisionItem',
    attrs: { localId: it.id || nextId('di'), state: it.state || 'DECIDED' },
    content: inline(Array.isArray(it.text) ? it.text : [it.text]),
  })),
});

/** Confluence action items (task list). Each item: { text, done? }. */
export const tasks = (...items) => ({
  type: 'taskList',
  attrs: { localId: nextId('tl') },
  content: items.map((it) => ({
    type: 'taskItem',
    attrs: { localId: nextId('ti'), state: it.done ? 'DONE' : 'TODO' },
    content: inline(Array.isArray(it.text) ? it.text : [it.text]),
  })),
});

/** Block quote of one or more paragraphs. */
export const quote = (...paras) => ({ type: 'blockquote', content: paras.map((t) => p(t)) });

/** Code block. */
export const code = (text, language = 'text') => ({ type: 'codeBlock', attrs: { language }, content: [{ type: 'text', text }] });

/** Info / note panel. */
export const panel = (panelType, ...content) => ({ type: 'panel', attrs: { panelType }, content });

/**
 * Turns an ADF document (Atlassian Document Format: the JSON that Confluence
 * pages and Jira comments are stored in) into a flat list of text blocks.
 *
 *   [{ kind: 'decision', text: 'No Slack for client chats …', localId: 'abc', state: 'DECIDED' },
 *    { kind: 'text',     text: 'We decided to release every Tuesday …' }]
 *
 * - Confluence "decision" items (decisionItem nodes) become kind 'decision'.
 * - Paragraphs, headings and task items become kind 'text', one block each,
 *   so every list item is its own block.
 * - Code (code blocks and inline code) and quotes (blockquote) are skipped:
 *   decisions quoted from elsewhere or shown as code are not real decisions.
 *
 * Pure function — tested in test/capture.test.js.
 */

// Nodes we never read text from.
const SKIP_NODES = new Set([
  'codeBlock',
  'blockquote',
  'extension',
  'bodiedExtension',
  'inlineExtension',
  'media',
  'mediaSingle',
  'mediaGroup',
  'mediaInline',
]);

// Nodes whose inline content forms one text block.
const TEXT_BLOCK_NODES = new Set(['paragraph', 'heading', 'taskItem']);

/** True if a text node is formatted as inline code. */
function isCode(node) {
  return Array.isArray(node.marks) && node.marks.some((m) => m.type === 'code');
}

/** Concatenates the text of inline nodes (text, mentions, line breaks …). */
function inlineText(nodes = []) {
  let out = '';
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    switch (node.type) {
      case 'text':
        if (!isCode(node)) out += node.text || '';
        break;
      case 'hardBreak':
        out += '\n';
        break;
      case 'mention':
      case 'emoji':
      case 'status':
        out += node.attrs?.text || '';
        break;
      default:
        // Unknown inline node with children (e.g. future node types): read them.
        if (Array.isArray(node.content)) out += inlineText(node.content);
    }
  }
  return out;
}

/**
 * @param {object} adf  ADF document ({ type: 'doc', content: [...] })
 * @returns {{kind: 'decision'|'text', text: string, localId?: string, state?: string}[]}
 */
export function adfToBlocks(adf) {
  const blocks = [];

  function walk(node) {
    if (!node || typeof node !== 'object' || SKIP_NODES.has(node.type)) return;

    if (node.type === 'decisionItem') {
      const text = inlineText(node.content).trim();
      if (text) blocks.push({ kind: 'decision', text, localId: node.attrs?.localId || null, state: node.attrs?.state || null });
      return;
    }
    if (TEXT_BLOCK_NODES.has(node.type)) {
      const text = inlineText(node.content).trim();
      if (text) blocks.push({ kind: 'text', text });
      return;
    }
    for (const child of node.content || []) walk(child);
  }

  walk(adf);
  return blocks;
}

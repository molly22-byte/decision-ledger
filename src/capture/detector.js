/**
 * Finds decisions in an ADF document. Two methods:
 *
 *  A. native-decision-item (high confidence)
 *     Confluence decision items (the "Decision" element, ADF decisionItem)
 *     whose state is DECIDED.
 *
 *  B. phrase-match (medium confidence)
 *     Sentences containing phrases such as "Decision:", "we decided",
 *     "we agreed", "agreed to", "decided to", "we will not".
 *     One decision per sentence (and every list item is its own block).
 *
 * Not decisions: questions ("Should we decide …?"), negations ("we haven't
 * decided"), quoted text ("He said 'we decided …'"), code and block quotes.
 *
 * Pure functions — tested in test/capture.test.js.
 */

import { adfToBlocks } from './adfText.js';

// Phrases that signal a decision. Case-insensitive.
export const DECISION_PHRASE_RE =
  /\b(?:decision\s*:|decided\s*:|we(?:'ve|\s+have)?\s+decided\b|we(?:'ve|\s+have)?\s+agreed\b|agreed\s+to\b|decided\s+to\b|we\s+will\s+not\b|we\s+won['’]t\b)/i;

// "not decided", "haven't agreed", "never decided" … are NOT decisions.
const NEGATION_RE = /\b(?:not|never)\s+(?:yet\s+)?(?:decided|agreed)\b|n['’]t\s+(?:yet\s+)?(?:decided|agreed)\b/i;

// Sentences that start like a question, even without a "?".
const QUESTION_START_RE =
  /^(?:should|shall|do|does|did|can|could|would|will|are|is|was|were|have|has|had|why|what|how|when|who|which)\b/i;

// Text in double quotes: "…" or “…”.
const QUOTED_RE = /["“][^"”]*["”]/g;

/** Splits a block of text into sentences (keeping their end punctuation). */
export function splitSentences(text) {
  return text
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+(?=[A-Z0-9"“'‘(])/))
    .map((s) => s.trim())
    .filter(Boolean);
}

/** True if this sentence is a question. */
export function isQuestion(sentence) {
  const s = sentence.trim();
  return s.endsWith('?') || QUESTION_START_RE.test(s);
}

/**
 * True if a sentence states a decision (method B rules).
 * @param {string} sentence
 */
export function isDecisionSentence(sentence) {
  const s = sentence.trim();
  if (!s || isQuestion(s)) return false;
  if (/^["“'‘]/.test(s)) return false; // the whole sentence is a quote
  const unquoted = s.replace(QUOTED_RE, ' '); // ignore phrases inside quotes
  if (!DECISION_PHRASE_RE.test(unquoted)) return false;
  if (NEGATION_RE.test(unquoted)) return false;
  return true;
}

/**
 * @param {object} adf
 * @returns {{method: 'native-decision-item'|'phrase-match', text: string, localId?: string}[]}
 */
export function detectDecisions(adf) {
  const found = [];
  const seen = new Set(); // the same text twice in one document counts once

  const add = (item) => {
    const key = item.text.toLowerCase().replace(/\s+/g, ' ');
    if (seen.has(key)) return;
    seen.add(key);
    found.push(item);
  };

  for (const block of adfToBlocks(adf)) {
    if (block.kind === 'decision') {
      // Method A: only items marked as decided.
      if (block.state === 'DECIDED') add({ method: 'native-decision-item', text: block.text, localId: block.localId });
      continue;
    }
    // Method B: phrase matching, one decision per sentence.
    for (const sentence of splitSentences(block.text)) {
      if (isDecisionSentence(sentence)) add({ method: 'phrase-match', text: sentence });
    }
  }
  return found;
}

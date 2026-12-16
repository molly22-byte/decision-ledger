/**
 * Keyword helpers shared by tag generation (when logging) and search ranking.
 *
 * Everything in this file is a "pure" function: no Forge APIs, no storage, no
 * network. Same input always gives the same output, which makes it easy to
 * unit-test with `npm test`.
 */

// Common English words that carry no meaning on their own. We drop them so tags
// and search terms only contain words that actually describe the decision.
export const STOP_WORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'also', 'am', 'an',
  'and', 'any', 'anything', 'are', 'as', 'at', 'be', 'because', 'been', 'before',
  'being', 'below', 'between', 'both', 'but', 'by', 'can', 'cannot', 'could',
  'decide', 'decided', 'decision', 'decisions', 'did', 'do', 'does', 'doing',
  'done', 'down', 'during', 'each', 'either', 'else', 'ever', 'every', 'few',
  'for', 'from', 'further', 'get', 'got', 'had', 'has', 'have', 'having', 'he',
  'her', 'here', 'hers', 'him', 'his', 'how', 'i', 'if', 'in', 'into', 'is',
  'it', 'its', 'itself', 'just', 'let', 'like', 'log', 'made', 'make', 'may',
  'me', 'might', 'more', 'most', 'must', 'my', 'need', 'needs', 'no', 'nor',
  'not', 'now', 'of', 'off', 'on', 'once', 'only', 'or', 'other', 'our', 'ours',
  'out', 'over', 'own', 'same', 'shall', 'she', 'should', 'so', 'some', 'such',
  'than', 'that', 'the', 'their', 'theirs', 'them', 'then', 'there', 'these',
  'they', 'this', 'those', 'through', 'to', 'too', 'under', 'until', 'up',
  'us', 'use', 'used', 'using', 'very', 'via', 'was', 'we', 'were', 'what',
  'when', 'where', 'whether', 'which', 'while', 'who', 'whom', 'why', 'will',
  'with', 'would', 'yet', 'you', 'your', 'yours',
]);

/**
 * Very light "stemming": strips common plural endings so that "databases"
 * matches "database" and "policies" matches "policy". We only use the stemmed
 * form for *comparing* words; stored tags keep their readable form.
 */
export function stem(word) {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

/**
 * Splits free text into meaningful lowercase keywords.
 *
 *   extractKeywords("Use Postgres, not MongoDB!") -> ["postgres", "mongodb"]
 *
 * Rules:
 *  - lowercase everything
 *  - split on anything that is not a letter or digit
 *  - drop stop words, pure numbers and 1-character tokens
 *  - keep the first occurrence of each word (no duplicates), in order
 *
 * @param {string} text
 * @returns {string[]}
 */
export function extractKeywords(text) {
  if (typeof text !== 'string' || text.trim() === '') return [];

  const seen = new Set();
  const keywords = [];
  for (const token of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (token.length < 2) continue; // "a", "x", ""
    if (/^\d+$/.test(token)) continue; // "3", "2026"
    if (STOP_WORDS.has(token)) continue;
    if (seen.has(token)) continue;
    seen.add(token);
    keywords.push(token);
  }
  return keywords;
}

// Maximum number of auto-generated tags, so tags stay short and useful.
export const MAX_AUTO_TAGS = 8;

/**
 * Builds tags from a decision's title and rationale when the user gave none.
 * Title words come first because the title is usually the most specific.
 *
 * @param {string} title
 * @param {string} rationale
 * @returns {string[]}
 */
export function generateTags(title, rationale) {
  const merged = [...extractKeywords(title), ...extractKeywords(rationale)];
  // Remove duplicates that appear in both the title and the rationale.
  return [...new Set(merged)].slice(0, MAX_AUTO_TAGS);
}

/**
 * Cleans tags given by the user (or by Rovo): "Database, SQL ,  reporting"
 * becomes ["database", "sql", "reporting"]. Accepts a comma-separated string
 * (what Rovo action inputs support) or an array (handy for Phase 2 code).
 *
 * @param {string | string[] | undefined} raw
 * @returns {string[]}
 */
export function normalizeTags(raw) {
  const parts = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : [];
  const cleaned = parts
    .map((t) => String(t).trim().toLowerCase().replace(/\s+/g, '-'))
    .filter((t) => t.length > 0 && t.length <= 40);
  return [...new Set(cleaned)].slice(0, 15);
}

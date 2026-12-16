/**
 * Turns a detected decision sentence into the fields of a Decision.
 *
 *   "We decided to release every Tuesday since Friday releases caused incidents."
 *     title:     "Release every Tuesday"
 *     rationale: "Friday releases caused incidents"
 *
 * Pure functions — tested in test/capture.test.js.
 */

export const TITLE_MAX = 120;
export const EXCERPT_MAX = 300;
export const NO_RATIONALE = 'No rationale stated in the source.';

// Words that introduce the reason for a decision.
const RATIONALE_RE = /(?:,\s*)?\b(?:because|since|due to|so that)\b\s*/i;

// Lead-ins we drop from the title: "Decision:", "We decided to", "Agreed that" …
const LEAD_IN_RE =
  /^(?:decision|decided)\s*:\s*|^(?:we(?:'ve|\s+have)?\s+)?(?:decided|agreed)\s+(?:to|that|on)\s+|^we(?:'ve|\s+have)?\s+(?:decided|agreed)\s*[:,-]?\s*/i;

// Trailing references such as ", see DL-12" or "(see DL-12)".
const TRAILING_SEE_RE = /[,;]?\s*\(?see\s+[A-Z][A-Z0-9_]+-\d+\)?\s*$/i;

// Jira issue keys like ABC-123 (prefixes that are usually not projects excluded).
const ISSUE_KEY_RE = /\b[A-Z][A-Z0-9_]{1,9}-\d+\b/g;
const NOT_ISSUE_PREFIXES = new Set(['UTF', 'ISO', 'SHA', 'RFC', 'HTTP', 'TLS', 'SSL', 'COVID']);

/** Removes trailing punctuation and extra spaces. */
function tidy(text) {
  return text.replace(/\s+/g, ' ').replace(/[\s.;:,!-]+$/, '').trim();
}

/** Shortens text at a word boundary and adds "…". */
export function shorten(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

/**
 * Splits "X because Y" into the decision part and the rationale.
 * @returns {{decision: string, rationale: string|null}}
 */
export function splitRationale(sentence) {
  const match = RATIONALE_RE.exec(sentence);
  if (!match || match.index === 0) return { decision: tidy(sentence), rationale: null };
  const decision = tidy(sentence.slice(0, match.index));
  const rationale = tidy(sentence.slice(match.index + match[0].length));
  return { decision, rationale: rationale || null };
}

/** Builds a clean, short title from the decision part of a sentence. */
export function cleanTitle(decisionPart) {
  let title = decisionPart.replace(LEAD_IN_RE, '').replace(TRAILING_SEE_RE, '');
  title = tidy(title);
  if (!title) title = tidy(decisionPart);
  title = title.charAt(0).toUpperCase() + title.slice(1);
  return shorten(title, TITLE_MAX);
}

/** Finds Jira issue keys (e.g. DL-12) mentioned in text. */
export function findIssueKeys(text) {
  const keys = (text.match(ISSUE_KEY_RE) || []).filter((k) => !NOT_ISSUE_PREFIXES.has(k.split('-')[0]));
  return [...new Set(keys)];
}

/**
 * Builds the input for createDecision() from a detected item.
 *
 * @param {{method: string, text: string}} item     from detectDecisions()
 * @param {object} meta  facts about where it was found:
 *   { sourceType: 'confluence-page'|'jira-comment', sourceId, url,
 *     scope: {spaceKey?, projectKey?}, author: {displayName, accountId},
 *     date: ISO string, issueKey? (Jira: the commented issue) }
 */
export function buildCapturedInput(item, meta) {
  const { decision, rationale } = splitRationale(item.text);
  const native = item.method === 'native-decision-item';

  const affects = findIssueKeys(item.text);
  if (meta.issueKey && !affects.includes(meta.issueKey)) affects.push(meta.issueKey);

  return {
    title: cleanTitle(decision),
    rationale: rationale || NO_RATIONALE,
    status: native ? 'active' : 'proposed',
    confidence: native ? 1.0 : 0.6,
    captureMethod: item.method,
    decidedBy: meta.author?.displayName || 'Unknown user',
    decidedByAccountId: meta.author?.accountId || null,
    decidedAt: meta.date || undefined,
    source: {
      type: meta.sourceType,
      id: meta.sourceId,
      url: meta.url || null,
      excerpt: shorten(item.text.replace(/\s+/g, ' ').trim(), EXCERPT_MAX),
    },
    scope: meta.scope || {},
    affects,
  };
}

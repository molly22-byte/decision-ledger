/**
 * Conflict verdicts: does a piece of new work (an issue, a proposal in chat)
 * go against a past decision?
 *
 * Pure functions, no Forge APIs — tested in test/conflict.test.js.
 *
 * Verdicts:
 *   "possible conflict" – only with CLEAR evidence, one of:
 *     1. Rejected option: the decision rules something out ("No Slack for
 *        client chats", "not OneSignal", "instead of LaunchDarkly",
 *        "we will not store full card numbers…") and the text proposes it.
 *     2. Replaced value: the decision replaced a day/date/duration/amount
 *        ("…replacing 15 October") and the text uses that old value again.
 *     3. Different value, same topic: the decision fixes a day/date/duration/
 *        amount ("every Thursday") and the text picks another one of the same
 *        kind ("Tuesday") while clearly talking about the same topic.
 *     4. Replaced decision: the text matches what an OLD decision said, and
 *        that decision was replaced by this one.
 *   "related" – everything else that search found. We never guess a conflict.
 *
 * These are simple rules, not language understanding: they catch the common,
 * explicit cases. The Rovo agent judges the returned decisions in context.
 */

import { extractKeywords, stem } from './keywords.js';

export const VERDICT_CONFLICT = 'possible conflict';
export const VERDICT_RELATED = 'related';

// A "related" decision must share at least this many topic words with the
// text; one shared word ("launch", "card") is too weak to show in a warning
// panel. (Possible conflicts are always kept: "no Facebook" hangs on one word.)
export const RELATED_MIN_TERMS = 2;

// Everyday words that say nothing about the topic. Only used by the conflict
// check; normal search is unchanged. ("ll" is what's left of "I'll", "we'll".)
const GENERIC_WORDS = ['ll', 'one', 'add', 'adding', 'get', 'run', 'keep', 'next', 'usual', 'last', 'move', 'make', 'use', 'new', 'take', 'go', 'let', 'include'];

// --- Text helpers --------------------------------------------------------------

/** Stemmed keywords of a text, as a Set. */
export function keywordSet(text) {
  return new Set(extractKeywords(text).map(stem));
}

const GENERIC_STEMS = new Set(GENERIC_WORDS.map(stem));
/** Is this (stemmed) word too generic to show a shared topic? */
export const isGenericTerm = (term) => GENERIC_STEMS.has(term);

// Two words count as the same if their stems are equal, or both are long and
// share their first 6 letters ("comparing" ~ "comparative").
const FUZZY_PREFIX = 6;
function sameWord(a, b) {
  if (a === b || a === `${b}s` || b === `${a}s`) return true; // "ads" vs "ad" (short plurals aren't stemmed)
  return a.length >= FUZZY_PREFIX && b.length >= FUZZY_PREFIX && a.slice(0, FUZZY_PREFIX) === b.slice(0, FUZZY_PREFIX);
}
function hasWord(set, word) {
  if (set.has(word)) return true;
  for (const w of set) if (sameWord(w, word)) return true;
  return false;
}

// --- 1. What does a text rule out? ---------------------------------------------

// Negated verbs: the word after them is a verb we skip ("will not STORE x").
const NEGATED_VERB_RE =
  /\b(?:do not|don't|does not|doesn't|will not|won't|must not|mustn't|should not|shouldn't|cannot|can't|never|not allowed to)\s+/gi;
// Words that directly precede the thing being ruled out ("no Slack", "instead of X").
const NEGATED_NOUN_RE =
  /\b(?:no|not|without|instead of|rather than|replacing|replaces|in place of|remove|drop|stop using|stop|ban|avoid|disable|retire|deprecate|get rid of|move off|move away from|migrate off|migrate away from)\s+/gi;
// "X is out" / "X are out".
const IS_OUT_RE = /([\p{L}\p{N}][\p{L}\p{N}-]*)\s+(?:is|are)\s+out\b/giu;

// The ruled-out phrase ends at the first of these words (or punctuation).
const PHRASE_END = new Set([
  'for', 'on', 'in', 'to', 'at', 'with', 'from', 'that', 'which', 'who', 'because', 'since', 'so', 'until',
  'by', 'of', 'as', 'when', 'if', 'after', 'before', 'unless', 'while', 'only', 'but', 'is', 'are', 'it',
  'starting', 'due', 'then', 'anymore',
]);
const LEADING_FILLER = new Set(['the', 'a', 'an', 'any', 'more', 'longer', 'our', 'their', 'single', 'use', 'using']);

/** The words after `index` up to the end of the clause, as an array. */
function clauseWords(text, index) {
  const rest = text.slice(index).split(/[.;:!?,()\n–—]/)[0];
  return rest.split(/\s+/).filter(Boolean);
}

/** Trims a word list to the core phrase ("the on-prem cluster for x" -> "on-prem cluster"). */
function corePhrase(words) {
  const out = [];
  for (const raw of words) {
    const w = raw.toLowerCase();
    if (out.length === 0 && LEADING_FILLER.has(w)) continue;
    if (PHRASE_END.has(w)) break;
    out.push(raw);
    if (out.length >= 5) break;
  }
  return out.join(' ');
}

/**
 * Everything a text rules out.
 *   parseRejections("No Slack for client chats") -> [{ phrase: "Slack", keywords: ["slack"] }]
 * @returns {{phrase: string, keywords: string[], clause: string}[]}
 */
export function parseRejections(text) {
  const s = String(text || '');
  const found = [];
  const add = (phrase, clause) => {
    const keywords = [...keywordSet(phrase)];
    if (phrase && !found.some((f) => f.phrase.toLowerCase() === phrase.toLowerCase())) found.push({ phrase, keywords, clause });
  };

  for (const m of s.matchAll(NEGATED_VERB_RE)) {
    const words = clauseWords(s, m.index + m[0].length);
    add(corePhrase(words.slice(1)), words.join(' ')); // skip the verb itself
  }
  for (const m of s.matchAll(NEGATED_NOUN_RE)) {
    // "do not" is handled above; skip the "not" inside "do not / will not …".
    const before = s.slice(Math.max(0, m.index - 8), m.index).toLowerCase();
    if (/(do|does|will|must|should|can|ca)\s*$/.test(before) || /n't\s*$/.test(before)) continue;
    const words = clauseWords(s, m.index + m[0].length);
    add(corePhrase(words), words.join(' '));
  }
  for (const m of s.matchAll(IS_OUT_RE)) add(m[1], m[1]);
  return found;
}

// --- 2/3. Values: days, dates, durations, amounts ---------------------------------

const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_RE = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
// Calendar and unit words (stemmed), which only rules 2/3 reason about.
const CALENDAR_WORDS = new Set([
  ...WEEKDAYS,
  ...MONTHS,
  'january', 'february', 'march', 'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
  'hour', 'minute', 'min', 'day', 'week', 'month',
]);

const VALUE_PATTERNS = [
  { type: 'weekday', re: new RegExp(`\\b(${WEEKDAYS.join('|')})s?\\b`, 'gi'), value: (m) => m[1].toLowerCase() },
  { type: 'date', re: new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH_RE}\\b`, 'gi'), value: (m) => `${Number(m[1])} ${m[2].toLowerCase()}` },
  { type: 'date', re: new RegExp(`\\b${MONTH_RE}\\s+(\\d{1,2})\\b`, 'gi'), value: (m) => `${Number(m[2])} ${m[1].toLowerCase()}` },
  {
    type: 'duration',
    re: /\b(\d+)\s*-?\s*(hour|hr|minute|min|day|week|month)s?\b/gi,
    value: (m) => `${Number(m[1])} ${m[2].toLowerCase().replace(/^hr$/, 'hour').replace(/^min$/, 'minute')}`,
  },
  { type: 'money', re: /([€$£])\s?(\d[\d,]*(?:\.\d+)?)/g, value: (m) => `${m[1]}${m[2].replace(/,/g, '')}` },
  { type: 'percent', re: /\b(\d+(?:\.\d+)?)\s?%/g, value: (m) => `${m[1]}%` },
];

/** Subtype used to compare like with like: "duration:hour", "date", "weekday"… */
const kindOf = (v) => (v.type === 'duration' ? `duration:${v.value.split(' ')[1]}` : v.type);

/**
 * Values mentioned in a text, each marked as ruled out or not.
 *   extractValues("weekly, every Thursday, replacing the Tuesday train")
 *     -> [{type:'weekday', value:'thursday', rejected:false}, {type:'weekday', value:'tuesday', rejected:true}]
 */
export function extractValues(text) {
  const s = String(text || '');
  const rejectedClauses = parseRejections(s).map((r) => r.clause.toLowerCase());
  const out = [];
  for (const p of VALUE_PATTERNS) {
    for (const m of s.matchAll(p.re)) {
      const raw = m[0];
      const value = p.value(m);
      const rejected = rejectedClauses.some((c) => c.includes(raw.toLowerCase()));
      if (!out.some((o) => o.type === p.type && o.value === value && o.rejected === rejected)) out.push({ type: p.type, value, raw, rejected });
    }
  }
  return out;
}

// --- The verdict -------------------------------------------------------------------

/** The decision text we reason about: title plus the original sentence. */
const decisionText = (d) => [d.title, d.source?.excerpt].filter(Boolean).join('. ');

/** Words in a value ("Tuesday", "15 October") that should not count as topic overlap. */
function valueWords(values) {
  return new Set(values.flatMap((v) => extractKeywords(v.raw).map(stem)).concat(MONTHS, WEEKDAYS));
}

/**
 * Judges one decision against a text.
 *
 * @param {string} text  the new work (issue summary + description, or a proposal)
 * @param {{decision: object, replaced?: object|null}} candidate
 *        decision: an ACTIVE decision; replaced: the older decision it replaced,
 *        if search found the old one (rule 4)
 * @returns {{verdict: string, reason: string, evidence: string[]}}
 */
export function judgeConflict(text, { decision, replaced = null }) {
  const textRejections = parseRejections(text);
  const negated = new Set(textRejections.flatMap((r) => r.keywords));
  const positive = new Set([...keywordSet(text)].filter((w) => !negated.has(w)));
  const dText = decisionText(decision);
  const conflict = (reason, evidence) => ({ verdict: VERDICT_CONFLICT, reason, evidence });

  // Rule 1: the text proposes something the decision rules out.
  // (Days, months and units are left to rules 2/3, so "replacing 15 October"
  // doesn't turn every mention of October into a conflict.)
  for (const r of parseRejections(dText)) {
    const words = r.keywords.filter((k) => !CALENDAR_WORDS.has(k));
    if (words.length === 0) continue;
    const hits = words.filter((k) => hasWord(positive, k));
    if (hits.length >= Math.min(2, words.length)) {
      return conflict(`The decision rules out "${r.phrase}", and this proposes it.`, hits);
    }
  }

  // Rules 2 and 3: days, dates, durations, amounts.
  const dValues = extractValues(dText);
  const tValues = extractValues(text).filter((v) => !v.rejected);
  for (const tv of tValues) {
    const sameKind = dValues.filter((dv) => kindOf(dv) === kindOf(tv));
    const old = sameKind.find((dv) => dv.rejected && dv.value === tv.value);
    if (old) return conflict(`The decision replaced "${old.raw}", and this uses "${tv.raw}" again.`, [tv.raw]);

    const chosen = sameKind.filter((dv) => !dv.rejected);
    if (chosen.length > 0 && !chosen.some((dv) => dv.value === tv.value)) {
      const skip = valueWords([...dValues, ...tValues]);
      const shared = [...keywordSet(dText)].filter((w) => !skip.has(w) && positive.has(w));
      if (shared.length >= 2) {
        return conflict(`The decision says "${chosen.map((c) => c.raw).join(', ')}", and this says "${tv.raw}".`, [tv.raw, ...shared]);
      }
    }
  }

  // Rule 4: the text matches an old decision that this one replaced.
  // One shared word is too weak: the replaced "Send SMS reminders 48 hours
  // before…" must not flag every text that mentions "SMS". So the text must
  // share at least 2 topic words with the old decision, and at least one of
  // them must be something ONLY the old decision said (otherwise the text
  // matches the current decision just as well):
  //   "book the release for Tuesday" vs "Release train every second Tuesday"
  //     -> release + tuesday (old only) = conflict
  //   "The sign-in code SMS…" vs "Send SMS reminders…" -> only sms = related
  // Exception: if the old decision had just one word of its own, that word is
  // the replaced choice itself ("Use LaunchDarkly for feature flags" ->
  // "launchdarkly"), and using it is enough.
  // Generic words ("use", "move") never count.
  if (replaced) {
    const now = keywordSet(dText);
    const oldWords = [...keywordSet(replaced.title)].filter((w) => !isGenericTerm(w));
    const oldOnly = oldWords.filter((w) => !now.has(w)); // what only the old decision said
    const hits = oldWords.filter((w) => positive.has(w));
    const oldOnlyHits = hits.filter((w) => oldOnly.includes(w));
    const enough = hits.length >= 2 || (oldOnly.length === 1 && oldOnlyHits.length === 1);
    if (oldOnlyHits.length > 0 && enough) {
      return conflict(`This matches "${replaced.title}", which was replaced by "${decision.title}".`, hits);
    }
  }

  // Otherwise: related. Say which words connect them.
  const shared = [...keywordSet(`${dText} ${decision.rationale || ''} ${(decision.tags || []).join(' ')}`)].filter((w) => positive.has(w));
  const reason = shared.length ? `Same topic (${shared.slice(0, 4).join(', ')}); no clear conflict found.` : 'Found by search; no clear conflict found.';
  return { verdict: VERDICT_RELATED, reason, evidence: shared.slice(0, 4) };
}

/** Possible conflicts first, then related; search order kept within each group. */
export function sortByVerdict(judged) {
  return [...judged].sort((a, b) => (a.verdict === b.verdict ? 0 : a.verdict === VERDICT_CONFLICT ? -1 : 1));
}

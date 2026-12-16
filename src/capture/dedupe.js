/**
 * No duplicates: decides, for each detected decision, whether to create,
 * update or skip it — by comparing with what we captured from the same
 * page/comment last time.
 *
 * Every captured decision has a stable SLOT within its source:
 *   - Confluence decision item: "n:<localId>"  (the item's own id survives edits)
 *   - Phrase match:             "p:<hash of normalised text>"
 *
 * The capture index (one per page/comment, kept in storage) maps
 *   slot -> { decisionId, hash, text }
 *
 * Rules when content is processed again (e.g. the page was edited):
 *   - same slot, same text      -> unchanged, skipped
 *   - same slot, changed text   -> update (decision items edited in place)
 *   - new phrase slot that is very similar to a phrase that disappeared
 *                               -> update that decision (the sentence was edited)
 *   - otherwise                 -> create
 *   - decisions that disappeared from the page are left as they are.
 *
 * Pure functions — tested in test/capture.test.js.
 */

import { createHash } from 'node:crypto';

// How similar an edited sentence must be to count as "the same decision".
export const EDIT_SIMILARITY = 0.5;

/** Lowercase, punctuation removed, single spaces. */
export function normalizeText(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Short stable hash of normalised text. */
export function textHash(text) {
  return createHash('sha1').update(normalizeText(text)).digest('hex').slice(0, 16);
}

/** The slot of a detected item (see top of file). */
export function slotOf(item) {
  return item.localId ? `n:${item.localId}` : `p:${textHash(item.text)}`;
}

/** Key of the capture index in storage for one source. */
export function sourceKey(sourceType, sourceId) {
  return `${sourceType}:${sourceId}`;
}

/**
 * Stable decision id for a captured decision: re-processing the same content
 * can never create a second record, even if two runs overlap.
 * Uses only characters allowed in storage keys.
 */
export function capturedDecisionId(sourceType, sourceId, slot) {
  const prefix = sourceType === 'jira-comment' ? 'jc' : 'cp';
  return `cap-${prefix}-${sourceId}-${slot}`.replace(/[^A-Za-z0-9-]/g, '-').slice(0, 200);
}

/**
 * Word overlap (Jaccard similarity) of two texts, 0..1. We compare ALL words,
 * not just keywords, so that a one-word edit of a short sentence
 * ("release every Tuesday" -> "… Wednesday") still counts as the same decision.
 */
export function similarity(a, b) {
  const words = (t) => new Set(normalizeText(t).split(' ').filter(Boolean));
  const x = words(a);
  const y = words(b);
  if (x.size === 0 || y.size === 0) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared += 1;
  return shared / (x.size + y.size - shared);
}

/**
 * @param {object} previousIndex  slot -> { decisionId, hash, text } (or {} the first time)
 * @param {object[]} items        from detectDecisions()
 * @param {object} ids            { sourceType, sourceId } for new decision ids
 * @returns {{ creates: {slot, decisionId, item}[],
 *             updates: {slot, decisionId, item}[],
 *             unchanged: {slot, decisionId}[],
 *             nextIndex: object }}
 */
export function planCapture(previousIndex, items, { sourceType, sourceId }) {
  const prev = previousIndex || {};
  const nextIndex = { ...prev };
  const creates = [];
  const updates = [];
  const unchanged = [];

  const currentSlots = new Set(items.map(slotOf));
  // Phrase slots that were captured before but are no longer in the text:
  // candidates for "this sentence was edited".
  const disappeared = Object.keys(prev).filter((s) => s.startsWith('p:') && !currentSlots.has(s));
  const paired = new Set();

  for (const item of items) {
    const slot = slotOf(item);
    const hash = textHash(item.text);
    const entry = { hash, text: item.text.slice(0, 300) };

    if (prev[slot]) {
      if (prev[slot].hash === hash) {
        unchanged.push({ slot, decisionId: prev[slot].decisionId });
      } else {
        updates.push({ slot, decisionId: prev[slot].decisionId, item });
        nextIndex[slot] = { ...prev[slot], ...entry };
      }
      continue;
    }

    if (item.method === 'phrase-match') {
      // Was this an edit of a sentence that disappeared?
      let best = null;
      for (const old of disappeared) {
        if (paired.has(old)) continue;
        const score = similarity(item.text, prev[old].text || '');
        if (score >= EDIT_SIMILARITY && (!best || score > best.score)) best = { old, score };
      }
      if (best) {
        paired.add(best.old);
        const decisionId = prev[best.old].decisionId;
        updates.push({ slot, decisionId, item });
        delete nextIndex[best.old];
        nextIndex[slot] = { decisionId, ...entry };
        continue;
      }
    }

    const decisionId = capturedDecisionId(sourceType, sourceId, slot);
    creates.push({ slot, decisionId, item });
    nextIndex[slot] = { decisionId, ...entry };
  }

  return { creates, updates, unchanged, nextIndex };
}

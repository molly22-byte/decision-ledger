/**
 * How a decision SAVED by the app is matched to a LABEL (a labelled decision
 * or a trap). The rules are deliberately simple and independent of the app's
 * own text processing, so changing the app cannot silently change the scorer.
 *
 * Rule (see also eval/README.md):
 *   1. Same source: the saved record's source id (page id / comment id) must
 *      be the labelled item's source. Nothing is ever matched across sources.
 *   2. Evidence overlap: the share of the label's evidence words that appear
 *      in the record's source excerpt + title ("containment", 0..1). The best
 *      of the label's evidence snippets counts.
 *   3. Score >= 0.7  -> confident match
 *      0.4 – 0.7     -> match, but listed as UNCERTAIN for a human to check
 *      < 0.4         -> no match
 *   4. One-to-one: highest scores are paired first; a record matches at most
 *      one label and a label at most one record.
 */

export const MATCH_CONFIDENT = 0.7;
export const MATCH_MIN = 0.4;

// Small, fixed stop-word list (our own; not the app's).
const STOP = new Set(
  ('a an and are as at be but by for from has have i in is it its of on or our so that the their them then there this to ' +
    'was we were will with you your not no yet if into about after before than they he she his her who what which')
    .split(' '),
);

/** Very light stemming: "decisions" -> "decision", "policies" -> "policy". */
export function stemWord(w) {
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

/** Meaningful lowercase word stems of a text. */
export function words(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // é -> e, so "Tomás" == "Tomas"
    .split(/[^\p{L}\p{N}€]+/u)
    .filter((w) => w.length >= 2 && !STOP.has(w))
    .map(stemWord);
}

/** Share of `needle` words that also appear in `haystack` (0..1). */
export function containment(needle, haystack) {
  const n = new Set(words(needle));
  if (n.size === 0) return 0;
  const h = new Set(words(haystack));
  let hit = 0;
  for (const w of n) if (h.has(w)) hit += 1;
  return hit / n.size;
}

/** Names compared without case and accents. */
export const sameName = (a, b) => words(a).join(' ') === words(b).join(' ');

/**
 * @param {object[]} records  saved decisions (app shape: id, title, source{id, excerpt})
 * @param {object[]} items    labels: { id, kind: 'decision'|'trap', sourceId, evidence: string[] }
 * @returns {{ byRecord: Map<recordId, {itemId, kind, score}>,
 *             byItem: Map<itemId, {recordId, score}>,
 *             uncertain: object[],   accepted matches with MATCH_MIN <= score < MATCH_CONFIDENT
 *             nearMisses: object[] } unmatched records whose best score was 0.2 – MATCH_MIN
 */
export function matchRecords(records, items) {
  const pairs = [];
  const best = new Map(); // recordId -> best {itemId, score}
  for (const r of records) {
    const hay = `${r.source?.excerpt || ''} ${r.title || ''}`;
    for (const it of items) {
      if (String(it.sourceId) !== String(r.source?.id)) continue;
      const score = Math.max(...it.evidence.map((ev) => containment(ev, hay)));
      if (!best.has(r.id) || score > best.get(r.id).score) best.set(r.id, { itemId: it.id, score });
      if (score >= MATCH_MIN) pairs.push({ recordId: r.id, itemId: it.id, kind: it.kind, score });
    }
  }
  pairs.sort((a, b) => b.score - a.score || a.recordId.localeCompare(b.recordId) || a.itemId.localeCompare(b.itemId));

  const byRecord = new Map();
  const byItem = new Map();
  const uncertain = [];
  for (const p of pairs) {
    if (byRecord.has(p.recordId) || byItem.has(p.itemId)) continue;
    byRecord.set(p.recordId, { itemId: p.itemId, kind: p.kind, score: p.score });
    byItem.set(p.itemId, { recordId: p.recordId, score: p.score });
    if (p.score < MATCH_CONFIDENT) uncertain.push(p);
  }

  // Unmatched records that clearly describe a decision that is ALREADY matched
  // to another record are duplicates (e.g. an edit created a second record).
  const duplicates = new Map(); // recordId -> { itemId, score }
  for (const p of pairs) {
    if (byRecord.has(p.recordId) || duplicates.has(p.recordId)) continue;
    if (p.kind === 'decision' && byItem.has(p.itemId)) duplicates.set(p.recordId, { itemId: p.itemId, score: p.score });
  }

  const nearMisses = records
    .filter((r) => !byRecord.has(r.id) && !duplicates.has(r.id) && best.has(r.id) && best.get(r.id).score >= 0.2)
    .map((r) => ({ recordId: r.id, closestItem: best.get(r.id).itemId, score: best.get(r.id).score }));

  return { byRecord, byItem, duplicates, uncertain, nearMisses };
}

/**
 * "May the current user see this decision?" (Phase 3, permissions)
 *
 * Rule: a decision is shown only if the current user can view its SOURCE:
 *   - captured from a Confluence page -> the user can view that page
 *   - captured from a Jira comment    -> the user can view that comment
 *                                        (which also needs the issue)
 *   - logged in chat with a link to a Confluence page or Jira issue
 *                                      -> the user can view that page / issue
 *   - logged in chat without such a link -> shown (there is nothing to check;
 *                                        reported as a known gap)
 *
 * How: we ask the product AS THE USER (api.asUser()) for the source. If the
 * product answers 200 the user can see it; 403/404 means they can't. This uses
 * the product's own permission checks (space/page restrictions, issue
 * security, comment visibility), so we don't re-implement them.
 * Scopes: read:page:confluence and read:jira-work (already in the manifest).
 *
 * Results: 'yes' | 'no' | 'unknown'. Callers hide 'no' AND 'unknown'
 * (fail closed). A "please grant access" error from Forge is re-thrown so the
 * platform can show its consent screen instead of hiding everything silently.
 */

import api, { route } from '@forge/api';

/**
 * What to check for a decision. Pure — tested in test/permissions.test.js.
 * @returns {{kind: 'confluence-page', pageId: string}
 *         | {kind: 'jira-comment', issueKey: string, commentId: string}
 *         | {kind: 'jira-issue', issueKey: string}
 *         | {kind: 'none'}}
 */
export function sourceRef(decision) {
  const source = decision?.source || {};
  const url = source.url || '';
  const issueFromUrl = /\/browse\/([A-Z][A-Z0-9_]*-\d+)/.exec(url)?.[1];

  if (source.type === 'confluence-page' && source.id) return { kind: 'confluence-page', pageId: String(source.id) };
  if (source.type === 'jira-comment' && source.id) {
    // The capture code stores the issue in the link and as the last affected issue.
    const issueKey = issueFromUrl || (decision.affects || []).slice(-1)[0];
    if (issueKey) return { kind: 'jira-comment', issueKey, commentId: String(source.id) };
  }
  // Logged in chat: check a link to this site's pages or issues, if given.
  const pageFromUrl = /\/wiki\/.*\/pages\/(\d+)/.exec(url)?.[1];
  if (pageFromUrl) return { kind: 'confluence-page', pageId: pageFromUrl };
  if (issueFromUrl) return { kind: 'jira-issue', issueKey: issueFromUrl };
  return { kind: 'none' };
}

/** Cache key, so the same page/issue is only checked once per request. */
const refKey = (ref) => [ref.kind, ref.pageId, ref.issueKey, ref.commentId].filter(Boolean).join(':');

/** Maps an HTTP status from a "can I read this?" request to an answer. */
export function accessFromStatus(status) {
  if (status >= 200 && status < 300) return 'yes';
  if (status === 403 || status === 404) return 'no';
  return 'unknown'; // 401, 429, 5xx …: we couldn't tell
}

/**
 * Builds a canView(decision) function for ONE request (results are cached
 * for that request only, never stored).
 * @returns {(decision: object) => Promise<'yes'|'no'|'unknown'>}
 */
export function makeAccessChecker() {
  const cache = new Map();
  const asUser = api.asUser();

  async function check(ref) {
    try {
      let res;
      if (ref.kind === 'confluence-page') res = await asUser.requestConfluence(route`/wiki/api/v2/pages/${ref.pageId}`);
      else if (ref.kind === 'jira-comment')
        res = await asUser.requestJira(route`/rest/api/3/issue/${ref.issueKey}/comment/${ref.commentId}`);
      else res = await asUser.requestJira(route`/rest/api/3/issue/${ref.issueKey}?fields=summary`);
      const answer = accessFromStatus(res.status);
      if (answer === 'unknown') console.warn(`[permissions] ${refKey(ref)} returned HTTP ${res.status}`);
      return answer;
    } catch (err) {
      // Let Forge ask the user for consent rather than hiding results.
      if (err?.name === 'NEEDS_AUTHENTICATION_ERR') throw err;
      console.warn(`[permissions] ${refKey(ref)} check failed: ${err.message}`);
      return 'unknown';
    }
  }

  return async function canView(decision) {
    const ref = sourceRef(decision);
    if (ref.kind === 'none') return 'yes';
    const key = refKey(ref);
    if (!cache.has(key)) cache.set(key, check(ref));
    return cache.get(key);
  };
}

/**
 * Keeps only the decisions the user may see.
 * @returns {Promise<{visible: object[], hiddenNoAccess: number, unverified: number}>}
 */
export async function filterVisible(decisions, canView) {
  const answers = await Promise.all(decisions.map((d) => canView(d)));
  return {
    visible: decisions.filter((_, i) => answers[i] === 'yes'),
    hiddenNoAccess: answers.filter((a) => a === 'no').length,
    unverified: answers.filter((a) => a === 'unknown').length,
  };
}

/**
 * Fetches the content to scan, AS THE APP (background work has no user):
 *   - Confluence page: GET /wiki/api/v2/pages/{id}?body-format=atlas_doc_format
 *                      (scope read:page:confluence)
 *   - Jira comment:    GET /rest/api/3/issue/{key}/comment/{id}
 *                      (scope read:jira-work)
 *   - Author name:     GET /wiki/rest/api/user?accountId=… (read:confluence-user)
 *
 * Each fetcher returns the same "normalised content" shape used by
 * processContent(), or { skip: 'reason' }.
 *
 * The small URL helpers at the bottom are pure and unit-tested.
 */

import api, { route } from '@forge/api';

// Skip very large pages/comments: keeps each consumer run small and fast.
export const MAX_ADF_CHARS = 200_000;

/** An HTTP failure; retryable ones (429, 5xx) make the queue try again. */
export class FetchError extends Error {
  constructor(what, status) {
    super(`${what} failed with HTTP ${status}`);
    this.status = status;
    this.retryable = status === 429 || status >= 500;
  }
}

/** Display name and account type of a user (best-effort). */
async function lookupConfluenceUser(accountId) {
  if (!accountId) return { displayName: null, accountType: null };
  try {
    const res = await api.asApp().requestConfluence(route`/wiki/rest/api/user?accountId=${accountId}`);
    if (!res.ok) throw new FetchError('Confluence user lookup', res.status);
    const user = await res.json();
    return { displayName: user.displayName || user.publicName || null, accountType: user.accountType || null };
  } catch (err) {
    console.warn(`[capture] ${err.message}`);
    return { displayName: null, accountType: null };
  }
}

/**
 * @param {{id: string, spaceKey?: string}} job  from the queue
 */
export async function fetchConfluencePage(job) {
  const res = await api
    .asApp()
    .requestConfluence(route`/wiki/api/v2/pages/${job.id}?body-format=atlas_doc_format`);
  if (res.status === 404) return { skip: 'page not found (deleted or no access)' };
  if (!res.ok) throw new FetchError(`Fetching page ${job.id}`, res.status);
  const page = await res.json();

  if (page.status && page.status !== 'current') return { skip: `page status is ${page.status}` };
  const raw = page.body?.atlas_doc_format?.value;
  if (!raw) return { skip: 'page has no ADF body' };
  if (raw.length > MAX_ADF_CHARS) return { skip: `page too large (${raw.length} chars > ${MAX_ADF_CHARS})` };

  // The person who wrote this version is the most likely author of new text.
  const authorId = page.version?.authorId || page.authorId;
  const user = await lookupConfluenceUser(authorId);

  return {
    sourceType: 'confluence-page',
    sourceId: String(page.id),
    title: page.title,
    adf: JSON.parse(raw),
    url: confluencePageUrl(page._links),
    scope: { spaceKey: job.spaceKey || null },
    author: { accountId: authorId || null, accountType: user.accountType, displayName: user.displayName },
    date: page.version?.createdAt || page.createdAt || null,
  };
}

/**
 * @param {{id: string, issueKey: string, projectKey?: string}} job  from the queue
 */
export async function fetchJiraComment(job) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${job.issueKey}/comment/${job.id}`);
  if (res.status === 404) return { skip: 'comment not found (deleted or no access)' };
  if (!res.ok) throw new FetchError(`Fetching comment ${job.id}`, res.status);
  const comment = await res.json();

  const size = JSON.stringify(comment.body || {}).length;
  if (size > MAX_ADF_CHARS) return { skip: `comment too large (${size} chars > ${MAX_ADF_CHARS})` };

  return {
    sourceType: 'jira-comment',
    sourceId: String(comment.id),
    title: job.issueKey,
    adf: comment.body,
    url: jiraCommentUrl(comment.self, job.issueKey, comment.id),
    scope: { projectKey: job.projectKey || job.issueKey.split('-')[0] },
    author: {
      accountId: comment.author?.accountId || null,
      accountType: comment.author?.accountType || null,
      displayName: comment.author?.displayName || null,
    },
    date: comment.updated || comment.created || null,
    issueKey: job.issueKey,
  };
}

// --- Pure helpers ------------------------------------------------------------

/** Full link to a Confluence page from the API's _links ({ base, webui }). */
export function confluencePageUrl(links) {
  if (!links?.webui) return null;
  if (/^https?:\/\//.test(links.webui)) return links.webui;
  return links.base ? `${links.base}${links.webui}` : null;
}

/**
 * Link to a Jira comment. The API returns the comment's REST URL in `self`
 * (https://site.atlassian.net/rest/api/3/issue/10010/comment/10000), so we
 * take the site from there.
 */
export function jiraCommentUrl(selfUrl, issueKey, commentId) {
  const m = /^(https?:\/\/[^/]+)\//.exec(selfUrl || '');
  if (!m || !issueKey) return null;
  return `${m[1]}/browse/${issueKey}?focusedCommentId=${commentId}`;
}

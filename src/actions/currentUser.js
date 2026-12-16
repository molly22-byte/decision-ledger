/**
 * Looks up the display name of the user who is chatting with Rovo, so a
 * manually logged decision can say "decided by Priya Sharma" instead of an
 * opaque account id.
 *
 * We call the products' "current user" endpoints *as the user* (asUser), so we
 * only ever see what that user is allowed to see. Scopes used (manifest.yml):
 *   read:confluence-user  -> GET /wiki/rest/api/user/current
 *   read:jira-user        -> GET /rest/api/3/myself
 *
 * This is best-effort: if a lookup fails (for example, Jira isn't connected),
 * we try the other product, and finally return null. Logging a decision must
 * never fail just because we couldn't find a name.
 */

import api, { route } from '@forge/api';

async function fromConfluence() {
  const res = await api.asUser().requestConfluence(route`/wiki/rest/api/user/current`);
  if (!res.ok) throw new Error(`Confluence user lookup failed: ${res.status}`);
  return (await res.json()).displayName;
}

async function fromJira() {
  const res = await api.asUser().requestJira(route`/rest/api/3/myself`);
  if (!res.ok) throw new Error(`Jira user lookup failed: ${res.status}`);
  return (await res.json()).displayName;
}

/**
 * @param {'jira'|'confluence'|null} product  where the chat is happening
 * @returns {Promise<string|null>}
 */
export async function getCurrentUserDisplayName(product) {
  // Ask the product the user is in first; Confluence (our required product) otherwise.
  const lookups = product === 'jira' ? [fromJira, fromConfluence] : [fromConfluence, fromJira];
  for (const lookup of lookups) {
    try {
      const name = await lookup();
      if (name) return name;
    } catch (err) {
      console.warn(`[currentUser] ${err.message}`);
    }
  }
  return null;
}

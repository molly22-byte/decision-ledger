/**
 * Reads the facts we trust from a Rovo action invocation.
 *
 * Forge calls an action function with two arguments:
 *   payload  - the inputs Rovo filled in, plus `payload.context` which holds
 *              the page/issue the user is looking at (when there is one):
 *              payload.context.jira       = { url, issueKey, projectKey, ... }
 *              payload.context.confluence = { url, contentId, spaceKey, ... }
 *   context  - platform info; `context.principal.accountId` is the user.
 *
 * Inputs come from an AI and may be wrong; the context comes from the platform
 * and is reliable. So the user's identity is ALWAYS read from `context`.
 *
 * Pure function — tested in test/invocationContext.test.js.
 */

/**
 * @returns {{accountId: string|null, product: 'jira'|'confluence'|null,
 *            projectKey: string|null, spaceKey: string|null,
 *            issueKey: string|null, url: string|null}}
 */
export function readInvocationContext(payload = {}, context = {}) {
  const jira = payload?.context?.jira;
  const confluence = payload?.context?.confluence;

  return {
    accountId: context?.principal?.accountId || null,
    product: jira ? 'jira' : confluence ? 'confluence' : null,
    projectKey: jira?.projectKey ? String(jira.projectKey) : null,
    spaceKey: confluence?.spaceKey ? String(confluence.spaceKey) : null,
    // issueKey may arrive as a number in some contexts; only keep real keys.
    issueKey: typeof jira?.issueKey === 'string' && /^[A-Z][A-Z0-9_]*-\d+$/.test(jira.issueKey) ? jira.issueKey : null,
    url: jira?.url || confluence?.url || null,
  };
}

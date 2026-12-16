/**
 * Turns a product event into a small queue job (or null to ignore it).
 * Pure functions — tested in test/capture.test.js.
 *
 * Job shapes pushed to the "capture-queue":
 *   { type: 'confluence-page', id, spaceKey }
 *   { type: 'jira-comment',    id, issueKey, projectKey }
 */

/** From avi:confluence:created/updated/started/snapshotted:page events. */
export function confluenceJob(event) {
  if (!event || event.selfGenerated) return null; // our own changes: avoid loops
  const c = event.content;
  if (!c?.id || c.type !== 'page') return null;
  if (c.status && c.status !== 'current') return null; // drafts, trashed …
  if (c.version?.by?.accountType === 'app') return null; // written by an app
  return { type: 'confluence-page', id: String(c.id), spaceKey: c.space?.key || null };
}

/** From avi:jira:commented:issue events (comment created or edited). */
export function jiraCommentJob(event) {
  if (!event || event.selfGenerated) return null;
  const comment = event.comment;
  const issueKey = event.issue?.key;
  if (!comment?.id || !issueKey) return null;
  if (comment.author?.accountType === 'app' || comment.updateAuthor?.accountType === 'app') return null;
  return {
    type: 'jira-comment',
    id: String(comment.id),
    issueKey,
    projectKey: event.issue.fields?.project?.key || null,
  };
}

/**
 * Concurrency key: at most ONE job per page/comment runs at a time, so two
 * quick edits can't both create the same decision.
 */
export function concurrencyKey(job) {
  return `${job.type}-${job.id}`.replace(/[^A-Za-z0-9-]/g, '-');
}

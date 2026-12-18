/**
 * Builds the text we check for conflicts from a Jira issue: its summary
 * plus the plain text of its description.
 *
 * Jira's REST API v3 returns the description as ADF (Atlassian Document
 * Format, a JSON tree). We reuse the capture code's ADF reader, which also
 * skips code blocks and quotes (quoted text is not what this issue proposes).
 *
 * Pure function — tested in test/notRelevant.test.js.
 */

import { adfToBlocks } from '../capture/adfText.js';
import { CONFLICT_TEXT_MAX } from '../actions/validation.js';

/**
 * @param {{summary?: string, description?: object|string|null}} fields  issue.fields from the REST API
 * @returns {string} at most CONFLICT_TEXT_MAX characters
 */
export function issueText(fields = {}) {
  const summary = String(fields?.summary || '').trim();
  const description = fields?.description;
  let body = '';
  if (description && typeof description === 'object') body = adfToBlocks(description).map((b) => b.text).join('\n');
  else if (typeof description === 'string') body = description; // older API versions return plain text
  // A full stop after the summary keeps it a separate sentence for the rules.
  const text = [summary, body.trim()].filter(Boolean).join('.\n');
  return text.slice(0, CONFLICT_TEXT_MAX);
}

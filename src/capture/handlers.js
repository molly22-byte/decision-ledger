/**
 * Forge entry points for auto-capture (wired in manifest.yml):
 *
 *   trigger  confluence-page-trigger -> onConfluencePageEvent
 *   trigger  jira-comment-trigger    -> onJiraCommentEvent
 *   consumer capture-consumer        -> captureConsumer   (queue "capture-queue")
 *
 * Triggers do no heavy work: they turn the event into a tiny job and push it
 * to the queue. The consumer, running in the background, fetches the content,
 * detects decisions and saves them.
 */

import { Queue } from '@forge/events';
import { confluenceJob, jiraCommentJob, concurrencyKey } from './captureJobs.js';
import { fetchConfluencePage, fetchJiraComment } from './sources.js';
import { processContent } from './processContent.js';
import { getDecision, loadCaptureIndex, saveCapture } from '../store/decisionStore.js';

export const CAPTURE_QUEUE = 'capture-queue';
const queue = new Queue({ key: CAPTURE_QUEUE });

async function enqueue(job, eventType) {
  if (!job) return;
  await queue.push({ body: job, concurrency: { key: concurrencyKey(job), limit: 1 } });
  console.log(`[capture] queued ${job.type} ${job.id} from ${eventType}`);
}

export async function onConfluencePageEvent(event) {
  await enqueue(confluenceJob(event), event?.eventType);
}

export async function onJiraCommentEvent(event) {
  await enqueue(jiraCommentJob(event), event?.eventType);
}

/** Real storage for processContent(). */
const storeDeps = {
  loadIndex: loadCaptureIndex,
  getDecision,
  saveCapture,
  now: () => new Date(),
};

export async function captureConsumer(event) {
  const job = event.body || {};
  try {
    const content =
      job.type === 'confluence-page'
        ? await fetchConfluencePage(job)
        : job.type === 'jira-comment'
          ? await fetchJiraComment(job)
          : { skip: `unknown job type ${job.type}` };

    if (content.skip) {
      console.log(`[capture] skipped ${job.type} ${job.id}: ${content.skip}`);
      return;
    }

    const s = await processContent(content, storeDeps);
    if (s.skipped) console.log(`[capture] skipped ${job.type} ${job.id}: ${s.skipped}`);
    else
      console.log(
        `[capture] ${job.type} ${job.id}: created=${s.created} updated=${s.updated} unchanged=${s.unchanged}` +
          (s.trimmed ? ` (skipped ${s.trimmed} over the per-run limit)` : ''),
      );
  } catch (err) {
    console.error(`[capture] ${job.type} ${job.id} failed: ${err.message}`);
    // Retry only temporary failures (rate limits, server errors); the queue
    // re-delivers the event when the consumer throws.
    if (err.retryable) throw err;
  }
}

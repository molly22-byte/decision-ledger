/**
 * Runs the app's REAL code on the synthetic data. Only Forge storage, product
 * REST APIs and the queue are fakes (see register-fakes.js).
 *
 * Ingestion: product event -> captureJobs (confluenceJob / jiraCommentJob)
 *            -> captureConsumer (fetch via the fake REST API -> detector ->
 *            extractor -> dedupe -> store). Exactly the production path,
 *            minus the queue hop.
 * Retrieval: the real searchDecisions Rovo action, called with the query text.
 */

import { __reset, __snapshot, __restore, __entityRows, kvs } from './fakes/kvs.js';
import { __setResponder } from './fakes/api.js';
import { confluenceJob, jiraCommentJob } from '../../src/capture/captureJobs.js';
import { captureConsumer } from '../../src/capture/handlers.js';
import { ENTITY_NAME, fromEntity, toEntity } from '../../src/store/entityMapping.js';
import { saveDecision } from '../../src/store/decisionStore.js';
import { createDecision } from '../../src/model/decision.js';
import { supersede } from '../../src/model/decisionChanges.js';
import { searchDecisions } from '../../src/actions/searchDecisions.js';

export const eventId = (s) => `${s.key}@${s.version}`;

/** All saved decisions, as app objects. */
export function savedDecisions() {
  return __entityRows(ENTITY_NAME).map(([k, v]) => fromEntity(k, v));
}

/** id -> JSON of the stored row, to detect creates and updates. */
function rowFingerprints() {
  return new Map(__entityRows(ENTITY_NAME).map(([k, v]) => [k, JSON.stringify(v)]));
}

/** Runs fn with console output captured (the app logs a lot). */
async function quietly(fn, errors) {
  const saved = { log: console.log, warn: console.warn, error: console.error };
  console.log = () => {};
  console.warn = () => {};
  console.error = (...args) => errors.push(args.join(' '));
  try {
    return await fn();
  } finally {
    Object.assign(console, saved);
  }
}

// ---------------------------------------------------------------------------
// Fake Confluence / Jira REST API answering from the synthetic data
// ---------------------------------------------------------------------------

/**
 * Installs a REST responder that serves `current` (what the product holds right
 * now): key "<type>:<id>" -> { event, firstDate }.
 */
function serveFrom(current, data) {
  const { project, people } = data;
  const byAccount = new Map(Object.values(people).map((p) => [p.accountId, p]));

  __setResponder((product, path) => {
    let m;
    if (product === 'confluence' && (m = /^\/wiki\/api\/v2\/pages\/([^?]+)/.exec(path))) {
      const entry = current.get(`confluence-page:${decodeURIComponent(m[1])}`);
      if (!entry) return { status: 404 };
      const s = entry.event;
      return {
        status: 200,
        body: {
          id: s.id,
          status: 'current',
          title: s.title,
          authorId: s.author.accountId,
          createdAt: entry.firstDate,
          version: { number: s.version, authorId: s.author.accountId, createdAt: s.date },
          body: { atlas_doc_format: { value: JSON.stringify(s.adf), representation: 'atlas_doc_format' } },
          _links: { base: `${project.site}/wiki`, webui: `/spaces/${s.spaceKey}/pages/${s.id}` },
        },
      };
    }
    if (product === 'confluence' && (m = /^\/wiki\/rest\/api\/user\?accountId=(.+)$/.exec(path))) {
      const person = byAccount.get(decodeURIComponent(m[1]));
      return person
        ? { status: 200, body: { accountId: person.accountId, displayName: person.displayName, accountType: 'atlassian' } }
        : { status: 404 };
    }
    if (product === 'jira' && (m = /^\/rest\/api\/3\/issue\/([^/]+)\/comment\/(.+)$/.exec(path))) {
      const entry = current.get(`jira-comment:${decodeURIComponent(m[2])}`);
      if (!entry) return { status: 404 };
      const s = entry.event;
      return {
        status: 200,
        body: {
          id: s.id,
          self: `${project.site}/rest/api/3/issue/1${s.id}/comment/${s.id}`,
          author: { ...s.author, accountType: 'atlassian' },
          updateAuthor: { ...s.author, accountType: 'atlassian' },
          body: s.adf,
          created: entry.firstDate,
          updated: s.date,
        },
      };
    }
    return { status: 404 };
  });
}

/** The product event Forge would send for this source version. */
function productEvent(s, project) {
  if (s.type === 'confluence-page') {
    return {
      eventType: s.version === 1 ? 'avi:confluence:created:page' : 'avi:confluence:updated:page',
      content: { id: s.id, type: 'page', status: 'current', space: { key: s.spaceKey }, version: { by: { accountType: 'atlassian' } } },
    };
  }
  return {
    eventType: 'avi:jira:commented:issue',
    comment: { id: s.id, author: { accountType: 'atlassian' } },
    issue: { key: s.issueKey, fields: { project: { key: project.jiraProject } } },
  };
}

// ---------------------------------------------------------------------------
// Ingestion
// ---------------------------------------------------------------------------

/**
 * Feeds every source event, in date order, through the real capture path.
 * Then delivers every event a SECOND time (as if Forge re-sent them; the
 * product now returns the latest version) to measure duplicates.
 *
 * @returns {{ perEvent: {event, created: string[], updated: string[]}[],
 *             records: object[], pass2: {created: string[], updated: string[]},
 *             errors: string[], storeAfterPass1: object }}
 */
export async function runIngestion(data) {
  __reset();
  const errors = [];
  const current = new Map();
  serveFrom(current, data);
  const perEvent = [];

  const deliver = async (s) => {
    const evt = productEvent(s, data.project);
    const job = s.type === 'confluence-page' ? confluenceJob(evt) : jiraCommentJob(evt);
    if (!job) {
      errors.push(`${eventId(s)}: trigger produced no job`);
      return;
    }
    await quietly(() => captureConsumer({ body: job }), errors);
  };

  for (const s of data.sources) {
    const key = `${s.type}:${s.id}`;
    current.set(key, { event: s, firstDate: current.get(key)?.firstDate || s.date });
    const before = rowFingerprints();
    await deliver(s);
    const after = rowFingerprints();
    perEvent.push({
      event: eventId(s),
      created: [...after.keys()].filter((k) => !before.has(k)),
      updated: [...after.keys()].filter((k) => before.has(k) && before.get(k) !== after.get(k)),
    });
  }

  const records = savedDecisions();
  const storeAfterPass1 = __snapshot();

  // Pass 2: same events again; the product serves the latest content.
  const beforeReplay = rowFingerprints();
  for (const s of data.sources) await deliver(s);
  const afterReplay = rowFingerprints();
  const pass2 = {
    created: [...afterReplay.keys()].filter((k) => !beforeReplay.has(k)),
    updated: [...afterReplay.keys()].filter((k) => beforeReplay.has(k) && beforeReplay.get(k) !== afterReplay.get(k)),
  };

  return { perEvent, records, pass2, errors, storeAfterPass1 };
}

// ---------------------------------------------------------------------------
// Retrieval
// ---------------------------------------------------------------------------

/**
 * Loads the CORRECT decisions (from labels.json) into an empty store, using
 * the app's own model and store code. Decisions labelled "superseded" are
 * linked to their replacement with the app's supersede(); every other labelled
 * decision is stored as active (i.e. as if a person had reviewed it).
 */
export async function loadGoldStore(data, labels) {
  __reset();
  const sourceByKey = new Map(data.sources.map((s) => [s.key, s]));
  const built = new Map();

  for (const d of labels.decisions) {
    const s = sourceByKey.get(d.source);
    const at = `${d.date}T12:00:00.000Z`;
    const url =
      s.type === 'confluence-page'
        ? `${data.project.site}/wiki/spaces/${s.spaceKey}/pages/${s.id}`
        : `${data.project.site}/browse/${s.issueKey}?focusedCommentId=${s.id}`;
    built.set(
      d.id,
      createDecision(
        {
          title: d.title,
          rationale: d.rationale,
          status: 'active',
          decidedBy: d.decidedBy,
          decidedAt: at,
          source: { type: s.type, url, excerpt: d.evidence[0], id: s.id },
          scope: s.type === 'confluence-page' ? { spaceKey: s.spaceKey } : { projectKey: data.project.jiraProject },
          tags: d.tags,
          affects: d.affects,
          confidence: 1,
          captureMethod: d.wording === 'native' ? 'native-decision-item' : 'phrase-match',
        },
        { newId: () => d.id, now: () => new Date(at) },
      ),
    );
  }
  for (const d of labels.decisions) {
    if (!d.supersededBy) continue;
    const newer = labels.decisions.find((x) => x.id === d.supersededBy);
    const linked = supersede(built.get(d.id), built.get(newer.id), {
      by: newer.decidedBy,
      byAccountId: null,
      at: `${newer.date}T12:00:00.000Z`,
      note: 'Replaced (gold data)',
    });
    built.set(d.id, linked.oldDecision);
    built.set(newer.id, linked.newDecision);
  }
  for (const decision of built.values()) await saveDecision(decision);
}

/** Restores a snapshot; with promoteProposed, every proposed decision becomes active. */
export async function restoreStore(snapshot, { promoteProposed = false } = {}) {
  __restore(snapshot);
  if (!promoteProposed) return;
  for (const [key, row] of __entityRows(ENTITY_NAME)) {
    if (row.status === 'proposed') await kvs.entity(ENTITY_NAME).set(key, toEntity({ ...fromEntity(key, row), status: 'active' }));
  }
}

/**
 * Runs every query through the real searchDecisions action.
 * @param {object[]} queries   from labels.json
 * @param {(recordId: string) => string} toLabel  maps a stored id to a label id
 * @returns {object[]} one raw result per query
 */
export async function runQueries(queries, toLabel) {
  const out = [];
  const errors = [];
  for (const q of queries) {
    const payload = { query: q.text, limit: 5, includeAll: Boolean(q.includeAll) };
    const res = await quietly(() => searchDecisions(payload, {}), errors);
    out.push({
      id: q.id,
      result: res.result,
      returned: (res.decisions || []).map((d) => toLabel(d.id)),
      returnedStatus: (res.decisions || []).map((d) => d.status),
      supersededNotes: (res.supersededMatches || []).map((n) => toLabel(n.superseded.id)),
      hidden: res.hiddenNonActiveCount || 0,
      resultKeys: Object.keys(res),
    });
  }
  return { results: out, errors };
}

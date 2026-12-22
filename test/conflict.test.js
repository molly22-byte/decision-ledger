// Conflict check tests (Phase 3): run with `npm test` (no Forge environment needed).
import { describe, it, expect } from 'vitest';
import {
  judgeConflict,
  parseRejections,
  extractValues,
  sortByVerdict,
  VERDICT_CONFLICT,
  VERDICT_RELATED,
} from '../src/model/conflict.js';
import { conflictCandidates, rankDecisions } from '../src/store/ranking.js';
import { runConflictCheck } from '../src/conflict/runConflictCheck.js';
import { validateConflictInput } from '../src/actions/validation.js';
import { conflictCheckResult } from '../src/actions/results.js';
import { createDecision } from '../src/model/decision.js';

// Helper that builds a decision with a fixed id and date.
let counter = 0;
function decision({ title, rationale = 'Because.', excerpt, status = 'active', tags, ...rest }) {
  counter += 1;
  const d = createDecision(
    { title, rationale, tags, decidedAt: '2026-11-01T00:00:00Z' },
    { newId: () => `c${counter}`, now: () => new Date('2026-12-01T00:00:00Z') },
  );
  return { ...d, status, source: { ...d.source, excerpt }, ...rest };
}

const judge = (text, d, replaced = null) => judgeConflict(text, { decision: d, replaced });

// --- Verdicts ----------------------------------------------------------------------

describe('judgeConflict: possible conflict (clear evidence only)', () => {
  const noSlack = decision({ title: 'No Slack for client chats', rationale: 'Client data must stay in approved tools' });

  it('flags a proposal that picks the option a decision rejected', () => {
    const r = judge('Move client chats to Slack', noSlack);
    expect(r.verdict).toBe(VERDICT_CONFLICT);
    expect(r.reason).toMatch(/Slack/);
  });

  it('flags "instead of X" when the text proposes X', () => {
    const flags = decision({ title: 'Switch feature flags to Firebase Remote Config instead of LaunchDarkly' });
    expect(judge('Add the LaunchDarkly SDK for the onboarding flags', flags).verdict).toBe(VERDICT_CONFLICT);
  });

  it('flags "will not <verb> X" when the text proposes X', () => {
    const cards = decision({
      title: 'Do not store full card numbers on the device',
      excerpt: 'We will not store full card numbers on the device, only the processor tokens.',
    });
    expect(judge("Let's cache the full card number on the phone to speed up checkout", cards).verdict).toBe(VERDICT_CONFLICT);
  });

  it('flags "X is out" decisions', () => {
    const social = decision({ title: 'Paid social on TikTok and Instagram', excerpt: 'TikTok and Instagram it is, Facebook is out.' });
    expect(judge('Book a Facebook campaign for launch week', social).verdict).toBe(VERDICT_CONFLICT);
  });

  it('flags reusing a value the decision replaced', () => {
    const train = decision({
      title: 'Release train moves to weekly, every Thursday',
      excerpt: 'Weekly releases every Thursday, replacing the biweekly Tuesday train.',
    });
    expect(judge('Schedule the next release for Tuesday', train).verdict).toBe(VERDICT_CONFLICT);
  });

  it('flags a different value of the same kind for the same topic', () => {
    const sms = decision({ title: 'Appointment reminder SMS goes out 72 hours before the appointment' });
    const r = judge('Send the appointment reminder SMS 24 hours before the appointment', sms);
    expect(r.verdict).toBe(VERDICT_CONFLICT);
    expect(r.reason).toMatch(/72 hours/);
  });

  it('flags text that matches the old decision a current one replaced', () => {
    const oldOne = decision({ title: 'Use LaunchDarkly for feature flags', status: 'superseded' });
    const current = decision({ title: 'Feature flags move to Firebase Remote Config' });
    const r = judge('Set up LaunchDarkly targeting rules for the beta', current, oldOne);
    expect(r.verdict).toBe(VERDICT_CONFLICT);
    expect(r.reason).toMatch(/replaced/);
  });

  it('needs two topic words to match a replaced decision, not one', () => {
    const oldOne = decision({ title: 'Send SMS reminders 48 hours before each appointment', status: 'superseded' });
    const current = decision({ title: 'Reminders go out 72 hours and 24 hours before the appointment' });
    // Only "SMS" is shared with the old decision: a different topic, not a conflict.
    expect(judge('The sign-in code SMS should say it expires in 10 minutes', current, oldOne).verdict).toBe(VERDICT_RELATED);
    // "send" + "SMS" (and the old 48 hours) match the old decision: still a conflict.
    expect(judge('The reminder job should send one SMS 48 hours before', current, oldOne).verdict).toBe(VERDICT_CONFLICT);
  });

  it('a shared word plus a word only the old decision said is enough', () => {
    const oldOne = decision({ title: 'Release train every second Tuesday', status: 'superseded' });
    const current = decision({ title: 'Release train moves to weekly, every Thursday, from 12 Nov' });
    // "release" (shared) + "Tuesday" (old only) -> conflict.
    expect(judge("I'll book the next release for Tuesday as usual", current, oldOne).verdict).toBe(VERDICT_CONFLICT);
  });
});

describe('judgeConflict: related (similar but not conflicting)', () => {
  const noSlack = decision({ title: 'No Slack for client chats', rationale: 'Client data must stay in approved tools' });

  it('same topic, compatible proposal', () => {
    expect(judge('Write client chat guidelines for Microsoft Teams', noSlack).verdict).toBe(VERDICT_RELATED);
  });

  it('text that also rejects the rejected option is not a conflict', () => {
    expect(judge('Remove Slack from the client chat setup', noSlack).verdict).toBe(VERDICT_RELATED);
  });

  it('text that follows the decision is not a conflict', () => {
    const cards = decision({
      title: 'Do not store full card numbers on the device',
      excerpt: 'We will not store full card numbers on the device, only the processor tokens.',
    });
    expect(judge('Keep only the processor token on the device for Apple Pay', cards).verdict).toBe(VERDICT_RELATED);
  });

  it('the same value as the decision is not a conflict', () => {
    const train = decision({ title: 'Release train moves to weekly, every Thursday' });
    expect(judge("Thursday's release includes the card freeze toggle", train).verdict).toBe(VERDICT_RELATED);
  });

  it('a different value on a different topic is not a conflict', () => {
    const sms = decision({ title: 'Appointment reminder SMS goes out 72 hours before the appointment' });
    expect(judge('Lab results are ready 24 hours after the test', sms).verdict).toBe(VERDICT_RELATED);
  });

  it('a month name alone does not trigger "replaced date"', () => {
    const launch = decision({ title: 'Launch moves to 29 October', excerpt: 'Launch moves to 29 October, replacing 15 October.' });
    expect(judge('Plan the October newsletter for the launch', launch).verdict).toBe(VERDICT_RELATED);
    expect(judge('Tell the press the launch is on 15 October', launch).verdict).toBe(VERDICT_CONFLICT);
  });

  it('always gives a reason', () => {
    expect(judge('Something unrelated entirely', noSlack).reason).toMatch(/no clear conflict/);
  });
});

describe('parseRejections and extractValues', () => {
  it('finds the ruled-out phrase', () => {
    expect(parseRejections('No Slack for client chats').map((r) => r.phrase)).toEqual(['Slack']);
    expect(parseRejections('We will not store full card numbers on the device')[0].phrase).toBe('full card numbers');
    expect(parseRejections('Use Postgres, not MongoDB').map((r) => r.phrase)).toEqual(['MongoDB']);
  });

  it('marks values as chosen or replaced', () => {
    const v = extractValues('every Thursday from 12 Nov, replacing the Tuesday train');
    expect(v).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'weekday', value: 'thursday', rejected: false }),
        expect.objectContaining({ type: 'weekday', value: 'tuesday', rejected: true }),
        expect.objectContaining({ type: 'date', value: '12 nov', rejected: false }),
      ]),
    );
  });

  it('sortByVerdict puts possible conflicts first and keeps order otherwise', () => {
    const sorted = sortByVerdict([
      { id: 1, verdict: VERDICT_RELATED },
      { id: 2, verdict: VERDICT_CONFLICT },
      { id: 3, verdict: VERDICT_RELATED },
    ]);
    expect(sorted.map((s) => s.id)).toEqual([2, 1, 3]);
  });
});

// --- Candidates: active only, superseded -> replacement, dismissed ignored -------------

describe('conflictCandidates', () => {
  const current = decision({ title: 'Feature flags on Firebase Remote Config' });
  const old = decision({ title: 'Feature flags on LaunchDarkly', status: 'superseded', supersededBy: current.id });
  const dismissed = decision({ title: 'Feature flags on Unleash', status: 'dismissed' });
  const proposed = decision({ title: 'Feature flags on Flagsmith', status: 'proposed' });
  const all = [current, old, dismissed, proposed];

  it('swaps a superseded match for the decision that replaced it', () => {
    const c = conflictCandidates([old], all);
    expect(c).toHaveLength(1);
    expect(c[0].decision.id).toBe(current.id);
    expect(c[0].replaced.id).toBe(old.id);
  });

  it('ignores dismissed and proposed decisions', () => {
    expect(conflictCandidates([dismissed, proposed], all)).toEqual([]);
  });

  it('lists a decision once even if reached directly and via its old version', () => {
    const c = conflictCandidates([current, old], all);
    expect(c).toHaveLength(1);
    expect(c[0].replaced.id).toBe(old.id);
  });

  it('follows chains of replacements and skips replacements that are not active', () => {
    const v3 = decision({ title: 'Flags v3' });
    const v2 = decision({ title: 'Flags v2', status: 'superseded', supersededBy: v3.id });
    const v1 = decision({ title: 'Flags v1', status: 'superseded', supersededBy: v2.id });
    expect(conflictCandidates([v1], [v1, v2, v3])[0].decision.id).toBe(v3.id);
    const gone = decision({ title: 'Flags gone', status: 'superseded', supersededBy: dismissed.id });
    expect(conflictCandidates([gone], [...all, gone])).toEqual([]);
  });

  it('works with real ranking: a LaunchDarkly proposal finds the current decision', () => {
    const ranked = rankDecisions(all, { query: 'Add LaunchDarkly flags', limit: 10 });
    expect(conflictCandidates(ranked, all).map((c) => c.decision.id)).toEqual([current.id]);
  });
});

// --- The full check (storage and permissions faked) ----------------------------------

describe('runConflictCheck', () => {
  const noSlack = decision({ title: 'No Slack for client chats', rationale: 'Client data must stay in approved tools' });
  const teams = decision({ title: 'Client calls happen in Microsoft Teams', rationale: 'Recording and retention' });
  const secret = decision({ title: 'No Slack for legal chats', rationale: 'Privilege' });
  const findCandidates = async () => [{ decision: teams }, { decision: noSlack }, { decision: secret }];

  it('puts possible conflicts first and cuts to the limit', async () => {
    const out = await runConflictCheck({ text: 'Move client chats to Slack', limit: 2 }, { findCandidates });
    expect(out.judged.map((j) => [j.decision.id, j.verdict])).toEqual([
      [noSlack.id, VERDICT_CONFLICT],
      [secret.id, VERDICT_CONFLICT],
    ]);
  });

  it('hides decisions the user cannot view, and ones we could not check', async () => {
    const canView = async (d) => (d.id === secret.id ? 'no' : d.id === teams.id ? 'unknown' : 'yes');
    const out = await runConflictCheck({ text: 'Move client chats to Slack' }, { findCandidates, canView });
    expect(out.judged.map((j) => j.decision.id)).toEqual([noSlack.id]);
    expect(out.hiddenNoAccess).toBe(1);
    expect(out.unverified).toBe(1);
  });

  it('a failing permission check hides that decision only', async () => {
    const canView = async (d) => {
      if (d.id === teams.id) throw new Error('boom');
      return 'yes';
    };
    const out = await runConflictCheck({ text: 'Move client chats to Slack' }, { findCandidates, canView });
    expect(out.judged).toHaveLength(2);
    expect(out.unverified).toBe(1);
  });

  it('drops the replaced decision if the user may not see it', async () => {
    const old = decision({ title: 'Use Slack for client chats', status: 'superseded' });
    const canView = async (d) => (d.id === old.id ? 'no' : 'yes');
    const out = await runConflictCheck(
      { text: 'Use Slack' },
      { findCandidates: async () => [{ decision: noSlack, replaced: old }], canView },
    );
    expect(out.judged[0].replaced).toBeNull();
  });

  it('skips decisions marked "Not relevant"', async () => {
    const out = await runConflictCheck(
      { text: 'Move client chats to Slack', hiddenIds: new Set([noSlack.id]) },
      { findCandidates },
    );
    expect(out.judged.map((j) => j.decision.id)).not.toContain(noSlack.id);
    expect(out.hiddenNotRelevant).toBe(1);
  });

  it('drops weak "related" matches (one shared topic word) but keeps one-word conflicts', async () => {
    const launchDate = decision({ title: 'Launch date moves to 29 October', rationale: 'Batch is late' });
    const noFacebook = decision({ title: 'Paid social on TikTok and Instagram', excerpt: 'Facebook is out.' });
    const findCandidates = async () => [
      { decision: launchDate, matchedTerms: ['launch'] },
      { decision: noFacebook, matchedTerms: ['facebook'] },
    ];
    const out = await runConflictCheck({ text: 'Book a Facebook campaign for launch week' }, { findCandidates });
    expect(out.judged.map((j) => [j.decision.id, j.verdict])).toEqual([[noFacebook.id, VERDICT_CONFLICT]]);
    expect(out.judged[0]).not.toHaveProperty('matchedTerms');
  });

  it('counts topic words without everyday words like "add" or "I\'ll"', () => {
    const ledger = decision({ title: 'Transactions ledger on Postgres', tags: 'database, postgres, ledger' });
    const push = decision({ title: 'Add push provider FCM', tags: 'push' });
    const all = [ledger, push];
    const terms = ['ll', 'add', 'refund', 'table', 'postgre', 'ledger'];
    const c = conflictCandidates(rankDecisions(all, { query: "I'll add a refunds table to the Postgres ledger", limit: 10 }), all, 10, terms);
    expect(c.find((x) => x.decision.id === ledger.id).matchedTerms).toEqual(['postgre', 'ledger']);
    expect(c.find((x) => x.decision.id === push.id)?.matchedTerms ?? []).toEqual([]);
  });

  it('no match -> nothing, and the action result says so', async () => {
    const out = await runConflictCheck({ text: 'Order new chairs' }, { findCandidates: async () => [] });
    expect(out.judged).toEqual([]);
    expect(conflictCheckResult(out.judged, out).result).toBe('no_related_decisions');
  });
});

describe('checkConflict result and validation', () => {
  it('returns the fields Rovo needs', async () => {
    const d = decision({ title: 'No Slack for client chats', rationale: 'Client data must stay in approved tools' });
    const out = await runConflictCheck({ text: 'Move client chats to Slack' }, { findCandidates: async () => [{ decision: d }] });
    const res = conflictCheckResult(out.judged, out);
    expect(res.result).toBe('possible_conflicts');
    expect(res.conflictCount).toBe(1);
    expect(Object.keys(res.decisions[0])).toEqual(
      expect.arrayContaining(['title', 'rationale', 'decidedBy', 'decidedAt', 'sourceUrl', 'verdict', 'reason']),
    );
  });

  it('validates inputs', () => {
    expect(validateConflictInput({}).ok).toBe(false);
    expect(validateConflictInput({ text: 'the and of' }).ok).toBe(false);
    expect(validateConflictInput({ text: 'Move to Slack', limit: 0 }).ok).toBe(false);
    expect(validateConflictInput({ text: 'Move to Slack' }).value.limit).toBe(3);
    expect(validateConflictInput({ text: 'Move to Slack', limit: '5', projectKey: 'web' }).value).toMatchObject({
      limit: 5,
      scope: { projectKey: 'WEB' },
    });
  });
});

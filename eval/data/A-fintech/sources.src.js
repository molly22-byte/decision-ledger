/**
 * Project A — "Fernbrook" mobile banking app (fictional fintech, software team).
 * Jira project FERN, Confluence space FERN. Sep–Nov 2026.
 *
 * AUTHORING FILE. Run `npm run eval:data` to turn it into sources.json (ADF).
 * The labels in labels.json were written from the intended meaning of this
 * text, not from what the app extracts.
 *
 * People (all fictional):
 *   Priya Raman   – engineering manager (writes most meeting notes)
 *   Tomás Ruiz    – backend lead
 *   Hannah Okafor – mobile lead
 *   Dev Malhotra  – product manager
 *   Lena Fischer  – security & compliance
 *   Sam Whitaker  – QA lead
 */
import { doc, p, h, ul, ol, decisions, tasks, quote, code, panel, mention, strong, em, codeSpan, rule } from '../../lib/adf.js';

export const project = {
  key: 'A',
  name: 'Fernbrook mobile banking app (fintech, software team)',
  jiraProject: 'FERN',
  space: 'FERN',
  site: 'https://fernbrook.example.net',
};

export const people = {
  priya: { accountId: 'a-acc-priya', displayName: 'Priya Raman' },
  tomas: { accountId: 'a-acc-tomas', displayName: 'Tomás Ruiz' },
  hannah: { accountId: 'a-acc-hannah', displayName: 'Hannah Okafor' },
  dev: { accountId: 'a-acc-dev', displayName: 'Dev Malhotra' },
  lena: { accountId: 'a-acc-lena', displayName: 'Lena Fischer' },
  sam: { accountId: 'a-acc-sam', displayName: 'Sam Whitaker' },
};
const P = people;

// Content shared by both versions of an edited page/comment.
const s02Body = (biometricItem) =>
  doc(
    h(1, 'Security & compliance review – 15 Sep'),
    p('Attendees: ', mention('Lena Fischer'), ', ', mention('Tomás Ruiz'), ', ', mention('Hannah Okafor'), ', ', mention('Dev Malhotra'), '. Apologies from Sam (dentist, poor guy).'),
    p(
      'Quick one this week because the pen test kickoff ate half the morning. Main topics were strong customer authentication for transfers, ',
      'how we handle card data on the device and whether we need jailbreak detection for the first release.',
    ),
    h(2, 'Strong customer authentication'),
    p(
      'Recap for anyone who missed the PSD2 workshop: for remote payments we need two independent factors and the bank partner will audit this before go-live. ',
      'Hannah confirmed Face ID / fingerprint prompts are already in the design system so the UX cost is small. Dev was worried about friction for small top-ups, ',
      'which is fair, so the threshold matters more than the mechanism.',
    ),
    decisions(biometricItem, { id: 'a-s02-jb', state: 'UNDECIDED', text: 'Root/jailbreak detection in v1?' }),
    h(2, 'Card data on device'),
    p(
      'Long discussion here. The checkout team asked (again) if they can keep the card number locally to pre-fill the payment sheet. ',
      'We will not store full card numbers on the device, only the processor tokens, because that keeps the app out of PCI DSS scope. ',
      'Tomás will double check the token format with the processor, they changed it in their last API version iirc.',
    ),
    p(
      'Lena also pointed out that screenshots of the card details screen are currently allowed on Android, need a ',
      codeSpan('FLAG_SECURE'),
      ' on that activity. Not a decision, just a bug, ticket to follow.',
    ),
    h(2, 'Jailbreak detection'),
    p(
      'No conclusion. Tomás thinks it is security theatre on iOS, Lena thinks the bank partner will ask for it anyway. ',
      'We\'ll revisit when the partner sends their mobile security questionnaire.',
    ),
    h(2, 'Actions'),
    tasks(
      { text: 'Tomás – confirm token format with processor' },
      { text: 'Hannah – FLAG_SECURE on card details activity' },
      { text: 'Lena – chase the partner questionnaire' },
    ),
  );

const j05Body = (sentence) =>
  doc(
    p(
      'Talked to the processor\'s solutions engineer this morning, their freeze/unfreeze endpoint is still "coming soon" which in my experience means anything from 3 weeks to never 🙃',
    ),
    p(sentence),
    p('I\'ve moved the ticket in the roadmap. Marketing know, they werent planning to push it hard in 1.1 anyway.'),
  );

/** Every source event, in date order. `key` is the label id of the source. */
export const sources = [
  // ---------------------------------------------------------------- S01
  {
    key: 'A-S01',
    version: 1,
    type: 'confluence-page',
    id: '983041',
    title: 'Architecture sync – 8 Sep',
    spaceKey: 'FERN',
    author: P.priya,
    date: '2026-09-08T15:20:00.000Z',
    adf: doc(
      h(1, 'Architecture sync – 8 Sep'),
      p('Attendees: Priya, Tomás, Hannah, Dev, Ravi (platform, guest). Notes by Priya.'),
      p(
        'Good energy today, first sync with the full team since everyone is back from holidays. Hannah brought pastel de nata from the place near the office, ',
        'Tomás claims they are better in Lisbon which, fine. Agenda was the big three: ledger storage, the mobile framework, and auth migration.',
      ),
      h(2, '1. Ledger storage'),
      p(
        'Tomás walked us through the options for the transactions ledger. We need double-entry, idempotent writes and the finance team wants to run reconciliation ',
        'reports with joins across accounts, transfers and fees. Ravi floated MongoDB again because the platform team already runs a cluster; nobody was keen and we moved on. ',
        'DynamoDB was also mentioned but the reporting story is painful.',
      ),
      decisions({
        id: 'a-s01-db',
        state: 'DECIDED',
        text: "Use PostgreSQL for the transactions ledger (Tomás's call) because we need proper ACID transactions and joins for the reconciliation reports.",
      }),
      p('Tomás will set up the schema review with finance next week. Ravi is fine with this, platform can host managed Postgres too.'),
      h(2, '2. Mobile framework'),
      p(
        'This took most of the hour. Hannah presented the spike results: React Native with the new architecture is fast enough on mid-range Android, ',
        'and we have two people who know it well. Native would be nicer for the card widgets but we dont have the headcount for two codebases. ',
        'After a lot of back and forth we agreed to build the app in React Native so that one squad can ship iOS and Android together.',
      ),
      p('Have we agreed to Kotlin Multiplatform for the home screen widgets, or is that still open? Hannah to check what the widget APIs need.'),
      h(2, '3. Auth migration'),
      p(
        'Context: back in March the old platform team decided to use Firebase Auth for the prototype – that\'s the legacy setup we\'re migrating off, not something we\'re keeping. ',
        'Tomás has a draft plan for moving users to our own OIDC provider, will share async.',
      ),
      h(2, 'Next steps'),
      tasks({ text: 'Tomás – ledger schema review with finance' }, { text: 'Hannah – widget API investigation' }, { text: 'Priya – book next sync' }),
    ),
  },
  // ---------------------------------------------------------------- J01
  {
    key: 'A-J01',
    version: 1,
    type: 'jira-comment',
    id: '10101',
    issueKey: 'FERN-101',
    author: P.dev,
    date: '2026-09-10T09:05:00.000Z',
    adf: doc(
      p('Summary of the bank linking options so far, for the record:'),
      ul(
        'Plaid – good EU coverage for our launch markets (DE, NL, IE), sandbox is decent, pricing per linked account',
        'TrueLayer – strongest in the UK, better payments initiation, but UK isnt in the launch plan',
        'Building on raw PSD2 APIs ourselves – lol no',
      ),
      p('Should we pick one before sprint planning on Monday? Otherwise this slips another two weeks. ', mention('Tomás Ruiz'), ' you did the sandbox tests, what do you think'),
    ),
  },
  // ---------------------------------------------------------------- J02
  {
    key: 'A-J02',
    version: 1,
    type: 'jira-comment',
    id: '10102',
    issueKey: 'FERN-101',
    author: P.tomas,
    date: '2026-09-12T16:42:00.000Z',
    adf: doc(
      p('Sorry for slow reply, was stuck in the ledger schema stuff.'),
      p(
        'ok lets go with Plaid for bank linking then, the sandbox tests went fine and their EU coverage is good enough for the launch markets. ',
        'I\'ll create the subtasks for the link flow + webhook handling. TrueLayer can be a later thing if we ever do UK.',
      ),
    ),
  },
  // ---------------------------------------------------------------- S02 v1
  {
    key: 'A-S02',
    version: 1,
    type: 'confluence-page',
    id: '983077',
    title: 'Security & compliance review – 15 Sep',
    spaceKey: 'FERN',
    author: P.lena,
    date: '2026-09-15T13:10:00.000Z',
    adf: s02Body({ id: 'a-s02-bio', state: 'DECIDED', text: 'Require biometric re-authentication for transfers above €250.' }),
  },
  // ---------------------------------------------------------------- J03
  {
    key: 'A-J03',
    version: 1,
    type: 'jira-comment',
    id: '10140',
    issueKey: 'FERN-118',
    author: P.hannah,
    date: '2026-09-18T11:30:00.000Z',
    adf: doc(
      p('Update after the call with Tomás and Dev:'),
      p(
        'We\'ve decided to use LaunchDarkly for feature flags since the homegrown toggles broke twice in August and nobody wants to maintain them. ',
        'Trial account is set up, I\'ll migrate the three existing flags this sprint.',
      ),
      p('(also, whoever named the old flag ', codeSpan('new_new_onboarding_v2'), ' – I will find you)'),
    ),
  },
  // ---------------------------------------------------------------- S03
  {
    key: 'A-S03',
    version: 1,
    type: 'confluence-page',
    id: '983102',
    title: 'Mobile release process',
    spaceKey: 'FERN',
    author: P.sam,
    date: '2026-09-22T10:00:00.000Z',
    adf: doc(
      h(1, 'Mobile release process'),
      panel('info', p('Owner: Sam Whitaker. This page describes how we get builds from main into the App Store and Play Store. Comments welcome!')),
      h(2, 'Why a release train'),
      p(
        'Up to now we shipped whenever something felt ready, which meant three hotfix releases in August and one very long Friday night ',
        '(thanks again Hannah). App store review adds 1-2 days of uncertainty so we need a predictable rhythm.',
      ),
      decisions({
        id: 'a-s03-train',
        state: 'DECIDED',
        text: 'Release train every second Tuesday because two weeks gives QA a full regression cycle.',
      }),
      h(2, 'How it works'),
      ol(
        'Branch cut on the Thursday before the train',
        'QA regression on the release branch (manual + Detox suite)',
        'Submit to stores Monday, release Tuesday with phased rollout at 10%',
        'Hotfixes only for P1 issues, everything else waits for the next train',
      ),
      p(
        'Suggestion (not agreed to yet): a 48h code freeze before each train. I think it would help but devs hate freezes so lets discuss at retro.',
      ),
      p('Also for the record we agreed to disagree on whether release notes should have emojis 😂 Hannah is wrong.'),
      h(2, 'Checklist'),
      code('1. bump version + build number\n2. changelog\n3. smoke test on 3 devices\n4. phased rollout 10% -> 50% -> 100%'),
    ),
  },
  // ---------------------------------------------------------------- J04
  {
    key: 'A-J04',
    version: 1,
    type: 'jira-comment',
    id: '10161',
    issueKey: 'FERN-133',
    author: P.hannah,
    date: '2026-09-24T14:15:00.000Z',
    adf: doc(
      p(mention('Sam Whitaker'), ' re your question about Crashlytics vs Sentry – fine by me, Sentry it is for crash reporting. It already integrates with React Native and the team knows it from the last job. I\'ll wire it up this sprint.'),
    ),
  },
  // ---------------------------------------------------------------- S02 v2 (edited: rationale added)
  {
    key: 'A-S02',
    version: 2,
    type: 'confluence-page',
    id: '983077',
    title: 'Security & compliance review – 15 Sep',
    spaceKey: 'FERN',
    author: P.lena,
    date: '2026-09-29T08:45:00.000Z',
    adf: s02Body({
      id: 'a-s02-bio',
      state: 'DECIDED',
      text: 'Require biometric re-authentication for transfers above €250 because PSD2 strong customer authentication requires it for remote payments.',
    }),
  },
  // ---------------------------------------------------------------- S04
  {
    key: 'A-S04',
    version: 1,
    type: 'confluence-page',
    id: '983140',
    title: 'API guidelines v2',
    spaceKey: 'FERN',
    author: P.tomas,
    date: '2026-09-29T17:30:00.000Z',
    adf: doc(
      h(1, 'API guidelines v2'),
      p(
        'This replaces the old "API conventions" page which was mostly copied from the platform team and half of it no longer applies. ',
        'Please read before opening a PR that touches the gateway.',
      ),
      h(2, 'Versioning'),
      p(
        'We have app versions in the field that we can\'t force-upgrade for weeks (store review, users who never update...). ',
        'Breaking a response shape on /v1 in July took down the transactions screen for 4% of users for two days. ',
        'So: from now on every new endpoint lives under /v2 and /v1 is frozen – no more breaking changes there, bug fixes only.',
      ),
      h(2, 'Naming'),
      ul('Plural nouns for collections (/accounts, /transfers)', 'camelCase JSON fields', 'ISO 8601 timestamps in UTC, always with Z'),
      h(2, 'Errors'),
      p('Use the problem+json format. Example:'),
      code('{\n  "type": "https://fernbrook.example.net/errors/insufficient-funds",\n  "title": "Insufficient funds",\n  "status": 422\n}', 'json'),
      p('Questions to Tomás or in #fern-backend.'),
    ),
  },
  // ---------------------------------------------------------------- J05 v1
  {
    key: 'A-J05',
    version: 1,
    type: 'jira-comment',
    id: '10188',
    issueKey: 'FERN-142',
    author: P.dev,
    date: '2026-10-01T10:20:00.000Z',
    adf: j05Body('Decision: card freeze toggle moves to 1.2, not 1.1.'),
  },
  // ---------------------------------------------------------------- J06
  {
    key: 'A-J06',
    version: 1,
    type: 'jira-comment',
    id: '10190',
    issueKey: 'FERN-142',
    author: P.sam,
    date: '2026-10-02T08:55:00.000Z',
    adf: doc(
      p('Makes sense. Do we agree to test freeze on both platforms in the same cycle or iOS first? Asking because the Android emulator for the processor sandbox is flaky.'),
      p('Also happy friday-eve everyone'),
    ),
  },
  // ---------------------------------------------------------------- J05 v2 (edited: reason + issue added)
  {
    key: 'A-J05',
    version: 2,
    type: 'jira-comment',
    id: '10188',
    issueKey: 'FERN-142',
    author: P.dev,
    date: '2026-10-06T09:12:00.000Z',
    adf: j05Body(
      "Decision: card freeze toggle moves to 1.2, not 1.1, because the processor's freeze API isn't live until November (see FERN-150).",
    ),
  },
  // ---------------------------------------------------------------- J07
  {
    key: 'A-J07',
    version: 1,
    type: 'jira-comment',
    id: '10202',
    issueKey: 'FERN-118',
    author: P.tomas,
    date: '2026-10-08T13:00:00.000Z',
    adf: doc(
      p('LaunchDarkly migration looks good, the three flags are moved.'),
      p('Proposal: let\'s agree to retire the homegrown toggle table by end of Q4 so nobody adds new flags there by accident. Thoughts?'),
    ),
  },
  // ---------------------------------------------------------------- S05
  {
    key: 'A-S05',
    version: 1,
    type: 'confluence-page',
    id: '983177',
    title: 'Push notifications spike – results',
    spaceKey: 'FERN',
    author: P.hannah,
    date: '2026-10-13T15:00:00.000Z',
    adf: doc(
      h(1, 'Push notifications spike – results'),
      p('TL;DR at the bottom if you just want the answer.'),
      h(2, 'What we tried'),
      p(
        'Two days with OneSignal and two days calling FCM (Android) and APNs (iOS) directly from our notification service. ',
        'Both work. OneSignal has a nicer dashboard and segmentation, which marketing liked in the demo. ',
        'But their EU data residency add-on is priced for much bigger companies than us, and without it Lena says no (transaction amounts in pushes = personal data).',
      ),
      p(
        'Direct FCM/APNs was less work than I expected – maybe 3 days to production quality incl. retries and token cleanup. ',
        'We only need basic pushes for now: transfer received, card used, login from new device.',
      ),
      h(2, 'Numbers'),
      ul('Delivery latency p50: OneSignal 1.9s, direct 1.4s', 'Cost at 50k MAU: OneSignal + residency ≈ €1,100/month, direct ≈ €0', 'Effort: OneSignal 1 day, direct 3 days'),
      h(2, 'TL;DR'),
      p(
        'Final answer: OneSignal is out, we send push notifications through FCM and APNs directly, since the residency add-on costs too much and we only need basic pushes. ',
        'Marketing can have segmentation later via the CRM tool.',
      ),
    ),
  },
  // ---------------------------------------------------------------- J08
  {
    key: 'A-J08',
    version: 1,
    type: 'jira-comment',
    id: '10215',
    issueKey: 'FERN-160',
    author: P.lena,
    date: '2026-10-14T09:40:00.000Z',
    adf: doc(
      p(
        'Reviewed the onboarding analytics events. Reminder that we agreed to keep PII out of analytics events back at the August privacy review, ',
        'so ', codeSpan('email'), ' and ', codeSpan('phone'), ' in the ', codeSpan('signup_completed'), ' event have to go. Hashing is not enough.',
      ),
    ),
  },
  // ---------------------------------------------------------------- S06
  {
    key: 'A-S06',
    version: 1,
    type: 'confluence-page',
    id: '983215',
    title: 'Q4 planning – 20 Oct',
    spaceKey: 'FERN',
    author: P.dev,
    date: '2026-10-20T16:00:00.000Z',
    adf: doc(
      h(1, 'Q4 planning – 20 Oct'),
      p('Present: whole team + Marta from finance for the first half. Long one, grab a coffee.'),
      h(2, 'Goals for Q4'),
      ol('Public launch in DE and NL (target 1 Dec)', 'Card freeze + card controls', 'Bank linking GA', 'Get crash-free sessions above 99.5%'),
      h(2, 'Device support'),
      p(
        'Hannah pulled analytics from the beta: under 3% of testers are on iOS 15 or Android 9 and older. Supporting them costs us the legacy keychain workaround ',
        'and two extra devices in the QA lab. Marta asked if this hurts the launch numbers – Dev thinks no, the target segment skews to newer phones.',
      ),
      decisions({
        id: 'a-s06-os',
        state: 'DECIDED',
        text: 'Minimum supported OS versions are iOS 16 and Android 10, since under 3% of beta users are on older versions and dropping them removes the legacy keychain workarounds.',
      }),
      h(2, 'Scope cuts'),
      p(
        'We haven\'t decided on dark mode for v1 yet – design wants it, engineering says two sprints. Parking it until the launch date is confirmed. ',
        'Widgets are definately out of Q4.',
      ),
      h(2, 'Risks'),
      ul('Bank partner audit could slip', 'Processor freeze API timing (see FERN-150)', 'Only one person knows the ledger reconciliation job – bus factor 1'),
    ),
  },
  // ---------------------------------------------------------------- J09
  {
    key: 'A-J09',
    version: 1,
    type: 'jira-comment',
    id: '10231',
    issueKey: 'FERN-133',
    author: P.sam,
    date: '2026-10-20T18:22:00.000Z',
    adf: doc(p('Sentry quota hit 80% already this month lol, the beta crash on the transfers screen is very chatty. ', mention('Hannah Okafor'), ' do we need to bump the plan or can we sample?')),
  },
  // ---------------------------------------------------------------- J10 (reverses J03)
  {
    key: 'A-J10',
    version: 1,
    type: 'jira-comment',
    id: '10244',
    issueKey: 'FERN-118',
    author: P.priya,
    date: '2026-10-27T12:05:00.000Z',
    adf: doc(
      p('Bad news on the flags front. Procurement won\'t sign the LaunchDarkly contract – the annual minimum is way over our tooling budget and they want a 2 year commitment.'),
      p(
        'Talked it through with Hannah and Tomás: we decided to switch feature flags to Firebase Remote Config instead of LaunchDarkly, because the annual minimum is over budget and Remote Config is free at our scale. ',
        'Hannah estimates 2 days to move the flags back out. Sorry Hannah 😬',
      ),
    ),
  },
  // ---------------------------------------------------------------- J11
  {
    key: 'A-J11',
    version: 1,
    type: 'jira-comment',
    id: '10249',
    issueKey: 'FERN-171',
    author: P.dev,
    date: '2026-10-28T10:10:00.000Z',
    adf: doc(p('Design shared the dark mode mocks, they look great. To be clear for the people watching this ticket: we haven\'t decided yet whether dark mode makes v1. Depends on the launch date.')),
  },
  // ---------------------------------------------------------------- S07 (reverses S03)
  {
    key: 'A-S07',
    version: 1,
    type: 'confluence-page',
    id: '983260',
    title: 'Retro – Sprint 22 (3 Nov)',
    spaceKey: 'FERN',
    author: P.priya,
    date: '2026-11-03T16:30:00.000Z',
    adf: doc(
      h(1, 'Retro – Sprint 22'),
      p('Format: start / stop / continue. Sam ran it, Priya took notes. Snacks: Dev\'s homemade brownies (10/10).'),
      h(2, 'What went well'),
      ul('Plaid link flow shipped to beta without drama', 'Crash-free sessions up to 99.3%', 'New Detox suite caught two regressions before release'),
      h(2, 'What didn\'t'),
      ul(
        'Tuesday train collided with the bank partner maintenance window AGAIN (third time) – transfers were down during our phased rollout',
        'Fixes for small bugs waited up to two weeks for the next train, support is unhappy',
        'Someone wrote "we decided to ship on Fridays" in the old runbook – we never did, please ignore that page',
      ),
      h(2, 'Changes'),
      p('Sam proposed going weekly and moving off Tuesdays. Long discussion about QA capacity, Sam thinks the Detox suite makes weekly regression possible now.'),
      decisions({
        id: 'a-s07-train',
        state: 'DECIDED',
        text: "Release train moves to weekly, every Thursday, starting 12 Nov, replacing the biweekly Tuesday train because Tuesday releases kept colliding with the bank partner's maintenance window and small fixes waited too long.",
      }),
      h(2, 'Actions'),
      tasks(
        { text: 'Sam – update the release process page' },
        { text: 'Lena – decide on the KYC vendor by 14 Nov' },
        { text: 'Priya – tell support about the new cadence' },
      ),
    ),
  },
  // ---------------------------------------------------------------- J12
  {
    key: 'A-J12',
    version: 1,
    type: 'jira-comment',
    id: '10262',
    issueKey: 'FERN-150',
    author: P.tomas,
    date: '2026-11-04T09:30:00.000Z',
    adf: doc(p('Processor confirmed the freeze endpoint goes live in production on 18 Nov. Sandbox already has it. I\'ll pick up the backend part of FERN-142 next sprint.')),
  },
  // ---------------------------------------------------------------- J13
  {
    key: 'A-J13',
    version: 1,
    type: 'jira-comment',
    id: '10270',
    issueKey: 'FERN-101',
    author: P.lena,
    date: '2026-11-06T11:11:00.000Z',
    adf: doc(
      p('Not to reopen old wounds but if we had decided to go with TrueLayer we\'d have UK open banking already and the partner keeps asking about UK. Just saying, for the 2027 planning.'),
    ),
  },
  // ---------------------------------------------------------------- J14
  {
    key: 'A-J14',
    version: 1,
    type: 'jira-comment',
    id: '10288',
    issueKey: 'FERN-160',
    author: P.hannah,
    date: '2026-11-12T19:40:00.000Z',
    adf: doc(p('First Thursday train went out with the onboarding fix 🎉 phased rollout at 10%, no crashes so far. Will bump to 50% tomorrow morning if it stays quiet.')),
  },
  // ---------------------------------------------------------------- S08
  {
    key: 'A-S08',
    version: 1,
    type: 'confluence-page',
    id: '983301',
    title: 'Vendor review – KYC',
    spaceKey: 'FERN',
    author: P.lena,
    date: '2026-11-17T10:00:00.000Z',
    adf: doc(
      h(1, 'Vendor review – KYC'),
      p('Comparing identity verification vendors for the public launch. Still collecting quotes, so this page is a working draft.'),
      p(strong('Decision pending: '), 'KYC vendor (Onfido vs Veriff), Lena to compare pricing and German-language support.'),
      ul(
        'Onfido – good SDK, NFC passport reading, pricier',
        'Veriff – cheaper per check, video-based, slightly higher drop-off in their own case studies',
      ),
      decisions({ id: 'a-s08-kyc', state: 'UNDECIDED', text: 'Pick Veriff as the KYC vendor' }),
      p('We haven\'t agreed on anything with either vendor and legal still needs to review both DPAs. ', em('Do not quote prices from this page externally.')),
    ),
  },
  // ---------------------------------------------------------------- J15
  {
    key: 'A-J15',
    version: 1,
    type: 'jira-comment',
    id: '10301',
    issueKey: 'FERN-142',
    author: P.sam,
    date: '2026-11-19T15:45:00.000Z',
    adf: doc(p('Card freeze verified on iOS 16, iOS 18, Android 10 and Android 15 against the live processor endpoint. Unfreeze takes ~2s on Android, acceptable. Closing this one, thanks all!')),
  },
];

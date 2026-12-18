/**
 * Project C — Riverside Community Hospital outpatient appointment booking
 * (fictional hospital, healthcare). Jira project APPT, Confluence space APPT.
 * Jul–Sep 2026. NO real patient data: all people and numbers are invented.
 *
 * HELD-OUT TEST SET: do not tune app code on this project.
 *
 * AUTHORING FILE. Run `npm run eval:data` to turn it into sources.json (ADF).
 *
 * People (all fictional):
 *   Dr Nadia Haddad – clinical lead, outpatients
 *   Owen Price      – IT project manager (writes most notes)
 *   Grace Liu       – lead developer
 *   Farah Siddiqui  – patient services manager
 *   Ben Foster      – information governance (IG) lead
 *   Elena Petrova   – UX designer
 */
import { doc, p, h, ul, ol, decisions, tasks, panel, mention, strong, em, codeSpan } from '../../lib/adf.js';

export const project = {
  key: 'C',
  name: 'Riverside hospital outpatient appointment booking (healthcare, fictional)',
  jiraProject: 'APPT',
  space: 'APPT',
  site: 'https://riverside-health.example.net',
};

export const people = {
  nadia: { accountId: 'c-acc-nadia', displayName: 'Nadia Haddad' },
  owen: { accountId: 'c-acc-owen', displayName: 'Owen Price' },
  grace: { accountId: 'c-acc-grace', displayName: 'Grace Liu' },
  farah: { accountId: 'c-acc-farah', displayName: 'Farah Siddiqui' },
  ben: { accountId: 'c-acc-ben', displayName: 'Ben Foster' },
  elena: { accountId: 'c-acc-elena', displayName: 'Elena Petrova' },
};
const P = people;

const s02Body = (cancelItem) =>
  doc(
    h(1, 'Booking rules workshop – 14 Jul'),
    p('With: Farah, Nadia, Elena, Owen, and two receptionists from the Dermatology desk (thank you both, super useful).'),
    p(
      'Goal was to agree the rules the online system enforces, so receptionists aren\'t left fixing things by phone. ',
      'We went through the top 10 reasons patients call the booking line. Number one by far: "I need to cancel / move my appointment".',
    ),
    h(2, 'Cancellations'),
    decisions(cancelItem, { id: 'c-s02-proxy', state: 'UNDECIDED', text: 'Allow booking on behalf of a family member?' }),
    p('Proxy booking needs IG input (consent, carers, under-16s). Ben to come back to us.'),
    h(2, 'What patients see'),
    p(
      'Elena showed the slot picker. Nadia was firm on this one: we will not show individual clinician names on the public booking page, ',
      'because rotas change weekly and patients would book around specific doctors. The clinic name and the type of appointment are enough.',
    ),
    p('Side note: we agreed to disagree about whether the waiting room needs a third coffee machine. (It does.)'),
    h(2, 'Actions'),
    tasks({ text: 'Elena – update slot picker mock without names' }, { text: 'Ben – proxy booking IG view' }),
  );

const j08Body = (sentence) =>
  doc(
    p('Patient services view on did-not-attends, after this morning\'s huddle:'),
    p(sentence),
    p('Farah\'s team will make the calls, script is in the shared drive. ', mention('Grace Liu'), ' we need a report of who hit two DNAs each Monday.'),
  );

export const sources = [
  // ---------------------------------------------------------------- S01
  {
    key: 'C-S01',
    version: 1,
    type: 'confluence-page',
    id: '551001',
    title: 'Project kickoff – online booking',
    spaceKey: 'APPT',
    author: P.owen,
    date: '2026-07-06T13:00:00.000Z',
    adf: doc(
      h(1, 'Online booking – project kickoff'),
      p('Attendees: Nadia, Owen, Grace, Farah, Ben, Elena. Notes: Owen.'),
      p(
        'Welcome everyone, especially Elena who joined from the council digital team last week. The board approved the business case in June; ',
        'the short version is that 31% of calls to the booking line are simple bookings or changes that patients could do themselves.',
      ),
      h(2, 'Background'),
      p(
        'In 2019 the trust decided to use paper letters for all outpatient bookings, which is exactly what we\'re replacing. ',
        'Letters arrive after the appointment about 4% of the time (!).',
      ),
      h(2, 'How far ahead can people book'),
      p('Farah explained that clinic templates are only published 8 weeks out, anything beyond that gets moved around constantly.'),
      decisions({
        id: 'c-s01-window',
        state: 'DECIDED',
        text: "Patients can book online up to 8 weeks ahead (Farah's call) because clinic templates are only published 8 weeks out.",
      }),
      h(2, 'Reminders'),
      p(
        'The 7-day reminder letters are mostly ignored – Farah\'s DNA numbers show no difference with or without them. ',
        'We agreed to send SMS reminders 48 hours before each appointment because the old 7-day letters were ignored.',
      ),
      h(2, 'Scope questions'),
      p('Have we agreed to include GP referrals in phase 1? Nadia thinks they need a separate triage step first.'),
      p('Elena floated a chatbot for booking; nobody wanted to own it and we moved on.'),
    ),
  },
  // ---------------------------------------------------------------- J01
  {
    key: 'C-J01',
    version: 1,
    type: 'jira-comment',
    id: '30101',
    issueKey: 'APPT-12',
    author: P.ben,
    date: '2026-07-08T10:00:00.000Z',
    adf: doc(
      p('Login options for patients, from an IG point of view:'),
      ul('Username + password – familiar, but resets are the #1 helpdesk ticket for the existing results portal', 'One-time code by SMS – no passwords to forget, phone number already on the patient record', 'Regional digital identity service – best assurance, 6+ month onboarding'),
      p('Should we wait for the regional identity service? I\'d rather not, but it\'s the "proper" answer.'),
    ),
  },
  // ---------------------------------------------------------------- J02
  {
    key: 'C-J02',
    version: 1,
    type: 'jira-comment',
    id: '30102',
    issueKey: 'APPT-12',
    author: P.grace,
    date: '2026-07-10T15:30:00.000Z',
    adf: doc(
      p(
        'ok then, patients sign in with a one-time code sent by SMS – no passwords, half our callers can\'t remember the ones they have. ',
        'Ben is fine with it as long as codes expire in 10 minutes. I\'ll spike the SMS gateway integration next sprint.',
      ),
    ),
  },
  // ---------------------------------------------------------------- S02 v1
  {
    key: 'C-S02',
    version: 1,
    type: 'confluence-page',
    id: '551040',
    title: 'Booking rules workshop – 14 Jul',
    spaceKey: 'APPT',
    author: P.farah,
    date: '2026-07-14T16:00:00.000Z',
    adf: s02Body({ id: 'c-s02-cancel', state: 'DECIDED', text: 'Online cancellation is allowed up to 24 hours before the appointment.' }),
  },
  // ---------------------------------------------------------------- J03
  {
    key: 'C-J03',
    version: 1,
    type: 'jira-comment',
    id: '30120',
    issueKey: 'APPT-20',
    author: P.nadia,
    date: '2026-07-16T08:20:00.000Z',
    adf: doc(
      p('Following up on the clinic list Owen sent round.'),
      p('Decision: walk-in and urgent clinics stay out of online booking because triage has to happen in person.'),
      p('Everything else on the list is fine from a clinical point of view.'),
    ),
  },
  // ---------------------------------------------------------------- J04
  {
    key: 'C-J04',
    version: 1,
    type: 'jira-comment',
    id: '30131',
    issueKey: 'APPT-25',
    author: P.grace,
    date: '2026-07-20T11:45:00.000Z',
    adf: doc(
      p('Hosting: talked to infra and Ben.'),
      p("We've decided to host the booking service on the hospital's on-prem cluster since IG wants patient identifiers to stay inside our own network."),
      p('Infra can give us 3 VMs by end of month. Not exciting but it works.'),
    ),
  },
  // ---------------------------------------------------------------- S03
  {
    key: 'C-S03',
    version: 1,
    type: 'confluence-page',
    id: '551077',
    title: 'Integration design – PAS',
    spaceKey: 'APPT',
    author: P.grace,
    date: '2026-07-22T14:10:00.000Z',
    adf: doc(
      h(1, 'Integration design – PAS'),
      p('How the booking service gets slots from, and writes bookings to, the patient administration system (PAS).'),
      h(2, 'Options'),
      ol(
        'Direct read-only access to the PAS database – fastest to build, but the vendor won\'t support it and schema changes break us silently',
        'The vendor\'s FHIR appointment API – slower, rate limited to 20 req/s, but supported and versioned',
        'Nightly export – no, slots go stale within the hour',
      ),
      p(
        'The vendor confirmed they will not support anyone reading their tables after the upgrade in October. ',
        'So the booking service talks to the PAS only through the FHIR appointment API – no direct database reads.',
      ),
      p('Suggestion (not agreed to yet): cache the slot list for 5 minutes to stay under the rate limit. Need to check with Farah whether 5 minutes of staleness is OK.'),
      h(2, 'Endpoints we need'),
      ul([codeSpan('GET /Slot?schedule=…&status=free')], [codeSpan('POST /Appointment')], [codeSpan('PATCH /Appointment/{id}')]),
    ),
  },
  // ---------------------------------------------------------------- J05
  {
    key: 'C-J05',
    version: 1,
    type: 'jira-comment',
    id: '30140',
    issueKey: 'APPT-30',
    author: P.elena,
    date: '2026-07-24T09:15:00.000Z',
    adf: doc(
      p('Usability test round 1 done (8 participants, 3 using screen readers). Mostly positive!'),
      p('Proposal: let\'s agree to show the typical waiting time for each clinic on the landing page. Thoughts? People kept asking "how long will I wait".'),
    ),
  },
  // ---------------------------------------------------------------- S02 v2 (rationale added)
  {
    key: 'C-S02',
    version: 2,
    type: 'confluence-page',
    id: '551040',
    title: 'Booking rules workshop – 14 Jul',
    spaceKey: 'APPT',
    author: P.farah,
    date: '2026-07-28T09:00:00.000Z',
    adf: s02Body({
      id: 'c-s02-cancel',
      state: 'DECIDED',
      text: 'Online cancellation is allowed up to 24 hours before the appointment so that the slot can be offered to the waiting list.',
    }),
  },
  // ---------------------------------------------------------------- J06
  {
    key: 'C-J06',
    version: 1,
    type: 'jira-comment',
    id: '30152',
    issueKey: 'APPT-33',
    author: P.farah,
    date: '2026-07-29T13:00:00.000Z',
    adf: doc(p('Quick one: do we agree to send reminders on Sundays too? Monday clinics would otherwise get their 48h reminder on Saturday morning.')),
  },
  // ---------------------------------------------------------------- J07
  {
    key: 'C-J07',
    version: 1,
    type: 'jira-comment',
    id: '30160',
    issueKey: 'APPT-30',
    author: P.elena,
    date: '2026-07-31T10:40:00.000Z',
    adf: doc(
      p(
        'Re Owen\'s question about the accessibility standard: fine – WCAG 2.2 AA it is as the accessibility target, the council contract requires it anyway and the screen reader users in round 1 found two real blockers. ',
        'I\'ll add the checks to the definition of done.',
      ),
    ),
  },
  // ---------------------------------------------------------------- S04
  {
    key: 'C-S04',
    version: 1,
    type: 'confluence-page',
    id: '551102',
    title: 'Physiotherapy clinic templates',
    spaceKey: 'APPT',
    author: P.nadia,
    date: '2026-08-04T12:00:00.000Z',
    adf: doc(
      h(1, 'Physiotherapy clinic templates'),
      p('Reviewed with the physio leads (Tom and Ana). Their main pain is overrunning clinics: by 11am they\'re typically 25 minutes behind.'),
      decisions({
        id: 'c-s04-physio',
        state: 'DECIDED',
        text: 'Physiotherapy follow-up slots are 30 minutes, since 20-minute slots kept overrunning.',
      }),
      p('New patient physio appointments stay at 45 minutes, no change.'),
      p('We haven\'t decided on slot length for dermatology yet – the consultants want to look at their own data first.'),
      panel('info', p('Templates take effect from the September rota. Farah\'s team will rebook anyone affected.')),
    ),
  },
  // ---------------------------------------------------------------- J08 v1
  {
    key: 'C-J08',
    version: 1,
    type: 'jira-comment',
    id: '30171',
    issueKey: 'APPT-41',
    author: P.farah,
    date: '2026-08-06T15:20:00.000Z',
    adf: j08Body('Decision: after two missed appointments the patient gets a phone call from patient services.'),
  },
  // ---------------------------------------------------------------- J09
  {
    key: 'C-J09',
    version: 1,
    type: 'jira-comment',
    id: '30180',
    issueKey: 'APPT-25',
    author: P.ben,
    date: '2026-08-10T09:30:00.000Z',
    adf: doc(
      p('Reviewed the logging config. Reminder that we agreed to keep hospital numbers out of application logs back at the June IG board, so the request logger has to mask the ', codeSpan('patientId'), ' path parameter.'),
    ),
  },
  // ---------------------------------------------------------------- S05
  {
    key: 'C-S05',
    version: 1,
    type: 'confluence-page',
    id: '551130',
    title: 'Pilot plan',
    spaceKey: 'APPT',
    author: P.owen,
    date: '2026-08-12T14:00:00.000Z',
    adf: doc(
      h(1, 'Pilot plan'),
      p('We looked at all 14 outpatient specialties against three criteria: template stability, volume of simple bookings, and how keen the clinical lead is.'),
      ul('Dermatology – stable templates, high volume, very keen', 'Physiotherapy – new templates from September, high volume, keen', 'Cardiology – complex pre-assessment, not yet', 'ENT – templates in flux until the new consultant starts'),
      p('Final: the pilot runs in Dermatology and Physiotherapy only, they have the cleanest templates and both leads volunteered.'),
      h(2, 'Timeline'),
      ol('Staff testing 1–14 Sep', 'Pilot go-live 21 Sep', 'Review at 6 weeks'),
      p(em('Comms to GPs: Owen to draft.')),
    ),
  },
  // ---------------------------------------------------------------- J08 v2 (reason + issue added)
  {
    key: 'C-J08',
    version: 2,
    type: 'jira-comment',
    id: '30171',
    issueKey: 'APPT-41',
    author: P.farah,
    date: '2026-08-14T08:40:00.000Z',
    adf: j08Body(
      'Decision: after two missed appointments the patient gets a phone call from patient services, because a call halved repeat no-shows in the 2025 audit (see APPT-58).',
    ),
  },
  // ---------------------------------------------------------------- J10 (reverses J04)
  {
    key: 'C-J10',
    version: 1,
    type: 'jira-comment',
    id: '30190',
    issueKey: 'APPT-25',
    author: P.owen,
    date: '2026-08-18T11:10:00.000Z',
    adf: doc(
      p('Update on hosting, sorry for the churn. Infra told us the on-prem cluster won\'t get the OS security patches until January – that blocks go-live.'),
      p(
        'Met with Ben and Grace this morning and we decided to move the booking service to the UK-region cloud tenancy instead of the on-prem cluster, because the cluster can\'t be patched in time and IG signed off the cloud DPIA.',
      ),
    ),
  },
  // ---------------------------------------------------------------- J11
  {
    key: 'C-J11',
    version: 1,
    type: 'jira-comment',
    id: '30195',
    issueKey: 'APPT-12',
    author: P.ben,
    date: '2026-08-20T16:00:00.000Z',
    adf: doc(p('On proxy booking for carers: we haven\'t decided yet whether family members can book for someone else. I need a legal view on consent for adults first.')),
  },
  // ---------------------------------------------------------------- S06
  {
    key: 'C-S06',
    version: 1,
    type: 'confluence-page',
    id: '551160',
    title: 'Project board update – 25 Aug',
    spaceKey: 'APPT',
    author: P.owen,
    date: '2026-08-25T10:00:00.000Z',
    adf: doc(
      h(1, 'Project board update – 25 Aug'),
      p('Monthly update for the digital programme board. RAG: amber (hosting change, now resolved).'),
      h(2, 'Progress'),
      ul('SMS one-time code login built and pen-tested', 'FHIR integration: slots read OK, booking write in test', 'Accessibility audit booked for 8 Sep'),
      h(2, 'Risks'),
      ul('PAS vendor upgrade in October may change the FHIR API version', 'SMS costs higher than planned if reminder volume grows'),
      h(2, 'Actions'),
      tasks({ text: 'Ben – decide on the data retention period for booking logs by 30 Sep' }, { text: 'Owen – GP comms draft' }),
    ),
  },
  // ---------------------------------------------------------------- S07 (reverses S01 reminders)
  {
    key: 'C-S07',
    version: 1,
    type: 'confluence-page',
    id: '551188',
    title: 'Pilot week 1 review',
    spaceKey: 'APPT',
    author: P.farah,
    date: '2026-09-01T15:30:00.000Z',
    adf: doc(
      h(1, 'Pilot week 1 review (staff testing)'),
      p('Staff testing went better than expected. 212 test bookings, 9 bugs, none serious. Cake from Elena, which helped.'),
      h(2, 'Reminder feedback'),
      p(
        'Staff testers playing "patients" said 48 hours wasn\'t enough to rearrange transport or childcare. The patient panel said the same thing in July, we just didn\'t listen hard enough.',
      ),
      decisions({
        id: 'c-s07-remind',
        state: 'DECIDED',
        text: 'Reminders go out 72 hours and 24 hours before the appointment, replacing the single 48-hour SMS, because patients needed more notice to rearrange transport.',
      }),
      h(2, 'Other'),
      p('Grace to change the reminder job. SMS volume roughly doubles – Owen to update the cost forecast.'),
    ),
  },
  // ---------------------------------------------------------------- J12
  {
    key: 'C-J12',
    version: 1,
    type: 'jira-comment',
    id: '30210',
    issueKey: 'APPT-33',
    author: P.grace,
    date: '2026-09-03T12:00:00.000Z',
    adf: doc(p('Reminder job updated for the 72h/24h schedule, deployed to staging. Saturday/Sunday sends work, it was a cron typo.')),
  },
  // ---------------------------------------------------------------- J13
  {
    key: 'C-J13',
    version: 1,
    type: 'jira-comment',
    id: '30222',
    issueKey: 'APPT-20',
    author: P.owen,
    date: '2026-09-08T09:45:00.000Z',
    adf: doc(p('For the lessons-learned log: if we had decided to buy the off-the-shelf portal last year we\'d still be waiting for the vendor\'s FHIR module. Building was the right call in hindsight.')),
  },
  // ---------------------------------------------------------------- S08
  {
    key: 'C-S08',
    version: 1,
    type: 'confluence-page',
    id: '551210',
    title: 'SMS provider contract',
    spaceKey: 'APPT',
    author: P.owen,
    date: '2026-09-15T11:00:00.000Z',
    adf: doc(
      h(1, 'SMS provider contract'),
      p('Our current SMS contract ends in December. With the 72h + 24h reminders the volume roughly doubles, so the price per message matters more now.'),
      p(strong('Decision pending: '), 'SMS provider contract renewal (current provider vs the framework supplier), procurement to bring quotes.'),
      ul('Current provider – known, reliable, price per SMS 3.1p', 'Framework supplier – 2.2p, but no delivery receipts on the cheapest tier'),
    ),
  },
  // ---------------------------------------------------------------- J14
  {
    key: 'C-J14',
    version: 1,
    type: 'jira-comment',
    id: '30240',
    issueKey: 'APPT-41',
    author: P.farah,
    date: '2026-09-22T14:30:00.000Z',
    adf: doc(p('First day of the real pilot: 63 online bookings, 4 cancellations, zero calls to the line about the new system. The receptionists are delighted 😊')),
  },
  // ---------------------------------------------------------------- J15
  {
    key: 'C-J15',
    version: 1,
    type: 'jira-comment',
    id: '30251',
    issueKey: 'APPT-30',
    author: P.elena,
    date: '2026-09-25T10:10:00.000Z',
    adf: doc(p('Accessibility audit report is in: 2 minor issues (focus order on the date picker, one contrast issue), both fixed. Closing this.')),
  },
];

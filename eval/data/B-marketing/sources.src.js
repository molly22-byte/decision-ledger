/**
 * Project B — "Brewly" smart kettle launch campaign (fictional consumer brand
 * Orchard & Pike Home, marketing team). Jira project BREW, Confluence space BREW.
 * Aug–Oct 2026.
 *
 * AUTHORING FILE. Run `npm run eval:data` to turn it into sources.json (ADF).
 * Labels in labels.json were written from the intended meaning of the text.
 *
 * People (all fictional):
 *   Maya Chen      – marketing director
 *   Jonas Berg     – campaign manager (writes most notes)
 *   Aisha Bello    – content & social lead
 *   Carlos Mendes  – paid media
 *   Ruth Adler     – brand & legal liaison
 *   Kenji Watanabe – product marketing manager
 */
import { doc, p, h, ul, ol, decisions, tasks, panel, mention, strong, em } from '../../lib/adf.js';

export const project = {
  key: 'B',
  name: 'Brewly smart kettle launch campaign (marketing team)',
  jiraProject: 'BREW',
  space: 'BREW',
  site: 'https://orchardpike.example.net',
};

export const people = {
  maya: { accountId: 'b-acc-maya', displayName: 'Maya Chen' },
  jonas: { accountId: 'b-acc-jonas', displayName: 'Jonas Berg' },
  aisha: { accountId: 'b-acc-aisha', displayName: 'Aisha Bello' },
  carlos: { accountId: 'b-acc-carlos', displayName: 'Carlos Mendes' },
  ruth: { accountId: 'b-acc-ruth', displayName: 'Ruth Adler' },
  kenji: { accountId: 'b-acc-kenji', displayName: 'Kenji Watanabe' },
};
const P = people;

const s02Body = (taglineItem) =>
  doc(
    h(1, 'Creative brief – tagline & messaging'),
    panel('note', p('Owner: Aisha. Draft for the agency, please comment by Friday.')),
    h(2, 'Who we are talking to'),
    p(
      'Urban 25–40s who care about coffee and tea more than they care about kitchen gadgets. They already own a kettle; ',
      'our job is to make them feel their current one is ruining their pour-over. Tone: warm, a bit nerdy, never preachy about energy saving ',
      '(even though the kettle does save energy, that is a supporting point, not the headline).',
    ),
    h(2, 'Tagline'),
    p('We tested four lines with 600 people through the panel tool. Results are in the attached deck, quick version below.'),
    ul('"Boil less. Taste more." – 41% first preference', '"The last kettle you\'ll love" – 24%', '"Precision for every cup" – 19%', '"Hot water, finally done right" – 16%'),
    decisions(taglineItem, { id: 'b-s02-voice', state: 'UNDECIDED', text: 'Use a celebrity voice-over for the launch film?' }),
    h(2, 'Things we won\'t do'),
    p(
      'Legal reviewed the first concepts. We will not run comparative ads that name competitors, because legal says the claims need independent lab data we don\'t have. ',
      'Generic "ordinary kettles" comparisons are fine.',
    ),
    p('Also: we agreed to disagree on whether teal is a colour or a lifestyle. Aisha says lifestyle.'),
    h(2, 'Mandatories'),
    ul('Logo lock-up from the brand book v4', 'Energy claim footnote on every asset that mentions energy', 'Product shots from the July shoot only'),
  );

const j08Body = (sentence) =>
  doc(
    p('Synced with web team, they can have the page ready in 3 days once copy is final.'),
    p(sentence),
    p(mention('Kenji Watanabe'), ' can you check the form copy with Ruth? The privacy text needs her eye.'),
  );

export const sources = [
  // ---------------------------------------------------------------- S01
  {
    key: 'B-S01',
    version: 1,
    type: 'confluence-page',
    id: '772001',
    title: 'Launch kickoff – 4 Aug',
    spaceKey: 'BREW',
    author: P.jonas,
    date: '2026-08-04T14:00:00.000Z',
    adf: doc(
      h(1, 'Brewly launch kickoff – 4 Aug'),
      p('Present: Maya, Jonas, Aisha, Carlos, Ruth, Kenji, plus Lukas from sales for the pricing bit. Notes: Jonas.'),
      p(
        'First proper kickoff after the product team finally handed over the samples – everyone got to take one home, ',
        'Carlos already managed to descale his wrong. Mood good, timeline tight.',
      ),
      h(2, 'Timing'),
      p(
        'Kenji showed the category data: kitchen appliance searches start climbing late September and peak before the holidays. ',
        'HomeHaus prints their autumn catalogue in early October and wants a date by end of August.',
      ),
      decisions({
        id: 'b-s01-date',
        state: 'DECIDED',
        text: 'Launch date is Thursday 15 October (Maya signed off) because it lines up with the autumn buying season and the HomeHaus catalogue.',
      }),
      p(
        'Context: last year\'s team decided to launch the blender on Black Friday, which buried it under every discount in the country. ',
        'Nobody wants a repeat.',
      ),
      h(2, 'Pricing'),
      p(
        'Lukas walked through margin. Main competitor sits at €149. After a lot of spreadsheet gymnastics we agreed to price the kettle at €129 at launch because it undercuts the main competitor by €20 without going below our margin floor.',
      ),
      h(2, 'Channels (first pass)'),
      p(
        'Carlos floated a TV spot again; way out of budget, nobody pushed for it. Digital first, creators, retail. ',
        'Have we agreed to a launch event or is it digital only? Maya wants to think about it.',
      ),
      h(2, 'Next'),
      tasks({ text: 'Aisha – creative brief draft' }, { text: 'Carlos – paid social options on BREW-12' }, { text: 'Jonas – book weekly sync' }),
    ),
  },
  // ---------------------------------------------------------------- J01
  {
    key: 'B-J01',
    version: 1,
    type: 'jira-comment',
    id: '20101',
    issueKey: 'BREW-12',
    author: P.carlos,
    date: '2026-08-06T10:30:00.000Z',
    adf: doc(
      p('Paid social options, rough numbers from the last two campaigns:'),
      ul('Instagram – CPM €6.10 for 25-40 urban, great creative formats', 'TikTok – CPM €4.80, younger skew but the coffee niche is huge there', 'Facebook – CPM €12.40 and climbing, audience skews 45+'),
      p('Should we drop Facebook entirely? Ad costs there doubled for our audience since last year. ', mention('Maya Chen'), ' your call'),
    ),
  },
  // ---------------------------------------------------------------- J02
  {
    key: 'B-J02',
    version: 1,
    type: 'jira-comment',
    id: '20102',
    issueKey: 'BREW-12',
    author: P.maya,
    date: '2026-08-10T08:15:00.000Z',
    adf: doc(
      p('Sorry, was on leave last week.'),
      p(
        'alright, TikTok and Instagram it is for paid social, Facebook is out – the CPMs for under-35s are half and that\'s where the coffee crowd lives. ',
        'Carlos please move the Facebook budget line into creator boosts.',
      ),
    ),
  },
  // ---------------------------------------------------------------- S02 v1
  {
    key: 'B-S02',
    version: 1,
    type: 'confluence-page',
    id: '772040',
    title: 'Creative brief – tagline & messaging',
    spaceKey: 'BREW',
    author: P.aisha,
    date: '2026-08-18T11:00:00.000Z',
    adf: s02Body({ id: 'b-s02-tag', state: 'DECIDED', text: 'Campaign tagline is "Boil less. Taste more."' }),
  },
  // ---------------------------------------------------------------- J03
  {
    key: 'B-J03',
    version: 1,
    type: 'jira-comment',
    id: '20130',
    issueKey: 'BREW-20',
    author: P.aisha,
    date: '2026-08-20T15:45:00.000Z',
    adf: doc(
      p('Creator plan update after talking to the two agencies:'),
      p('Decision: no creator gets paid more than €2,000 per post, since we\'d rather have 30 micro creators than 3 big names.'),
      p('The agencies were not thrilled lol but they have enough people in the 20k-150k range.'),
    ),
  },
  // ---------------------------------------------------------------- S03
  {
    key: 'B-S03',
    version: 1,
    type: 'confluence-page',
    id: '772066',
    title: 'Agency selection – launch film',
    spaceKey: 'BREW',
    author: P.kenji,
    date: '2026-08-25T13:20:00.000Z',
    adf: doc(
      h(1, 'Agency selection – launch film'),
      p('Three studios pitched last week. Scores below are the average of Maya, Aisha and me (1-5).'),
      ul('Studio Nord – creative 4.3, quote €38k, can deliver final cut by 20 Sep', 'Brightwater Films – creative 4.6, quote €61k, earliest delivery 5 Oct', 'Kaleido – creative 3.4, quote €29k, but their reel is mostly cars'),
      p(
        'Brightwater was everyone\'s favourite creatively but 5 Oct is too close to launch for retailer screens and the extra €23k would come out of creator budget. ',
        'Going with Studio Nord for the launch film – lowest serious quote and they can deliver the final cut by 20 Sep.',
      ),
      p('Suggestion (not agreed to yet): ask Studio Nord for a second, vertical cut for TikTok. Carlos to check if it fits the budget.'),
      p(em('PO raised on 26 Aug.')),
    ),
  },
  // ---------------------------------------------------------------- J04
  {
    key: 'B-J04',
    version: 1,
    type: 'jira-comment',
    id: '20141',
    issueKey: 'BREW-25',
    author: P.jonas,
    date: '2026-08-27T09:00:00.000Z',
    adf: doc(
      p('Launch email sequence: welcome, launch day, 7-day follow up.'),
      p('We\'ve decided to use HubSpot for the launch emails since the CRM data is already there and sales can see opens.'),
      p('Templates go to Aisha for copy next week.'),
    ),
  },
  // ---------------------------------------------------------------- J05
  {
    key: 'B-J05',
    version: 1,
    type: 'jira-comment',
    id: '20150',
    issueKey: 'BREW-20',
    author: P.carlos,
    date: '2026-08-28T16:10:00.000Z',
    adf: doc(
      p('Love the micro creator approach. One worry: last time a creator posted about a competitor\'s recall in the same week and it got awkward.'),
      p('Proposal: let\'s agree to a list of creators that Ruth pre-approves before any contract goes out. Thoughts?'),
    ),
  },
  // ---------------------------------------------------------------- S02 v2 (rationale added)
  {
    key: 'B-S02',
    version: 2,
    type: 'confluence-page',
    id: '772040',
    title: 'Creative brief – tagline & messaging',
    spaceKey: 'BREW',
    author: P.aisha,
    date: '2026-09-01T10:05:00.000Z',
    adf: s02Body({
      id: 'b-s02-tag',
      state: 'DECIDED',
      text: 'Campaign tagline is "Boil less. Taste more." because it scored highest in the consumer test with 41% first preference.',
    }),
  },
  // ---------------------------------------------------------------- J06
  {
    key: 'B-J06',
    version: 1,
    type: 'jira-comment',
    id: '20162',
    issueKey: 'BREW-31',
    author: P.ruth,
    date: '2026-09-02T11:25:00.000Z',
    adf: doc(p('Press embargo: do we agree to lift it at 6am so the breakfast TV shows can use it? Two of them asked.')),
  },
  // ---------------------------------------------------------------- J07
  {
    key: 'B-J07',
    version: 1,
    type: 'jira-comment',
    id: '20168',
    issueKey: 'BREW-31',
    author: P.kenji,
    date: '2026-09-04T09:40:00.000Z',
    adf: doc(
      p(
        'fine, embargo lifts at 9:00 CET on launch day then – 6am is too early for the German trade press and they asked nicely. ',
        'Breakfast TV can get a heads-up call the day before.',
      ),
    ),
  },
  // ---------------------------------------------------------------- S04
  {
    key: 'B-S04',
    version: 1,
    type: 'confluence-page',
    id: '772101',
    title: 'Channel plan v3',
    spaceKey: 'BREW',
    author: P.carlos,
    date: '2026-09-08T12:00:00.000Z',
    adf: doc(
      h(1, 'Channel plan v3'),
      p('v3 after the budget review. Changes from v2 are in bold. Total working media: €240k.'),
      h(2, 'Markets'),
      decisions({
        id: 'b-s04-mkts',
        state: 'DECIDED',
        text: 'Launch markets are Germany and Austria only; Switzerland waits until 2027 because CHF pricing and the Swiss distributor contract aren\'t ready.',
      }),
      h(2, 'Retail'),
      p(
        'Big news from Kenji\'s meetings. HomeHaus offered end-cap displays in 180 stores if they get six weeks of exclusivity. ',
        'Retail partner for launch is HomeHaus only – Kitchenly and the marketplaces wait until January, the end-caps are worth more than the extra reach.',
      ),
      h(2, 'Paid split'),
      ul([strong('Instagram 45%')], [strong('TikTok 35%')], 'Search 15%', 'Retail media 5%'),
      p('We haven\'t decided whether to boost YouTube pre-roll – depends on how the film turns out.'),
    ),
  },
  // ---------------------------------------------------------------- J08 v1
  {
    key: 'B-J08',
    version: 1,
    type: 'jira-comment',
    id: '20180',
    issueKey: 'BREW-40',
    author: P.aisha,
    date: '2026-09-10T14:00:00.000Z',
    adf: j08Body('Decision: the landing page goes live one week before launch with a waitlist form.'),
  },
  // ---------------------------------------------------------------- J09
  {
    key: 'B-J09',
    version: 1,
    type: 'jira-comment',
    id: '20188',
    issueKey: 'BREW-12',
    author: P.carlos,
    date: '2026-09-14T10:00:00.000Z',
    adf: doc(p('Reminder: we agreed to cap paid social at 40% of the media budget back in the annual plan, so the new split (80% social) needs Maya\'s sign-off as an exception.')),
  },
  // ---------------------------------------------------------------- S05
  {
    key: 'B-S05',
    version: 1,
    type: 'confluence-page',
    id: '772130',
    title: 'Press & PR plan',
    spaceKey: 'BREW',
    author: P.ruth,
    date: '2026-09-15T09:30:00.000Z',
    adf: doc(
      h(1, 'Press & PR plan'),
      p('Working draft. Embargo details are on BREW-31.'),
      h(2, 'Targets'),
      ol('Coffee & lifestyle press (12 titles)', 'German tech press (6 titles)', 'Regional morning shows (2)'),
      p(strong('Decision pending: '), 'whether journalists get a review unit to keep or a loan unit. Finance has opinions.'),
      h(2, 'Press kit'),
      ul('Fact sheet (Kenji)', 'Hero photos – teal and graphite', 'Founder quote – still being written, sorry'),
      tasks({ text: 'Ruth – decide on the press list cut-off by 22 Sep' }, { text: 'Kenji – fact sheet v2' }),
    ),
  },
  // ---------------------------------------------------------------- J08 v2 (reason + issue added)
  {
    key: 'B-J08',
    version: 2,
    type: 'jira-comment',
    id: '20180',
    issueKey: 'BREW-40',
    author: P.aisha,
    date: '2026-09-17T08:50:00.000Z',
    adf: j08Body(
      'Decision: the landing page goes live one week before launch with a waitlist form, because HomeHaus wants sign-up numbers for the reorder forecast (see BREW-44).',
    ),
  },
  // ---------------------------------------------------------------- J10 (reverses J04)
  {
    key: 'B-J10',
    version: 1,
    type: 'jira-comment',
    id: '20201',
    issueKey: 'BREW-25',
    author: P.jonas,
    date: '2026-09-22T13:35:00.000Z',
    adf: doc(
      p('Ugh. HubSpot\'s marketing tier would cost us an extra €800/month at our contact volume, nobody had checked the pricing page since the contact list grew.'),
      p('After a quick call with Maya we decided to send the launch emails from Brevo instead of HubSpot, because it\'s a tenth of the price and the templates port over. Sales can still see opens via the sync.'),
    ),
  },
  // ---------------------------------------------------------------- J11
  {
    key: 'B-J11',
    version: 1,
    type: 'jira-comment',
    id: '20210',
    issueKey: 'BREW-50',
    author: P.maya,
    date: '2026-09-25T17:00:00.000Z',
    adf: doc(p('Got a quote for the rooftop venue. To be clear: we haven\'t decided yet whether there\'s a physical launch event at all, it depends on stock and on the creator budget.')),
  },
  // ---------------------------------------------------------------- S06
  {
    key: 'B-S06',
    version: 1,
    type: 'confluence-page',
    id: '772160',
    title: 'Weekly campaign sync – 29 Sep',
    spaceKey: 'BREW',
    author: P.jonas,
    date: '2026-09-29T15:00:00.000Z',
    adf: doc(
      h(1, 'Weekly campaign sync – 29 Sep'),
      p('Short one, half the team at the trade fair. Kenji dialled in from the train, so apologies for the gaps.'),
      h(2, 'Status'),
      ul('Film: Studio Nord delivered the rough cut, looks great, colour grade this week', 'Creators: 27 signed, 3 in contract', 'Landing page: copy final, waitlist form under privacy review', 'Production: ⚠ second batch delayed, Kenji chasing the factory'),
      h(2, 'Budget'),
      p(
        'Carlos showed the pacing. If we had agreed to the TV spot back in August we\'d have nothing left for creators right now, so, good call everyone. ',
        'Underspend on search, will move €5k to TikTok.',
      ),
      h(2, 'Risks'),
      p('Production delay is the big one. If the second batch slips more than a week we may have to talk about the date. Maya wants options by Friday.'),
    ),
  },
  // ---------------------------------------------------------------- S07 (reverses S01 date)
  {
    key: 'B-S07',
    version: 1,
    type: 'confluence-page',
    id: '772188',
    title: 'Launch date change – 6 Oct',
    spaceKey: 'BREW',
    author: P.maya,
    date: '2026-10-06T10:00:00.000Z',
    adf: doc(
      h(1, 'Launch date change'),
      panel('warning', p('Please read before talking to any partner or journalist this week.')),
      p(
        'The factory confirmed the second production batch is two weeks late. Without it we\'d have stock for roughly half of the HomeHaus stores, ',
        'and an empty end-cap is worse than no end-cap.',
      ),
      decisions({
        id: 'b-s07-date',
        state: 'DECIDED',
        text: "Launch date moves to Thursday 29 October, replacing 15 October, because the second production batch is two weeks late and we won't launch without stock in HomeHaus stores.",
      }),
      p(
        'The retailer email last month said "we agreed to 15 October" – that was before the delay, Kenji has already sent them the new date. ',
        'Embargo time stays the same, just on the new day.',
      ),
      h(2, 'What needs to move'),
      ul('Creator posting calendar (Aisha)', 'Paid flighting (Carlos)', 'Press embargo date (Ruth)', 'Landing page go-live (web team)'),
    ),
  },
  // ---------------------------------------------------------------- J12
  {
    key: 'B-J12',
    version: 1,
    type: 'jira-comment',
    id: '20230',
    issueKey: 'BREW-31',
    author: P.ruth,
    date: '2026-10-07T09:20:00.000Z',
    adf: doc(p('Press kit v2 uploaded with the new date, photos are the new teal ones. Embargo notice resent to all 20 contacts.')),
  },
  // ---------------------------------------------------------------- J13
  {
    key: 'B-J13',
    version: 1,
    type: 'jira-comment',
    id: '20241',
    issueKey: 'BREW-12',
    author: P.carlos,
    date: '2026-10-08T11:05:00.000Z',
    adf: doc(p('Fun fact for the retro: if we had decided to keep Facebook we\'d be paying roughly twice the CPM right now, their auction went crazy this month.')),
  },
  // ---------------------------------------------------------------- S08
  {
    key: 'B-S08',
    version: 1,
    type: 'confluence-page',
    id: '772210',
    title: 'Post-launch measurement plan',
    spaceKey: 'BREW',
    author: P.kenji,
    date: '2026-10-20T14:30:00.000Z',
    adf: doc(
      h(1, 'Post-launch measurement plan'),
      p('What we will report in the first 6 weeks after launch, and who owns which number.'),
      h(2, 'KPIs'),
      ul('Sell-out at HomeHaus (weekly, from their portal)', 'Waitlist → purchase conversion', 'Creator content reach and saves', 'Branded search volume'),
      p('We haven\'t agreed on the attribution model yet – last-click undersells creators, Carlos is testing a data-driven model.'),
      decisions({ id: 'b-s08-ref', state: 'UNDECIDED', text: 'Run a referral programme in November?' }),
    ),
  },
  // ---------------------------------------------------------------- J14
  {
    key: 'B-J14',
    version: 1,
    type: 'jira-comment',
    id: '20255',
    issueKey: 'BREW-40',
    author: P.aisha,
    date: '2026-10-22T18:30:00.000Z',
    adf: doc(p('Waitlist page is live, 4,180 sign-ups in the first two days 🎉 HomeHaus asked for a daily export, set that up.')),
  },
  // ---------------------------------------------------------------- J15
  {
    key: 'B-J15',
    version: 1,
    type: 'jira-comment',
    id: '20270',
    issueKey: 'BREW-20',
    author: P.kenji,
    date: '2026-10-30T19:00:00.000Z',
    adf: doc(p('Launch day recap: creators posted 34 pieces, two went properly viral (the latte art one!). Thanks everyone, what a week.')),
  },
];

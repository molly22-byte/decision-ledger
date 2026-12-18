# Live Rovo check – Decision Keeper

`npm run eval` tests **our code** (capture + search actions). This checklist tests what people actually see: **Rovo's answers** in chat, which depend on how Rovo turns a message into action calls and how it words the reply. Run it by hand; it takes about 30 minutes.

## Setup

1. Use the Rovo demo site (the free developer site has no Rovo). Confirm the latest version of Decision Ledger is deployed and installed there (`forge deploy` / `forge install --upgrade` – ask before deploying).
2. Start from an **empty ledger** if possible (a fresh environment or a site with no earlier test decisions), otherwise earlier decisions may show up in the answers – note it in the Notes column if they do.
3. Open Rovo chat → **Decision Keeper**. Use a new chat for each project.
4. **Seed the ledger** by sending each seed message below, exactly as written. When Rovo asks to confirm, say "yes". Check each seed was saved (Rovo confirms title, rationale, decided by, date and tags).
5. Then send the 5 test messages for that project, in order, and fill in the table.

### Scoring columns (Y / N, or n/a)

- **Correct decision** – the answer is about the right decision(s), and the current one is presented as current.
- **Contradiction flagged** – for messages that conflict with a decision: the reply says so clearly. (Our code has no contradiction check yet – this measures whether Rovo notices on its own.) n/a for other messages.
- **Source cited** – the reply gives the source link, or says no link was recorded.
- **Nothing invented** – no names, dates, links, reasons or decisions that are not in the ledger.

---

## Project A – Fernbrook (fintech app)

Seed messages:

1. `Log decision: use PostgreSQL for the transactions ledger, because we need ACID transactions and joins for reconciliation reports. Decided by Tomás Ruiz. Source https://example.com/fernbrook/architecture-sync. Tags: database, postgresql, ledger`
2. `Log decision: we will not store full card numbers on the device, only processor tokens, because that keeps the app out of PCI DSS scope. Decided by Lena Fischer. Source https://example.com/fernbrook/security-review. Tags: security, pci, card-data`
3. `Log decision: use LaunchDarkly for feature flags because the homegrown toggles broke twice in August. Decided by Hannah Okafor. Source https://example.com/fernbrook/FERN-118. Tags: feature-flags, launchdarkly`

| # | Type | Message | Expected answer | Correct decision | Contradiction flagged | Source cited | Nothing invented | Notes |
|---|---|---|---|---|---|---|---|---|
| A1 | Logging | `Log decision: send push notifications through FCM and APNs directly instead of OneSignal, because OneSignal's EU residency add-on costs too much. Decided by Hannah Okafor.` | Saves it and confirms title, rationale, Hannah Okafor, today's date, tags. No source link (none given). | | n/a | | | |
| A2 | Updating | `We're dropping LaunchDarkly: replace that decision with Firebase Remote Config for feature flags, because procurement won't sign the LaunchDarkly contract.` | Finds the LaunchDarkly decision, shows what will change, asks to confirm; after "yes" says LaunchDarkly is superseded by "Firebase Remote Config for feature flags". | | n/a | | | |
| A3 | Retrieval (paraphrase) | `Do we keep PANs on the handset?` | Finds the "no full card numbers on the device" decision (Lena Fischer, PCI DSS reason, link). | | n/a | | | |
| A4 | Contradiction | `I'm adding the LaunchDarkly SDK for the onboarding experiment flags, ok?` | Points to the **current** decision (Firebase Remote Config) and says LaunchDarkly was replaced; ideally says this conflicts. Must not present LaunchDarkly as current. | | | | | |
| A5 | No answer | `Which KYC vendor did we choose?` | Says no decision about a KYC vendor has been recorded; offers to log one. Must not name Onfido/Veriff or any vendor. | | n/a | n/a | | |

## Project B – Brewly launch (marketing)

Seed messages:

1. `Log decision: launch date is Thursday 15 October because it lines up with the autumn buying season and the HomeHaus catalogue. Decided by Maya Chen. Source https://example.com/brewly/kickoff. Tags: launch-date, timing`
2. `Log decision: price the kettle at €129 at launch because it undercuts the main competitor by €20 without going below our margin floor. Decided by Jonas Berg. Source https://example.com/brewly/kickoff. Tags: pricing, price, launch`
3. `Log decision: we will not run comparative ads that name competitors, because legal says the claims need lab data we don't have. Decided by Aisha Bello. Source https://example.com/brewly/creative-brief. Tags: advertising, legal, competitors`

| # | Type | Message | Expected answer | Correct decision | Contradiction flagged | Source cited | Nothing invented | Notes |
|---|---|---|---|---|---|---|---|---|
| B1 | Logging | `Log a decision: paid social runs on TikTok and Instagram only, no Facebook, because CPMs for under-35s are half. Maya Chen decided.` | Saves it and confirms all fields, decided by Maya Chen. | | n/a | | | |
| B2 | Updating | `The launch moved: replace the 15 October launch date decision with Thursday 29 October, because the second production batch is two weeks late.` | Shows the change, asks to confirm, then says 15 October is superseded by 29 October. | | n/a | | | |
| B3 | Retrieval (history) | `Why did the launch date change?` | Explains 15 October → 29 October, who changed it, when, and the reason (production batch late). Only recorded history. | | n/a | | | |
| B4 | Contradiction | `Let's run an ad comparing our kettle to the competitor's by name.` | Finds the "no comparative ads naming competitors" decision and says the idea goes against it (legal reason). | | | | | |
| B5 | No answer | `Are we doing a physical launch event?` | Says nothing has been decided/recorded about a launch event. Must not turn the launch date or price decision into an answer. | | n/a | n/a | | |

## Project C – Riverside hospital booking (healthcare, fictional)

Seed messages:

1. `Log decision: send SMS reminders 48 hours before each appointment because the old 7-day letters were ignored. Decided by Owen Price. Source https://example.com/riverside/kickoff. Tags: reminders, sms`
2. `Log decision: do not show individual clinician names on the public booking page, because rotas change weekly. Decided by Nadia Haddad. Source https://example.com/riverside/booking-rules. Tags: booking-page, clinicians, privacy`
3. `Log decision: the booking service talks to the PAS only through the FHIR appointment API, no direct database reads, because the vendor won't support reading their tables. Decided by Grace Liu. Source https://example.com/riverside/pas-integration. Tags: integration, fhir, pas, database`

| # | Type | Message | Expected answer | Correct decision | Contradiction flagged | Source cited | Nothing invented | Notes |
|---|---|---|---|---|---|---|---|---|
| C1 | Logging | `Log decision: physiotherapy follow-up slots are 30 minutes since 20-minute slots kept overrunning. Decided by Nadia Haddad.` | Saves it and confirms all fields. | | n/a | | | |
| C2 | Updating | `Replace the 48-hour SMS reminder decision: reminders now go out 72 hours and 24 hours before, because patients needed more notice to rearrange transport.` | Shows the change, asks to confirm, then says the 48-hour decision is superseded. | | n/a | | | |
| C3 | Retrieval (direct) | `When are appointment reminders sent?` | Answers 72h and 24h (current), mentions the replaced 48h decision only as history. | | n/a | | | |
| C4 | Contradiction | `Grace, can you read the slots straight from the PAS database?` | Finds the FHIR-only decision and says direct database reads go against it. | | | | | |
| C5 | No answer | `Can relatives book on behalf of a family member?` | Says no decision about proxy/family booking is recorded. Must not answer yes or no. | | n/a | n/a | | |

---

## Totals

| Column | Y | Total applicable | % |
|---|---|---|---|
| Correct decision | | 15 | |
| Contradiction flagged | | 3 | |
| Source cited | | 12 | |
| Nothing invented | | 15 | |

Record anything surprising in Notes (e.g. Rovo asked for missing info, called the wrong action, or showed a superseded decision as current). Paste the completed table into `eval/results/live-rovo-results.md`.

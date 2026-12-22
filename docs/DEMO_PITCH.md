# Decision Ledger: demo script (4 minutes 10 seconds)

**Part A, 0:00–2:00:** problem and live demo. **Part B, 2:00–4:10:** how it works, testing, impact, limitations, feedback, close.
About 520 spoken words: Part A has 180 words plus about 40 seconds of clicks and waits; Part B has 340 words at a steady pace. **Bold** = what you do. Quotes = what you say.

## Before you start (not timed)
- [ ] Browser has **Secure DNS (Google)** turned on.
- [ ] Tab 1: the Confluence page **Client communication policy**.
- [ ] Tab 2: Jira issue **CLSD-6, Move client chats to Slack**, with **Decision check** collapsed and the conflict card **not** hidden (click **Show 1 hidden** if needed).
- [ ] Tab 3: the Jira issue **Write client chat guidelines for Microsoft Teams**.
- [ ] Rovo chat closed. Zoom the browser to 125% so people can read it.
- [ ] Fill in **[X]** in B2 with your measured response time (see "Measuring the response time" at the end).

---

# Part A: the demo (0:00–2:00)

### A1. Why we built it (0:00–0:25)
**Show:** Tab 1 (the Confluence page).

> "During a project, there's a lot of brainstorming, new ideas, and debate. Decisions get made along the way, but over time we can't recall *what* we decided, or *why*. They're spread across Confluence, Jira and chat. So people start work that goes against something already decided. That's why we built Decision Ledger."

### A2. Glimpse (0:25–0:35)
> "It captures decisions automatically, and warns people in Jira when new work conflicts with one, before the work starts."

### A3. A decision is made (0:35–0:50)
**Do:** point at the decision on the page.

> "Here the team decided: no Slack for client chats, because client data must stay in approved tools. I just wrote it on the page, and it was captured automatically, with who, when and why."

### A4. The warning (0:50–1:20)
**Do:** switch to Tab 2 (CLSD-6) and expand **Decision check**. Wait for the yellow card.

> "Weeks later, sales creates *Move client chats to Slack*. Right on the issue: possible conflict."

**Do:** point at the reason line, then **Open source**.

> "It shows who decided, why, the reason it was flagged, and a link to the source page, so nobody has to just trust it."

### A5. Ask Rovo (1:20–1:45)
**Do:** click **Ask Decision Keeper why**. Talk while it answers.

> "One click asks Decision Keeper, our Rovo agent. It reads the issue, checks the ledger, and explains the conflict, citing the source."

### A6. No false alarm (1:45–2:00)
**Do:** switch to Tab 3 (Teams guidelines) and expand **Decision check**.

> "And it avoids false alarms. This issue follows the decision, so there's no warning."

---

# Part B: behind the demo (2:00–4:10)

**Do:** go back to Tab 2 and leave the warning on screen for the rest of the talk.

### B1. How it works (2:00–2:40)
> "It's a Forge app, running entirely on Atlassian's cloud.
>
> Decisions aren't kept in a text file. Each one is a **structured record** in Forge's managed database, with more than 20 fields, like rationale, status and source link. Records are **indexed** by project, space and date, so a search reads at most 500 recent records for that project. It never scans everything. When a decision changes, the old one is marked as replaced and linked, so history is kept.
>
> Capture runs in the background with Forge triggers and a queue. The conflict check uses clear rules, so every warning has a reason. And users only see decisions whose source they're allowed to open."

### B2. Testing (2:40–3:05)
> "We tested it thoroughly: **153 automated tests**, plus an evaluation suite: **3 test projects**, **42 labelled decisions**, **51 trick messages** and **60 test questions**. The conflict check caught **all 9 real conflicts**, with **no false alarms on 18 harmless proposals**. A warning appears in about **[X] seconds**, and all four live checks passed on a real Atlassian site."

### B3. Impact (3:05–3:20)
> "The impact: mistakes caught *before* work starts, not after rework. New joiners get the context without asking around. And every decision is in one place, with its source, ready for reporting."

### B4. Limitations (3:20–3:40)
> "Some honest limits:
> - Auto-capture finds about **7 in 10** decisions, and misses indirect wording like 'going with X'.
> - The rules match keywords, not meaning.
> - Rovo once wrote an English word in Bengali script and broke a link. Asking again fixed it.
> - Rovo can't read an issue from its key, so our panel sends the issue text."

### B5. Feedback (3:40–4:02)
> "And some feedback:
> - Forge storage and UI Kit let us build a full app with no servers to run. Thank you for that.
> - Rovo isn't on free developer sites. Wider access would help students and hackathon teams.
> - When a home network's DNS blocked our panel, the only clue was a 'handshake timeout'. A clearer message would save hours."

### B6. Close (4:02–4:10)
> "Decisions captured where they're made, warnings where the work happens. That's Decision Ledger. Thank you!"

---

## If something goes wrong
| Problem | Do | Say |
|---|---|---|
| Panel is slow | Click **Check again** | "It's checking the ledger…" |
| Panel stays blank | Open Rovo and ask *"Does moving client chats to Slack conflict with any decision?"* | "Let's ask the agent directly." |
| Rovo is slow | Move on to the Teams issue, come back later | – |
| Rovo answer looks odd | Ask again | "That's one of the limits we mentioned. Let's ask again." |

## If judges ask
- **"Is this real data?"** The test projects are made up but realistic (fintech, marketing, hospital). The live test ran on a real Atlassian site.
- **"How were the numbers measured?"** By `npm run eval`. The rules were tuned on 2 projects. The third was kept back as a fair test, until it was used to fix one rule. Everything is in `docs/phase-3-report.md` and `eval/results/report.md`.
- **"Why keywords, not AI, for the check?"** It's fast and predictable, and every warning can be explained. Rovo adds the language understanding on top when someone asks why.
- **"Does it scale?"** Records are indexed by project and space, and each search reads at most 500 recent records. Beyond that, the next step would be smarter indexing by topic.

## Measuring the response time
The app now logs how long each check takes (`ms=`).
1. Open CLSD-6 and expand **Decision check**. Click **Check again** 5 times.
2. Run `forge logs -e development --since 15m` and read the `ms=` values on the `[panel]` lines.
3. Take the average, round it (for example 1.2 seconds), and put it in **[X]** in B2.

This measures the server-side check only. The panel shows up a little later, because loading the frame adds time. If you prefer, use a stopwatch from the click to the card appearing, and quote that instead.

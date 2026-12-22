# Decision Ledger: demo script (about 4 minutes)

Order: **Why we built it → Glimpse → Live demo → How it works → Testing → Impact → Limitations → Feedback → Close.**
About 610 spoken words: roughly 4 minutes of talking plus 30 seconds of clicks, so about 4 minutes 30 seconds in total. **Bold** = what you do. Quotes = what you say.

## Before you start (not timed)
- [ ] Browser has **Secure DNS (Google)** turned on.
- [ ] Tab 1: the Confluence page **Client communication policy**.
- [ ] Tab 2: Jira issue **CLSD-6, Move client chats to Slack**, with **Decision check** collapsed and the conflict card **not** hidden (click **Show 1 hidden** if needed).
- [ ] Tab 3: the Jira issue **Write client chat guidelines for Microsoft Teams**.
- [ ] Rovo chat closed. Zoom the browser to 125% so people can read it.
- [ ] Fill in **[X]** in section 5 with your measured response time (see "Measuring the response time" at the end).

---

### 1. Why we built it (0:00–0:30)
**Show:** Tab 1 (the Confluence page).

> "During a project, there's a lot of brainstorming, new ideas, and debate within the team. Ideas go back and forth, and decisions get made along the way. But over time, we often can't recall *what* we decided, or *why*.
>
> And decisions are spread across Confluence, Jira and chat, so collecting them for a report takes time. When someone can't find a decision, they may start work that goes against it. That's why we built Decision Ledger."

### 2. A glimpse of the solution (0:30–0:45)
> "Decision Ledger captures decisions automatically from Confluence and Jira. When new work conflicts with one, it warns people inside Jira, before the work starts."

### 3. Live demo (0:45–2:05)
**Do:** point at the decision on the page.

> "Here the team decided: no Slack for client chats, because client data must stay in approved tools. I just wrote it on the page, and it was captured automatically, with who, when and why."

**Do:** switch to Tab 2 (CLSD-6) and expand **Decision check**. Wait for the yellow card.

> "Weeks later, someone in sales creates *Move client chats to Slack*. Right on the issue, it warns: possible conflict. It shows who decided, why, the reason it was flagged, and a link to the source page."

**Do:** click **Ask Decision Keeper why**. Talk while it answers.

> "One click asks Decision Keeper, our Rovo agent. It explains the conflict in plain words and cites the source."

**Do:** switch to Tab 3 (Teams guidelines) and expand **Decision check**.

> "And it avoids false alarms. This issue is on the same topic, but it follows the decision, so there's no warning."

### 4. How it works (2:05–2:45)
**Do:** go back to Tab 2 (leave the warning on screen).

> "It's a Forge app, running entirely on Atlassian's cloud.
>
> Decisions aren't kept in a text file. Each one is a **structured record** in Forge's managed database, with more than 20 fields: title, rationale, who, when, status, source link, tags. Records are **indexed** by project, space and date, so a search reads at most 500 recent records for that project. It never scans everything. When a decision changes, the old one is marked as replaced and linked, so history is kept.
>
> Capture runs in the background with Forge triggers and a queue. The conflict check uses clear rules, so every warning has a reason. And users only see decisions whose source they're allowed to open."

### 5. Testing (2:45–3:10)
> "We tested it thoroughly: **153 automated tests**, plus an evaluation suite with **3 test projects**, **42 labelled decisions**, **51 trick messages** and **60 test questions**. The conflict check caught **all 9 real conflicts**, with **no false alarms on 18 harmless proposals**. A warning appears in about **[X] seconds**, and all four live checks passed on a real Atlassian site."

### 6. Impact (3:10–3:25)
> "The impact: mistakes caught *before* work starts, not after rework. New joiners get the context without asking around. And every decision is in one place, with its source."

### 7. Limitations (3:25–3:50)
> "Some honest limits:
> - Auto-capture finds about **7 in 10** decisions, and misses indirect wording like 'going with X'.
> - The rules match keywords, not meaning.
> - Rovo once wrote an English word in Bengali script and broke a link. Asking again fixed it.
> - Rovo can't read a Jira issue from its key, so our panel sends the issue text along with the question."

### 8. Feedback (3:50–4:20)
> "And some feedback:
> - Forge storage and UI Kit let us build a full app with no servers to run. Thank you for that.
> - Rovo isn't on free developer sites. Wider access would help students and hackathon teams.
> - On one home network, our panel stayed blank because the provider's DNS blocked Forge's content domain. The only clue was a 'handshake timeout' in the browser console. A clearer message would save hours.
> - And a Rovo agent opened from a Jira panel could get the issue context automatically."

### 9. Close (4:20–4:30)
> "Decisions captured where they're made, warnings where the work happens. That's Decision Ledger. Thank you. We'd love your questions and feedback."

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
3. Take the average, round it (for example 1.2 seconds), and put it in **[X]** in section 5.

This measures the server-side check only. The panel shows up a little later, because loading the frame adds time. If you prefer, use a stopwatch from the click to the card appearing, and quote that instead.

# Decision Ledger: demo script (about 4 minutes)

Order: **Why we built it → Glimpse → Live demo → How it works → Testing → Impact → Limitations → Feedback → Close.**
About 560 spoken words, roughly 4 minutes of talking plus 30 seconds of clicks. Stays under 5 minutes. **Bold** = what you do. Quotes = what you say.

## Before you start (not timed)
- [ ] Browser has **Secure DNS (Google)** turned on.
- [ ] Tab 1: the Confluence page **Client communication policy**.
- [ ] Tab 2: Jira issue **CLSD-6, Move client chats to Slack**, with **Decision check** collapsed and the conflict card **not** hidden (click **Show 1 hidden** if needed).
- [ ] Tab 3: the Jira issue **Write client chat guidelines for Microsoft Teams**.
- [ ] Rovo chat closed. Zoom the browser to 125% so people can read it.
- [ ] Fill in **[X]** in section 5 with your measured response time (see "Measuring the response time" at the end).

---

### 1. Why we built it (0:00–0:35)
**Show:** Tab 1 (the Confluence page).

> "During a project, a lot happens: brainstorming, new ideas, and debates between different ideas within the team. Ideas go back and forth, and decisions get made along the way. But over time, we often can't recall *what* we decided, or *why*.
>
> On top of that, decisions are spread across different tools: Confluence pages, Jira comments, chat. Finding and collecting them, for a report or for a new team member, takes a lot of time. And when someone can't find a decision, they may start work that goes against it. That's what motivated us to build Decision Ledger."

### 2. A glimpse of the solution (0:35–0:50)
> "Decision Ledger keeps a record of your team's decisions. It captures decisions automatically from Confluence and Jira, and when new work conflicts with one, it warns people right inside Jira, before the work starts."

### 3. Live demo (0:50–2:00)
**Do:** point at the decision on the page.

> "Here the team decided: no Slack for client chats, because client data must stay in approved tools. I just wrote it on the page as normal. Decision Ledger captured it automatically: what was decided, who decided it, when, and why."

**Do:** switch to Tab 2 (CLSD-6) and expand **Decision check**. Wait for the yellow card.

> "Weeks later, someone in sales creates *Move client chats to Slack*. Right on the issue, it warns: possible conflict. It shows who decided, why, the reason it was flagged, and a link to the source page."

**Do:** click **Ask Decision Keeper why**. Talk while it answers.

> "One click asks Decision Keeper, our Rovo agent. It explains the conflict in plain words and cites the source."

**Do:** switch to Tab 3 (Teams guidelines) and expand **Decision check**.

> "And it avoids false alarms. This issue is on the same topic, but it follows the decision, so there's no warning."

### 4. How it works (2:00–2:40)
**Do:** go back to Tab 2 (leave the warning on screen).

> "Under the hood, it's a Forge app, running entirely on Atlassian's cloud.
>
> Decisions are not kept in a text file. Each decision is a **structured record** in Forge's managed database. It has more than 20 fields: title, rationale, who decided, date, status, source link, tags, and more. Records are **indexed** by project, by space and by date. So a search only reads the most recent records for that project, up to 500, and ranks them by matching keywords. It never scans everything.
>
> When a decision changes, we keep its history. The old decision is marked as replaced and linked to the new one.
>
> Capture runs in the background through Forge triggers and a queue. The conflict check uses clear rules: for example, a decision rules something out, and the new work proposes it. Every result has a reason. And it only shows decisions whose source the user has permission to open."

### 5. Testing (2:40–3:05)
> "We tested it carefully. There are **153 automated tests**, and we built an evaluation suite: **3 test projects** with **42 labelled decisions**, **51 trick messages** that look like decisions but aren't, and **60 test questions**.
>
> In the conflict check, it caught **all 9 real conflicts** and raised **no false alarms on 18 harmless proposals**. A warning appears in about **[X] seconds**. We also ran a live test on a real Atlassian site, and all four checks passed."

### 6. Impact (3:05–3:25)
> "The impact: mistakes are caught *before* work starts, not after rework. New joiners get the context without asking around. Every decision is in one place, so reporting doesn't mean digging through tools. And every warning links to its source, so people can trust it."

### 7. Limitations (3:25–3:55)
> "We want to be honest about the limits.
> - Auto-capture finds about **7 out of 10** decisions. It misses indirect wording like 'going with X'.
> - The rules use keywords, not meaning, so a paraphrase can be missed.
> - On the Rovo side: once, the agent wrote an English word in Bengali script in the middle of an answer, which also broke a link. Asking again fixed it.
> - The agent can't read a Jira issue by its key, so our panel sends the issue text along with the question.
> - And on one home network, the Jira panel stayed blank because the internet provider's DNS blocked Forge's content domain."

### 8. Feedback (3:55–4:20)
> "Some feedback for the platform:
> - Forge's managed database and UI Kit let us build a full app quickly, without running any servers. Thank you for that.
> - Rovo isn't available on free developer sites. The demo site helped, but wider access would help students and hackathon teams.
> - When a panel is blocked, the only hint is a 'handshake timeout' in the browser console. A clearer message would save hours.
> - A Rovo agent opened from a Jira panel could receive the issue context automatically.
> - And the Forge CLI login silently failed on the newest Node version. A clear error would help."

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

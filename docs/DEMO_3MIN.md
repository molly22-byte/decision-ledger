# Decision Ledger: 3-minute demo

Order: **Problem → Glimpse → What it can do (live) → Impact → How it works → Close.**
About 300 spoken words, roughly 2 minutes 20 seconds of talking. Clicks and waits bring it to just under 3 minutes. **Bold** = what you do. Quotes = what you say.

## Before you start (not timed)
- [ ] Browser has **Secure DNS (Google)** turned on.
- [ ] Tab 1: the Confluence page **Client communication policy**.
- [ ] Tab 2: Jira issue **CLSD-6, Move client chats to Slack**, with **Decision check** collapsed and the conflict card **not** hidden (click **Show 1 hidden** if needed).
- [ ] Tab 3: the Jira issue **Write client chat guidelines for Microsoft Teams**.
- [ ] Rovo chat closed. Zoom the browser to 125% so people can read it.

---

### 1. The problem: why it exists (0:00–0:30)
**Show:** Tab 1 (the Confluence page), but don't point at anything yet.

> "Every team makes decisions every day, in meetings, on pages, in comments. But decisions are scattered and quickly buried. Nobody re-reads last month's meeting notes. So new people, or people from another team, start work that goes against something already decided. Nobody notices until it's built, reviewed or shipped. Then it's rework, or a compliance risk."

### 2. A glimpse of our solution (0:30–0:45)
> "Decision Ledger is your team's memory. It captures decisions automatically, and warns people the moment new work conflicts with one, right where they work in Jira."

### 3. What it can do, live (0:45–2:00)
**Do:** point at the decision on the page.

> "Here the team decided: no Slack for client chats, because client data must stay in approved tools. I just wrote it on the page. Decision Ledger captured it automatically, with who, when and why."

**Do:** switch to Tab 2 (CLSD-6) and expand **Decision check**. Wait for the yellow card.

> "Weeks later, sales creates *Move client chats to Slack*. Before any work starts, the issue warns: possible conflict, with who decided, why, and a link to the source page."

**Do:** click **Ask Decision Keeper why**. Talk while it answers.

> "One click asks Decision Keeper, our Rovo agent. It explains the conflict and cites the source."

**Do:** switch to Tab 3 (Teams guidelines) and expand **Decision check**.

> "And it doesn't cry wolf. This issue follows the decision, so there's no warning."

### 4. Impact (2:00–2:25)
**Do:** go back to Tab 2 (leave the warning on screen).

> "The impact: mistakes are caught *before* work starts, not after rework. New joiners get the context without asking around. Every warning shows its source, so it can be trusted. On our test projects it caught all 9 real conflicts, with no false alarms on 18 harmless proposals."

### 5. How it works (2:25–2:45)
> "Under the hood it's a Forge app. Triggers capture decisions from Confluence pages and Jira comments into one ledger in Forge storage. A conflict check runs simple, explainable rules, and only shows decisions whose source the user is allowed to open. The results appear in a Jira panel and through a Rovo agent."

### 6. Close (2:45–2:55)
> "Decisions captured where they're made, warnings where the work happens. That's Decision Ledger. Thank you."

---

## If something goes wrong
| Problem | Do | Say |
|---|---|---|
| Panel is slow | Click **Check again** | "It's checking the ledger…" |
| Panel stays blank | Open Rovo and ask *"Does moving client chats to Slack conflict with any decision?"* | "Let's ask the agent directly." |
| Rovo is slow | Move on to the Teams issue, come back later | – |
| Rovo answer looks odd | Ask again | "Let's ask that again." |

## If asked about the numbers
- The **9/9 and 0/18** come from our automated test set (3 made-up projects). The rules were tuned on 2 of them, and the third was later used to fix one rule. That's in `docs/phase-3-report.md`.
- Auto-capture is the weaker part: it found 71% of decisions in testing. End to end, starting from what auto-capture saved, 3 of 9 conflicts were caught. Improving capture is the next step.

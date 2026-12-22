# Decision Ledger: evaluation and Phase 3 report

_18 December 2026. Written for someone new to the project._

## 1. What Decision Ledger is

Teams make decisions all the time ("No Slack for client chats", "Release every Thursday") and then forget them. Decision Ledger is an Atlassian Forge app for Confluence and Jira that remembers those decisions and warns people when new work goes against one.

| Phase | What it does | Status |
|---|---|---|
| 1 | **Decision Keeper**, a Rovo AI agent: log, find, update and replace decisions by chatting | Done earlier |
| 2 | **Auto-capture**: reads Confluence pages and Jira comments and saves decisions it finds | Done earlier |
| Eval | A test suite that measures how well capture and search really work | Done in this round |
| 3 | **Conflict warnings**: tells you when an issue or proposal clashes with a past decision | Done in this round |

Each decision stores *what* was decided, *why*, *who* decided, *when*, a *link to the source* and a *status*:
- **active:** in force.
- **proposed:** waiting for a person to confirm it.
- **superseded:** replaced by a newer decision.
- **dismissed:** not a real decision.

## 2. How we measure quality (evaluation suite)

Before building Phase 3 we built a way to measure the app honestly (`npm run eval`, details in `eval/README.md`).

- **Three made-up projects:** A (fintech app), B (marketing launch) and C (hospital booking). Each has 8 Confluence pages, 15 Jira comments and 2 edits.
- **Hand-written answers ("labels"):**
  - 14 real decisions per project.
  - Traps that look like decisions but aren't (jokes, questions, "if we had decided…").
  - 20 test questions per project.
- **C is the held-out test.** We only tuned on A and B, so C's score shows how the app does on text it has never seen.
- **Fakes, not a real site:** the eval runs the real app code with fake Forge storage and APIs, so it runs on a laptop in seconds.
- **Baseline:** the first run is saved in `eval/results/baseline/` so later changes can be compared against it.

> The labels have not yet been checked by a second person. The data is small, so treat differences under ~10 points as noise.

## 3. What Phase 3 added

### Part 1: the `checkConflict` action
You give it a piece of text, e.g. *"Move client chats to Slack"*. It:
1. Finds related decisions using the existing keyword search. Only **active** ones count; if an old replaced decision matches, it uses the one that replaced it.
2. Labels each one:
   - **"possible conflict"**, only with clear evidence:
     - the decision rules something out ("No Slack…", "instead of LaunchDarkly", "Facebook is out") and the text proposes it;
     - the text reuses a day/date/amount the decision replaced, or picks a different one for the same topic (72 hours vs 24 hours);
     - the text matches an old decision that has since been replaced.
   - **"related"** otherwise. A related decision must share at least 2 real topic words, so a single common word like "launch" doesn't count.
3. Returns title, why, who, when, source link, the label and a one-line reason, or "no related decisions".

The labelling is simple, testable rules (`src/model/conflict.js`), not AI. Decision Keeper (Rovo) calls this action whenever someone proposes something, then judges the results in context. Its instructions say: cite the source and never invent a conflict.

### Part 2: the Jira warning panel
A **"Decision check"** panel on the right of every Jira issue (Forge module `jira:issueContext`).
- **Why this module:** it is always there. The alternative, `jira:issuePanel`, has to be added to each issue by hand.
- **What it checks:** the issue's summary and description.
- **What it shows:** "Possible conflict" first, then "Related decisions", each with what, who, when, why and an "Open source" link.
- **States:** loading, empty ("No related decisions") and error ("Try again").
- **Buttons:**
  - **Not relevant:** hides that decision on that issue for everyone, and remembers it.
  - **Show N hidden:** undoes it.
  - **Ask Decision Keeper why:** opens Rovo with the question already filled in.
  - **Check again:** re-runs the check.

### Part 3: permissions
A decision is only shown if **you** can open its source page or issue. The app asks Jira or Confluence for the source *as you*; if the answer is "no" or unclear, the decision is hidden. This applies to the panel and all Rovo actions. It needed no new permissions (scopes).

Gaps:
- Decisions logged in chat with no source link can't be checked, so everyone sees them.
- It is not yet confirmed on the live site that Rovo actions can check permissions as the user. If they can't, decisions are hidden, never leaked.
- "Not relevant" is shared: anyone who can see the issue can hide a decision on it.

### Part 4: Teamwork Graph (skipped on purpose)
Forge apps can only **read** Atlassian's Teamwork Graph today (Preview), not write to it. So "link a decision to its author and issues" isn't possible. Reading would need new scopes and an org-admin reinstall just before the deadline. Planned for later.

### Part 5: tests and results
- **Unit tests:** 151 pass (48 new), covering verdicts, superseded decisions, no match, "Not relevant" and permissions.
- **`forge lint`:** clean. It caught one real bug, a function name that was too long.

**Before vs after (all three projects).** Everything that existed before is unchanged; nothing got worse.

| Conflict check metric | Before | After (A+B, tuned) | After (C, held out) |
|---|---|---|---|
| Real conflicts caught (recall) | not possible | 6/6 | 3/3 |
| Flags that are right (precision) | not possible | 6/6 | 3/5 |
| False alarms on harmless proposals | not possible | 0/12 | 2/6 |
| Related decisions that are on topic | not possible | 14/18 | 5/11 |

What the numbers mean:
- **A and B are optimistic,** because the rules were written using their wording. **C is the honest number.**
- **Both false alarms on C come from one weak rule:** "matches a replaced decision" fires on a single shared word ("SMS").
  - **Update, 22 Dec 2026:** fixed. The rule now needs 2 shared topic words, at least one of which only the old decision used. After the fix, C scores 3/3 precision, 0/6 false alarms and 5/10 related on topic, and A+B are unchanged.
  - **Caveat:** the fix was designed by looking at C's two false alarms, so **C is no longer a held-out test.** Its new numbers are optimistic, and the fix still needs to be confirmed on a fresh project.
- **End to end, on what auto-capture saved, only 3 of 9 conflicts are caught.** This is a Phase 2 limit, not a Phase 3 one: capture misses some decisions, leaves others "proposed", and never links a replaced decision. So the warning is only as good as the ledger behind it.

Full details: `eval/results/report.md`.

### Part 6: deployment
Deployed to the **development** environment. The demo site (one-atlas-phgc) runs the new version in both Confluence and Jira. No new scopes, so no admin re-approval was needed.

> Setup note: the Forge CLI does not work with Node 26 (logins silently didn't save). Run it with **Node 24** (installed via fnm).

## 4. How it fits together

```mermaid
flowchart LR
  A[Confluence page / Jira comment] -->|auto-capture| L[(Decision Ledger)]
  R[Rovo chat: log a decision] --> L
  I[Jira issue] -->|summary + description| C{checkConflict}
  P[Rovo chat: a proposal] --> C
  L --> C
  C -->|can this user open the source?| X[Permission check]
  X --> V[Rules: possible conflict / related]
  V --> W[Decision check panel]
  V --> K[Decision Keeper answer]
```

## 5. Demo script (about 5 minutes)

**Setup (do this a few minutes before)**
1. In Confluence, create a page **"Client communication policy"**.
2. Type `/decision` and add a decision: *No Slack for client chats because client data must stay in approved tools like Microsoft Teams.* Mark it **Decided** and publish.
3. Wait about a minute, then ask Decision Keeper in Rovo: *"Did we decide anything about Slack?"* It should show the decision with a link to the page.
   - Fallback: *"Log decision: No Slack for client chats, because client data must stay in approved tools like Microsoft Teams."*

**Live**

| Step | You do | Audience sees |
|---|---|---|
| 1 | Show the Confluence page | A decision was made and written down |
| 2 | In Jira, create **"Move client chats to Slack"**, with the description *"Sales wants faster replies, so let's move client chats to Slack."* | A normal new issue |
| 3 | Open it, expand **Decision check** on the right | **Possible conflict: No Slack for client chats**, with who, when, why and a link to the page |
| 4 | Click **Ask Decision Keeper why** | Rovo explains the conflict and cites the page |
| 5 | Create **"Write client chat guidelines for Microsoft Teams"** | The Slack decision appears only as **Related**, with **no conflict warning** |
| 6 | (Optional) Click **Not relevant**, refresh | It stays hidden; **Show 1 hidden** brings it back |

**Talking points**
- It warns *before* work starts, right where people already look.
- Every warning shows its source, so people can check it.
- People only see decisions from pages and issues they have access to.
- It says "possible conflict" only with clear evidence; otherwise it stays quiet or says "related".

**If something goes wrong**
- **No panel:** the panel needs Jira's new issue view, and it sits under the other fields on the right.
- **Panel is empty for the Slack issue:** check that the decision is *active* (ask Decision Keeper). If it is, the live permission check may be the cause. See Part 3.

## 6. Still to do
1. ~~Live check on the demo site.~~ **Done 22 Dec 2026, all passed:** the panel works; the panel checks a Confluence-page decision from Jira and shows it to a user who can view the page; Rovo explains the conflict and cites the source; "Not relevant" persists; and the compatible issue shows no conflict. See `docs/NEXT_STEPS.md` item 4 for the fixes made along the way.
2. Run `eval/live-rovo-checklist.md` with Rovo.
3. Fix the single-word "replaced decision" rule and re-test.
4. Have a second person review the eval labels.
5. Later: improve capture (indirect wording, linking replaced decisions), which most limits end-to-end conflict warnings; Teamwork Graph reading.

## 7. Files changed in this round
- `docs/phase-3-report.md` – this report
- `manifest.yml` – checkConflict action, Jira panel, agent instructions
- `src/actions/checkConflict.js` – the Rovo action
- `src/model/conflict.js` – verdict rules
- `src/conflict/runConflictCheck.js` – shared check (search → permissions → rules)
- `src/conflict/notRelevant.js`, `src/conflict/issueText.js` – panel helpers
- `src/panel/resolver.js` – panel backend
- `src/frontend/index.jsx` – panel UI (UI Kit)
- `src/permissions/sourceAccess.js` – "can this user see the source?"
- `src/store/ranking.js`, `src/store/decisionStore.js` – conflict candidates, "Not relevant" storage
- `src/actions/searchDecisions.js`, `listProposed.js`, `updateDecision.js` – permission filtering
- `src/actions/validation.js`, `src/actions/results.js`, `src/index.js` – inputs, outputs, wiring
- `test/conflict.test.js`, `test/notRelevant.test.js`, `test/permissions.test.js` – new tests
- `eval/` – the whole evaluation suite, plus the conflict check stage and before/after report
- `package.json`, `package-lock.json` – UI packages (@forge/react, @forge/bridge, @forge/resolver, react) and eval scripts

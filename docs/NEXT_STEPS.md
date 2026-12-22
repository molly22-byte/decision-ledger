# Next steps

_Handover list, 18 December 2026. Deadline: **22 December 2026**. Most urgent first._

Background: read [phase-3-report.md](phase-3-report.md) first (10 minutes). It explains what was built, the test results and the demo script.

## 0. Set up your computer
1. Install Node **24**, not 26. With Node 26 the Forge CLI's `forge login` looks fine but never saves the login.
2. Install the CLI and log in:
   ```
   npm install -g @forge/cli@latest
   forge login
   ```
3. Get the code and run the tests:
   ```
   git clone https://github.com/molly22-byte/decision-ledger
   cd decision-ledger
   npm install
   npm test
   ```
   `npm test` should report 151 passing tests.

## 1. Must do before the demo (~1 hour)
4. ~~**Live test on the demo site (one-atlas-phgc).**~~ **Done 22 Dec 2026: all 4 checks passed** (issue CLSD-6, [DEMO_SCRIPT.md](DEMO_SCRIPT.md) Part B):
   - B1: the **Decision check** panel shows "Possible conflict: No Slack for client chats". This also confirms that the **live permission check works** in the panel: the decision is shown, not hidden;
   - B2: **Ask Decision Keeper why** opens Rovo, which names the decision and cites the Confluence page;
   - B3: **Not relevant** is still remembered after a page refresh;
   - B4: "Write client chat guidelines for Microsoft Teams" shows **no** conflict.

   Found and fixed during the test:
   - **Blank panel:** the Reliance/Jio home DNS refuses `*.cdn.prod.atlassian-dev.net`. Fix: turn on browser **Secure DNS (Google)**. This is not an app bug.
   - **Rovo guessed the issue:** "Ask Decision Keeper why" sent only the issue key, and the agent can't read Jira issues, so it found no conflict. It now sends the issue text too (commit `4265019`).
   - Still open: Rovo once wrote a word in Bengali script ("counters") and broke a user link. This was a model glitch. Re-asking fixes it.
5. ~~**Watch the logs** during that test.~~ Done; see item 4.
6. **Rehearse the demo twice** with the 3-minute script [DEMO_3MIN.md](DEMO_3MIN.md). Create the Confluence decision well in advance, because auto-capture takes about a minute.

## 2. Should do if time allows
7. **Run the live Rovo checklist:** `eval/live-rovo-checklist.md`, 15 messages. Fill in the Y/N columns. It checks how Rovo itself answers, which the automated eval can't.
8. ~~**Fix the known false-alarm rule.**~~ **Done 22 Dec 2026.** Project C false alarms went from 2/6 to 0/6, and recall is still 9/9. **C is no longer held out:** confirm the fix on a fresh project (D) before quoting its numbers.
   Original task: **Fix the known false-alarm rule.** In `src/model/conflict.js`, rule 4 ("matches a replaced decision") fires on a single shared word. Make it require 2 topic words.
   - Add a unit test.
   - Run `npm test` and `npm run eval`.
   - Report the project C numbers honestly: C was the held-out test, and after this fix it is no longer untouched.
9. **Get a second person to review the eval labels** in `eval/data/*/labels.json`. Log real fixes in `eval/LABEL_CHANGES.md`. Never change labels just to improve a score.

## 3. After the deadline
10. **Improve auto-capture.** It limits end-to-end conflict warnings (only 3 of 9 caught):
    - catch indirect wording ("X it is", "going with X");
    - link a new decision to the one it replaces;
    - skip old or hypothetical decisions ("back in March we decided…").
11. **Teamwork Graph (read-only):** use an issue's linked pages and work items to improve `checkConflict`. This needs new scopes and an org-admin approved reinstall.
12. **Warning count on the panel header,** visible without opening the panel (Forge "dynamic properties").

## Rules to keep (from AGENTS.md)
- **Deploying:**
  - Deploy to the **development** environment unless agreed otherwise.
  - Run `forge lint` before every deploy, and never use `--no-verify`.
  - After adding scopes, run `forge deploy`, then `forge install --upgrade` for both Confluence and Jira.
- **UI:** only UI Kit components from `@forge/react`. No HTML elements and no `Table` (use `DynamicTable`).
- **Evaluation:** tune only on projects A and B; C is the held-out test.
- **Committing:** run `npm test` and `npm run eval` before committing, and mention any metric that got worse.

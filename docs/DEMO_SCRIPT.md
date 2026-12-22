# Decision Ledger: demo script, step by step

Read this top to bottom and do each step in order. Each step has three parts:

- **Do:** what you click or type. Copy the text exactly.
- **Expect:** what should appear on screen.
- **If not:** what to check.

Tick the boxes as you go. The script has 3 parts:

| Part | When | Time |
|---|---|---|
| A. Prepare | At least 30 minutes before the demo | 10 min |
| B. Practice run (with logs) | Right after A; do it twice | 10 min |
| C. Live demo (with talking points) | In front of the audience | 5 min |

Browser: turn on **Secure DNS (Google)** first, or the Jira panel stays blank on Reliance/Jio internet (see B1).

Site: **one-atlas-phgc** (the demo site; it has Rovo). The free developer site has no Rovo, so the demo will not work there.

---

## Part A. Prepare (at least 30 minutes before)

### A1. Open a terminal with the logs running
- [ ] **Do:** open PowerShell in the `decision-ledger` folder and run:
  ```
  forge logs -e development --since 15m
  ```
  Run it again after each step in Part B to see new lines.
- **Expect:** some log lines, or none yet. It must **not** say you are logged out.
- **If not:** run `forge login`. Use **Node 24**, not 26. With 26 the login never saves.

### A2. Create the decision in Confluence
- [ ] **Do:** in Confluence, create a page titled **Client communication policy**.
- [ ] **Do:** on the page, type `/decision` and press Enter. In the decision box, type:
  > No Slack for client chats because client data must stay in approved tools like Microsoft Teams.
- [ ] **Do:** set the decision status to **Decided**, then **Publish** the page.
- **Expect:** the published page shows the decision with a green "Decided" marker.
- **Note:** keep this browser tab open. You'll show it in the live demo.

### A3. Wait about 1 minute for auto-capture
- [ ] **Do:** wait 60 seconds. Then run the log command from A1 again.
- **Expect:** two log lines: `[capture] queued confluence-page …`, then `[capture] confluence-page …: created=1 updated=0 unchanged=0`.
- **If not:** `[capture] skipped …` gives the reason (for example, the decision wasn't marked Decided). Otherwise wait one more minute; the queue can be slow. If there is still nothing, use the fallback in A4.

### A4. Check the decision is in the ledger
- [ ] **Do:** click **Chat** (Rovo) in the top bar, open the agent picker, and choose **Decision Keeper**. Type:
  > Did we decide anything about Slack?
- **Expect:** Rovo answers with **"No Slack for client chats"**, who decided it, when and why, and a **link to the Confluence page**. The status is **active**.
- **If the status is "proposed":** type:
  > Mark the Slack decision as active
- **If nothing is found (fallback):** type:
  > Log decision: No Slack for client chats, because client data must stay in approved tools like Microsoft Teams.

  Then ask the Slack question again. It should now be found. (A decision logged this way has no Confluence link, so in the live demo show the Rovo chat instead of the page.)

### A5. Create the two Jira issues now, not during the demo
Creating them ahead of time avoids typing in front of people. If you prefer to create them live, skip this step and do it in Part C.
- [ ] **Do:** in Jira, create an issue with
  - **Summary:** `Move client chats to Slack`
  - **Description:** `Sales wants faster replies, so let's move client chats to Slack.`
- [ ] **Do:** create a second issue with
  - **Summary:** `Write client chat guidelines for Microsoft Teams`
  - **Description:** `Draft the do's and don'ts for talking to clients in Teams.`
- **Expect:** two normal issues. Write down their keys (for example DEMO-12 and DEMO-13).

---

## Part B. Practice run (do it twice, watching the logs)

This is the live test from `docs/NEXT_STEPS.md` item 4. The main thing still unverified is the **live permission check**, which B1 tests.

### B1. The conflict warning
- [ ] **Do:** open the issue **Move client chats to Slack**. On the right side, under the other fields, find **Decision check** and expand it.
- **Expect (first, for 1–2 seconds):** a spinner and *"Checking past decisions…"*
- **Expect (then):**
  - a heading **Possible conflict (1)**;
  - a yellow card with an orange **Possible conflict** label and the title **No Slack for client chats**;
  - *"Decided by …  on …"* with the name and date;
  - *"Why: client data must stay in approved tools…"*;
  - a grey line: *The decision rules out "Slack", and this proposes it.*;
  - a link to the Confluence page, and a **Not relevant** button;
  - buttons at the bottom: **Ask Decision Keeper why**, **Check again**.
- [ ] **Do:** run the logs command.
- **Expect in the logs:** `[panel] issue=DEMO-12 results=1 hiddenNoAccess=0 unverified=0`
- **If not:**
  - **Panel stays completely blank (no spinner) and there's no `[panel]` log line:** the browser can't reach the Forge CDN (`*.cdn.prod.atlassian-dev.net`). Press F12 → Console: the error is *"Failed to open iframe bridge… Handshake timeout"*. On Reliance/Jio home internet the router's DNS refuses that domain. Fix: in the browser, Settings → Security → **Use secure DNS** → **Google (Public DNS)**, then restart the browser.
  - **No "Decision check" panel:** the panel needs Jira's **new issue view**, and it sits below the other fields on the right. Scroll down.
  - **"No related decisions":** the decision isn't active or wasn't saved. Go back to A4.
  - **A line saying "1 decision(s) not shown because you can't view their source", or `hiddenNoAccess=1` / `unverified=1` in the logs:** the live permission check is failing. **Stop and discuss before changing anything** (NEXT_STEPS item 5). For the demo, use the Rovo fallback from A4. A decision logged in chat has no source page to check.
  - **"Could not check decisions":** click **Try again** and copy the error from the logs.

### B2. Ask Rovo why
- [ ] **Do:** in the panel, click **Ask Decision Keeper why**.
- **Expect:** the Rovo chat opens with the question *"Does issue DEMO-12 conflict with any past decision? Explain why, with sources. The issue says: \"Move client chats to Slack. Sales wants faster replies…\""* already sent. Decision Keeper explains that moving chats to Slack conflicts with **No Slack for client chats**, and **links the Confluence page**.
- **Expect in the logs:** a line starting with `[checkConflict] results=… conflicts=1`
- **If not:**
  - **"Rovo is not available on this site":** you are on the wrong site. Use one-atlas-phgc.
  - **Rovo answers without a source link:** note it. It still works for the demo, but it is a bug to report.

### B3. "Not relevant" is remembered
- [ ] **Do:** on the conflict card, click **Not relevant**.
- **Expect:** the card disappears, and a **Show 1 hidden** button appears at the bottom.
- [ ] **Do:** refresh the browser page (F5) and open **Decision check** again.
- **Expect:** the card is **still hidden**, and **Show 1 hidden** is still there.
- [ ] **Do:** click **Show 1 hidden**.
- **Expect:** the conflict card comes back.
- **If not:** if the card comes back after the refresh, note it. The saving failed, so check the logs for errors.

### B4. No false alarm for a compatible issue
- [ ] **Do:** open the issue **Write client chat guidelines for Microsoft Teams** and expand **Decision check**.
- **Expect:** **no** "Possible conflict" heading. Either:
  - **Related decisions (1)** with a grey card labelled **Related**: *No Slack for client chats*, plus a line like *Same topic (client, chat…); no clear conflict found.*; or
  - *"No related decisions"*.

  Either is a pass. A **Possible conflict** here is a fail.
- **Expect:** no **Ask Decision Keeper why** button (it only shows when there is a conflict).
- **Expect in the logs:** `[panel] issue=DEMO-13 results=…`

### B5. Write down the result
- [ ] Record pass or fail for B1–B4 and copy any error lines from the logs. Add them to `docs/NEXT_STEPS.md` under item 4.

---

## Part C. Live demo (about 5 minutes)

Before you start: the Confluence page is open in one tab, Jira in another, and the conflict card is **not** hidden (if it is, click **Show 1 hidden**).

| # | Do | Say | Audience should see |
|---|---|---|---|
| 1 | Show the **Client communication policy** page | "Last month the team decided: no Slack for client chats, because client data must stay in approved tools. It's written down… on a page nobody reads again." | The decision on the page |
| 2 | Switch to Jira. Open **Move client chats to Slack** (or create it now with the text from A5) | "Today someone from sales opens this issue. They have no idea about that decision." | A normal issue |
| 3 | Expand **Decision check** on the right | "Before anyone starts work, the issue itself warns: this goes against a past decision." | **Possible conflict: No Slack for client chats**, with who, when, why and the page link |
| 4 | Point at the grey reason line and the link | "It tells you *why* it flagged it, and links the source so you can check it yourself." | *The decision rules out "Slack", and this proposes it.* |
| 5 | Click **Ask Decision Keeper why** | "If you want more context, ask Rovo." | Rovo explains the conflict and cites the page |
| 6 | Open **Write client chat guidelines for Microsoft Teams** and expand **Decision check** | "And it doesn't cry wolf: this issue is about the same topic, but it follows the decision." | Only **Related** (or nothing), **no conflict warning** |
| 7 | *(Optional)* Back on the Slack issue, click **Not relevant**, press F5, then **Show 1 hidden** | "If a warning doesn't apply, anyone can dismiss it, and it stays dismissed." | Card hides, stays hidden after refresh, comes back |

**Closing points (pick two or three)**
- It warns *before* work starts, in the place people already look.
- Every warning shows its source, so people can check it.
- People only see decisions from pages and issues they're allowed to open.
- It only says "possible conflict" with clear evidence. Otherwise it says "related" or stays quiet. In our tests, 0 of 18 harmless proposals were flagged.

**If something breaks live**
- **Panel is empty or slow:** click **Check again**. If it is still empty, switch to Rovo and ask *"Does moving client chats to Slack conflict with any past decision?"*
- **Rovo is slow:** keep talking (step 4's point about the source link) while it answers.

---

## Afterwards
- [ ] Click **Show 1 hidden** if you hid the card, so the next run starts clean.
- [ ] If time allows: run `eval/live-rovo-checklist.md` (NEXT_STEPS item 7).

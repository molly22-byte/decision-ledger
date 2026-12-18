# Decision Ledger

A Forge app for Atlassian Codegeist 2026. It captures team decisions (who decided what, when and
why), lets anyone ask the **Decision Keeper** Rovo agent *"was this already decided?"*, and warns
people in Jira when new work conflicts with a past decision.

| Phase | What it adds | Status |
| --- | --- | --- |
| 1 – Foundations | Decision Keeper agent: log, search, update and replace decisions in Rovo chat | ✅ Done |
| 2 – Auto-capture | Decisions found automatically in Confluence pages and Jira comments | ✅ Done |
| 3 – Conflict warnings | `checkConflict` action, **Decision check** panel on Jira issues, permission filtering, evaluation suite | ✅ Done (deployed to development) |

New to the project? Start with **[docs/phase-3-report.md](docs/phase-3-report.md)**: what was built,
the test results and the demo script.
Picking up the work? See **[docs/NEXT_STEPS.md](docs/NEXT_STEPS.md)**.

**How it works.** We don't build our own AI. Rovo is the brain. This app gives Rovo:

| Piece | What it is | Where |
| --- | --- | --- |
| `rovo:agent` **Decision Keeper** | Name, instructions, conversation starters (config only) | `manifest.yml` |
| `action` **logDecision** | Tool Rovo calls to save a decision | `src/actions/logDecision.js` |
| `action` **searchDecisions** | Tool Rovo calls to find decisions. Active only by default; `includeAll` shows every status; `query: "*"` = most recent | `src/actions/searchDecisions.js` |
| `action` **updateDecision** | Tool Rovo calls to change, confirm, dismiss or replace a decision. Records history; never guesses between several matches | `src/actions/updateDecision.js` |
| `action` **listProposed** | Lists auto-captured decisions waiting for review | `src/actions/listProposed.js` |
| `action` **checkConflict** | Checks a proposal against active decisions: "possible conflict" (clear evidence only) or "related" | `src/actions/checkConflict.js` |
| `jira:issueContext` **Decision check** | Panel on every Jira issue showing conflicting and related decisions | `src/frontend/`, `src/panel/` |
| Triggers + queue | Auto-capture from Confluence pages and Jira comments | `src/capture/` |
| Custom entity **decision** | Where decisions live (Forge Custom Entity Store, `@forge/kvs`) | `manifest.yml` → `app.storage`, `src/store/` |

Every action and the panel only show decisions whose source page or issue the current user can open.

## Prerequisites

- Node.js **24** (or 22). **Do not use Node 26 for the Forge CLI**: `forge login` appears to work but the
  login is never saved. Node 26 is fine for `npm test`.
- Forge CLI: `npm install -g @forge/cli`, then `forge login` (use an API token from
  https://id.atlassian.com/manage-profile/security/api-tokens; never commit it).
- An Atlassian site with **Confluence + Jira** and **Rovo enabled**. Free developer sites
  (https://go.atlassian.com/cloud-dev) do **not** include Rovo. Use a free Forge **demo site**
  instead. It includes Rovo and lasts 90 days:

  ```powershell
  forge site provision                                              # create/show your demo site
  forge install --non-interactive --demo-site --product confluence -e development
  forge install --non-interactive --demo-site --product jira -e development
  ```

## Run the tests (no Atlassian site needed)

```powershell
npm install
npm test
```

## Deploy and install

```powershell
forge lint
forge deploy --non-interactive -e development

# Custom-entity indexes build in the background after the first deploy (≥5 min).
# Install only works once every index shows ACTIVE:
forge storage entities indexes list -e development

# Confluence is the app's *required* product, so install it there first, then Jira.
forge install --non-interactive --site <your-site>.atlassian.net --product confluence -e development
forge install --non-interactive --site <your-site>.atlassian.net --product jira -e development
```

Both products share one installation, so they share **one** ledger. If you later add scopes,
run `forge deploy`, then `forge install --upgrade …` for each product.

## Use it in Rovo chat

1. Open your site in Confluence or Jira and click **Chat** (Rovo) in the top navigation bar.
2. Open the agent picker and choose **Decision Keeper**.
3. Try: *"Log decision: we use Postgres, not MongoDB, because reporting needs SQL joins"*,
   then *"Did we decide anything about databases?"*

## Watch logs

```powershell
forge logs -e development --since 15m        # recent logs
forge logs -e development -n 50              # last 50 lines
```

Each action logs one line, e.g. `[logDecision] saved <id> "…" tags=…` or
`[searchDecisions] query="…" matches=N`. Storage errors are logged with `console.error`.

## Demo decisions to log

Paste these into Rovo chat one by one:

1. `Log decision: No Slack for client chats, because client data must stay in approved tools`
2. `Log decision: Use Postgres, not MongoDB, because reporting needs SQL joins`
3. `Log decision: Release every two weeks on Tuesday, to avoid Friday incidents`
4. `Log decision: All public APIs need versioning (v1, v2), to avoid breaking partners`
5. `Log decision: Design reviews required for features over 3 days, to catch issues early`

Then ask: *"Did we already decide anything about Slack?"*, *"What did we decide about
releases?"*, *"Show recent decisions"*, and *"Did we decide anything about Kubernetes?"*
(the last one should say nothing has been decided).

## Updating decisions

- *"Change the rationale of the Postgres decision to: reporting and analytics need SQL joins"*
- *"Dismiss the Slack decision, we now use an approved Slack workspace"*
- *"Replace the release decision with: release weekly on Tuesday, because we want faster feedback"*
- *"Why did the release decision change?"* (Rovo answers from the history)

Each change records who, when, what changed and the reason. Replacing a decision marks the old one
`superseded` and links the two (`supersededBy` / `supersedes`). Both are saved in one storage transaction.

## Project layout

```
manifest.yml                 agent, actions, Jira panel, triggers, functions, storage entity, scopes
src/index.js                 exports the Forge function handlers
src/actions/                 Rovo action handlers + validation + result shapes
src/model/                   Decision model, keyword helpers, conflict verdict rules (pure)
src/store/                   storage (Custom Entity Store) + pure ranking/mapping
src/capture/                 Phase 2 auto-capture (triggers, queue consumer, detector, extractor)
src/conflict/                Phase 3 shared conflict check, "Not relevant" and issue-text helpers
src/permissions/             "can this user open the source?" checks
src/panel/                   backend (resolver) for the Jira Decision check panel
src/frontend/                UI Kit frontend for the panel
test/                        Vitest unit tests
eval/                        evaluation suite (synthetic projects, labels, metrics, reports)
docs/                        project report and demo script
```

## Notes and limits

- Search reads the newest 500 decisions and ranks them in memory: keyword/tag overlap first,
  then scope match, then most recent. That's fine for hackathon-sized data. Beyond it, add a
  keyword index entity in `src/store/` without changing the action code.
- Search is keyword-based. The agent prompt tells Rovo to expand topics into related keywords
  (e.g. "databases" → "database postgres mongodb sql").
- The user's identity always comes from the platform context, never from AI-filled inputs.

## Auto-capture (Phase 2)

Decisions are captured automatically from Confluence pages and Jira comments.

| Found as | Saved as | Confidence |
| --- | --- | --- |
| Confluence **decision item** marked as decided | `active` | 1.0 |
| Sentence with "Decision:", "we decided", "we agreed", "agreed to", "decided to", "we will not" | `proposed` (waits for review) | 0.6 |

Questions, "haven't decided", quoted text, code and block quotes are ignored.

How it works: a **trigger** (page created/updated, comment created/edited) puts a tiny job on
the `capture-queue`, and the **consumer** fetches the content as the app, detects decisions
(`src/capture/detector.js`), extracts title / rationale / issue keys (`extractor.js`) and saves them.
A per-page "capture index" prevents duplicates: unchanged decisions are skipped, edited ones are
updated with a history entry, and removed ones are left alone. Pages over 200,000 characters are skipped.

Review in Rovo: "Show decisions waiting for review", then confirm or dismiss.

Watch it work:

```powershell
forge logs -e development --since 15m
```

Look for lines starting with `[capture]`.

## Conflict warnings (Phase 3)

- **In Rovo:** propose something, e.g. *"Let's move client chats to Slack"*. Decision Keeper calls
  `checkConflict`, then explains any conflict with who decided, when, why and the source link.
- **In Jira:** open an issue and expand **Decision check** on the right (new issue view). It lists
  **Possible conflict** first, then **Related decisions**. **Not relevant** hides a decision on that
  issue for everyone (undo with **Show N hidden**); **Ask Decision Keeper why** opens Rovo.
- "Possible conflict" is only used with clear evidence: the decision rules out what the text proposes,
  or the text picks a different day/date/amount for the same topic. The rules live in
  `src/model/conflict.js` and are unit-tested.

Known gaps: decisions logged without a source link can't be permission-checked (everyone sees them);
Teamwork Graph integration was skipped because apps can only read it today (Preview).

## Evaluation

```powershell
npm run eval                 # writes eval/results/report.md and results.json
```

Three synthetic projects (A fintech, B marketing, C hospital; **C is held out**) measure capture,
search and the conflict check, and compare with the saved baseline in `eval/results/baseline/`.
See `eval/README.md` for details and `docs/phase-3-report.md` for the latest numbers.

# Decision Ledger

A Forge app for Atlassian Codegeist 2026. It captures team decisions (who decided what, when and
why) and lets anyone ask the **Decision Keeper** Rovo agent: *"was this already decided?"*

**How it works.** We don't build our own AI. Rovo is the brain. This app gives Rovo:

| Piece | What it is | Where |
| --- | --- | --- |
| `rovo:agent` **Decision Keeper** | Name, instructions, conversation starters (config only) | `manifest.yml` |
| `action` **logDecision** | Tool Rovo calls to save a decision | `src/actions/logDecision.js` |
| `action` **searchDecisions** | Tool Rovo calls to find decisions. Active only by default; `includeAll` shows every status; `query: "*"` = most recent | `src/actions/searchDecisions.js` |
| `action` **updateDecision** | Tool Rovo calls to change, confirm, dismiss or replace a decision. Records history; never guesses between several matches | `src/actions/updateDecision.js` |
| Custom entity **decision** | Where decisions live (Forge Custom Entity Store, `@forge/kvs`) | `manifest.yml` → `app.storage`, `src/store/` |

Phase 1 = Foundations (this). Planned: Phase 2 auto-captures decisions from Confluence and Jira
triggers. Phase 3 adds a `checkConflict` action, a Jira issue panel and Teamwork Graph links.

## Prerequisites

- Node.js **22 or 24 LTS** recommended for the Forge CLI (Node 26 works for `npm test`, but the CLI warns it's unsupported).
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
manifest.yml                 agent, actions, functions, storage entity, scopes
src/index.js                 exports the Forge function handlers
src/actions/                 Rovo action handlers + validation + result shapes
src/model/                   Decision model and keyword/tag helpers (pure)
src/store/                   storage (Custom Entity Store) + pure ranking/mapping
test/                        Vitest unit tests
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

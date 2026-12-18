# Decision Ledger – evaluation suite

Measures how well the app **captures** decisions from Confluence pages and Jira comments and **finds** them again, on synthetic data with hand-written labels. Built before Phase 3 to get a baseline.

```
npm run eval:data            # rebuild sources.json from the authoring files + check labels
npm run eval                 # run everything -> eval/results/report.md + results.json
npm run eval -- --baseline   # same, and save a copy in eval/results/baseline/
```

No Forge environment is needed. Nothing is deployed.

## Layout

| Path | What |
|---|---|
| `data/A-fintech/` | Project A – fintech mobile app (software team). **Development set.** |
| `data/B-marketing/` | Project B – product launch campaign (marketing team). **Development set.** |
| `data/C-hospital/` | Project C – hospital appointment booking (fictional). **Held-out test set: never tune the app on it.** |
| `data/*/sources.src.js` | Readable authoring file: pages and comments, written with small ADF helpers (`lib/adf.js`). |
| `data/*/sources.json` | Generated: every page/comment **version** as ADF, in date order. This is what the evaluation reads. |
| `data/*/labels.json` | Ground truth (see below). |
| `lib/fakes/` | In-memory `@forge/kvs`, `@forge/api`, `@forge/events`. Swapped in by `lib/register-fakes.js`; `src/` is untouched. |
| `lib/pipeline.js` | Runs the real app code. |
| `lib/matching.js`, `lib/metrics.js` | Matching rules and metrics. |
| `results/` | Report and raw results; `results/baseline/` is the first run. |
| `live-rovo-checklist.md` | 15 messages to run by hand in Rovo chat. |
| `LABEL_CHANGES.md` | Every change to a label after it was written, with the reason. |

Each project: 8 Confluence pages and 15 Jira comments (plus 2 later edits = 25 events), 12 decisions + 2 that replace earlier ones, 2 in-place edits, 15–19 traps, 20 queries.

## Labels (`labels.json`)

Written from the **intended meaning** of the text, never from the app's output. Never change a label to improve a score; if a label is truly wrong, fix it and log it in `LABEL_CHANGES.md`.

- `decisions[]` – `id`, `source`, `wording` (`native` = Confluence decision item, `phrase` = "we decided/agreed…", `indirect` = anything else), `evidence` (snippets that must appear in the source), `title`, `rationale`, `decidedBy`, `date`, `tags`, `affects`, `status`, `supersedes` / `supersededBy`.
- `traps[]` – text that looks like a decision but is not: `question`, `suggestion`, `rejected`, `quoted-old`, `not-decided`, `undecided-item`, `counterfactual`, `small-talk`, `action-item`.
- `ingestion[]` – for each event (`<source>@<version>`), the expected operations: `create`, `update` (same decision edited in place), `supersede` (a new decision replaces an earlier one), `ignore` (traps).
- `queries[]` – `type` (`direct`, `paraphrase` – no shared keywords with the decision, `history`, `no-answer`, `contradiction`, `similar-not-contradiction`), `relevant` decision ids, `noAnswer`, `contradicts`, `staleRisk` (replaced decisions that must not be shown as current), `includeAll` (history questions, as the agent prompt instructs).

Conventions:
- **decidedBy** = the person the text names as making the call; otherwise the author of the notes.
- **date** = the day the decision was first made (not the day it was last edited).
- **status** = what the ledger should hold after capture, per the product design: Confluence decision item marked decided → `active`; decision written in text → `proposed` (waits for review); replaced → `superseded`.

## How the workflows run

1. **Ingestion** – each event becomes the product event Forge would send → `confluenceJob` / `jiraCommentJob` → `captureConsumer` → fetch (answered by the fake REST API from `sources.json`) → detector → extractor → dedupe → store. Everything is then delivered a **second time** (the product returns the latest version) to measure duplicates.
2. **Retrieval** – the labelled decisions are loaded into an empty store with the app's own `createDecision` / `supersede` / `saveDecision` (all non-replaced ones as `active`), then each query's text is sent to the real `searchDecisions` action (limit 5). Ingestion mistakes cannot affect this score.
3. **End to end** – the same queries on what ingestion saved: once **as deployed** (proposed decisions hidden by search) and once **as if every proposed decision were confirmed**.

## Matching a saved decision to a label

1. **Same source**: the saved record's page/comment id must be the label's source. Nothing matches across sources.
2. **Evidence overlap**: share of the label's evidence words (own tokenizer, light stemming, accents ignored) found in the record's source excerpt + title.
3. **≥ 0.7** confident · **0.4–0.7** match but listed as *uncertain* in the report · **< 0.4** no match.
4. **One-to-one**, best scores first. A leftover record that clearly describes an already-matched decision is a **duplicate**.

## Metric definitions

Ingestion (on the state after the first pass):
- **Detection precision** = matched decisions / all saved records (false positives = traps saved + duplicates + records matching no label). **Recall** = matched decisions / labelled decisions. **F1** from both.
- **False alarm rate** = traps saved as decisions / traps.
- **Field accuracy** (on matched decisions): rationale ≥ 50% of the labelled rationale's words; owner exact name; date same day; tags ≥ 50% of labelled tags present; affected issues exact set.
- **Operation accuracy** = expected operations the app performed in that event (create; update of the existing record; supersede = new record created **and** the old one marked superseded by it; ignore = trap not saved).
- **Contradiction detection** = reversals where the old decision was recognised (marked superseded or linked). Reported as *not supported yet* when no code path does this.
- **Duplicate rate** = records created by the second delivery / records after the first. Duplicates created by edits are reported separately.
- **Status accuracy** = matched decisions whose status equals the label.

Retrieval:
- **Hit@1** – answerable queries whose first result is relevant. **Recall@k** – relevant decisions found in the top k / all relevant decisions. **MRR** – mean of 1/rank of the first relevant result.
- **Conflicting decision in top 3** – contradicting statements whose contradicted decision is in the top 3.
- **Contradiction precision/recall/F1** – only if search returns a contradiction judgement (it does not today).
- **No-answer accuracy** – no-answer queries that return `no_matching_decisions`.
- **Stale answer rate** – queries with a `staleRisk` decision where that replaced decision is returned as a current result.
- **Success** (by type, end to end) – answerable: a relevant decision in the top 3 and nothing stale; no-answer: `no_matching_decisions`.

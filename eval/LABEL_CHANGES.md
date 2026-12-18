# Label changes

Every change to `labels.json` after it was first written, with the reason. Labels are never changed to improve a score.

| Date | Project | Item | Change | Why |
|---|---|---|---|---|
| 2026-12-18 | A | A-Q08 | Query text "Do we keep PANs on the handset?" → "Are PANs saved on the handset?" | Paraphrase queries must share no keywords with the target decision; "keep" appears in A-D11's rationale. Checked against the text only, before any evaluation run. |
| 2026-12-18 | B | B-Q08 | "How much can an influencer earn per piece of content?" → "How much can someone we sponsor earn for one upload?" | Same rule: "influencer" is a label tag of B-D05 and "per" is in its text. Before any evaluation run. |
| 2026-12-18 | C | C-Q07 | "Can blind users get through the flow?" → "Can blind people get through the flow?" | Same rule: "users" is in C-D09's rationale. Before any evaluation run. |

Labels were written by the evaluation author and have **not yet been reviewed by a second person** (the user approved continuing without a review).

Known, deliberately unlabelled text: the heading "Things we won't do" in B-S02 is not a decision and was not anticipated as a trap; it is reported as an unlabelled extra record rather than added after seeing the results.

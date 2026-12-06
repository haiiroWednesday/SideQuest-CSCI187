# Event category quality

The category is a provisional display/filter suggestion, not verified organizer metadata. The eight category IDs include Faith & spirituality as of December 6. The data contract and strict free-time fit remain unchanged.

## Two distinct checks

- **Correctness tests:** deterministic behavior, known context boundaries, legacy compatibility, UI/filter consistency. Generic examples prevent exact-title lookup fixes. These tests must pass.
- **Development quality benchmark:** 34 selected records from the earlier 88-listing exploratory sample. The benchmark accepts multiple reasonable labels for overlapping or under-specified activities and compares aggregate correct, wrong-specific and missed-specific counts with the frozen PR #125 outputs. Individual mismatches are diagnostic, not individual failures. The aggregate floors do not imply that the classifier is perfect.

Run from app: `npm test -- tests/event.categories.test.ts tests/event.category-quality.test.ts tests/discover.categories.test.ts`.

## Limitations and future evaluation

The 34 cases were selected after inspecting errors and include transcribed titles, summarized descriptions and missing fields; they are a development set, not a random or independently source-verified holdout. Do not report their score as overall SCU accuracy. Preserve the baseline and review label changes explicitly; do not loosen the benchmark merely to pass. Obtain a separate source-linked sample with original fields and two reviewer labels, stratified across campus sources and categories. Report per-category precision/recall, abstentions and uncertainty, and compare the old and new classifiers on identical inputs. The goal is fewer misleading category assignments while preserving recall, not eliminating Other. Source-derived categories and additional taxonomy changes require separate review.

## Iterative evaluation protocol

Before every classifier revision, freeze the current candidate and collect a new source-linked sample from different event sources. Label independently of classifier outputs, allowing multiple labels for legitimately overlapping activities. Run all saved development samples and the new sample on the same inputs; reject a candidate that worsens aggregate accuracy, wrong-specific classifications or missed-specific classifications on any sample. Once used for tuning, the new sample becomes development data. Keep collecting fresh data; no development score is a production accuracy estimate. Preserve source URLs, missing fields, classification outputs and the compared commits. Deduplicate titles and series where possible, and flag correlated sessions. Do not automatically merge or change taxonomy when a score improves.

The three JSON samples in docs/evidence contain 52, 49 and 22 additional source-linked records (123 total). The test also retains the earlier 34 development cases. The original 88-row exploratory corpus was not fully archived, so only its retained 34 cases can be rerun without reconstruction. The fresh samples include recurring and historical programs and are not live import candidates. The aggregate quality floors in event.category-quality.test.ts are provisional development safeguards, subject to reviewed changes when the dataset or taxonomy changes.

The fourth sample adds 19 records from climate programming, law, cultural education and teaching workshops. Continue collecting fresh sources after tuning; retain failures rather than deleting examples. All four sample floors are checked separately, which prevents an improvement on one source batch from masking a regression on another batch. Individual predictions remain flexible.

The fifth sample adds 21 recreation, club sport and alumni records. Individual batch floors now allow small changes (at most the documented tolerance); the combined source-linked benchmark preserves overall correct and error counts. This avoids freezing every prediction in a batch that temporarily reaches 100%. These thresholds are development safeguards, not an assertion of production accuracy. Always evaluate a new batch before revising the floors; record any tradeoffs. The five JSON samples plus the 34 retained development cases total 197 rerunnable records.

### Quality gate vs. release judgment

The frozen reference for the five source-linked batches is 162/163 acceptable, zero misleading specific labels, one missed specific label. Because these records have been used to guide development, requiring the identical score as a hard CI floor would overfit. The combined CI floor permits up to three fewer correct records (159/163), two wrong-specific labels and four missed-specific labels, while the separate batch floors limit concentrated degradation. These are explicit provisional tolerances, not release targets. Every candidate comparison must still report all changes against the actual frozen reference and a new unseen sample; a passing quality gate alone is insufficient evidence for merging. Preserve the remaining Malley Bash miss as a diagnostic rather than hard-coding it.

### Sixth sample and compile fix

The sixth archived sample contains 56 previously unseen titles (deduplicated against the five archived JSON datasets). The frozen pre-tuning classifier achieved 43/56; this candidate achieves 52/56 after tuning, so the latter is a development score. SCU's reunion schedule supplies publisher categories for 42 records, manually mapped to acceptable SideQuest labels. The sample is heavily reunion-weighted, not representative. The TypeScript narrowing fix guards against a social venue in a non-social list; it has no runtime effect. New combined CI floors retain bounded tolerances and do not replace independent evaluation.

## Eight-category benchmark review (December 6)

Reviewed all 253 archived records for the Faith & spirituality taxonomy. 21 expected-label sets changed; prior acceptable labels are retained in JSON or Git history, and historical prediction arrays are unchanged. Explicit worship now expects Faith; hybrid religious/cultural/social/educational activities allow reasonable alternatives. Do not compare seven-category scores to eight-category scores without mapping the label space. The archived reference before and after this candidate is 244/253 and 248/253. The new 24-record sample scores 19/24 before tuning and 23/24 after tuning. Source pages include historical and recurring events; text is paraphrased and judgments have one reviewer. These are development results, not production accuracy. Keep prior quality floors where feasible; new batch and combined floors tolerate individual mistakes. No icon, art, UI, ingestion, or schema changes.

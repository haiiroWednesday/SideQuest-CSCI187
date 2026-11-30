# Event category quality

The category is a provisional display/filter suggestion, not verified organizer metadata. The seven category IDs, data contract and strict free-time fit remain unchanged.

## Two distinct checks

- **Correctness tests:** deterministic behavior, known context boundaries, legacy compatibility, UI/filter consistency. Generic examples prevent exact-title lookup fixes. These tests must pass.
- **Development quality benchmark:** 34 selected records from the earlier 88-listing exploratory sample. The benchmark accepts multiple reasonable labels for overlapping or under-specified activities and compares aggregate correct, wrong-specific and missed-specific counts with the frozen PR #125 outputs. Individual mismatches are diagnostic, not individual failures. The aggregate floors do not imply that the classifier is perfect.

Run from app: `npm test -- tests/event.categories.test.ts tests/event.category-quality.test.ts tests/discover.categories.test.ts`.

## Limitations and future evaluation

The 34 cases were selected after inspecting errors and include transcribed titles, summarized descriptions and missing fields; they are a development set, not a random or independently source-verified holdout. Do not report their score as overall SCU accuracy. Preserve the baseline and review label changes explicitly; do not loosen the benchmark merely to pass. Obtain a separate source-linked sample with original fields and two reviewer labels, stratified across campus sources and categories. Report per-category precision/recall, abstentions and uncertainty, and compare the old and new classifiers on identical inputs. The goal is fewer misleading category assignments while preserving recall, not eliminating Other. Source-derived categories and additional taxonomy changes require separate review.

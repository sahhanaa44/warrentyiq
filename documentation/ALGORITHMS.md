# Algorithms

All engines are implemented in `intelligence-service/` (Python) and run on the synthetic dataset produced by `gen_data.py`. The landing-page lab re-implements FP-Growth, TF-IDF similarity and the reliability index in TypeScript (`frontend/src/lib/engines.ts`) so visitors can try them in the browser.

## 1. FP-Growth (central algorithm) — `fpgrowth.py`
Each claim is a transaction of its failure symptoms. Steps, as implemented: count item frequencies → drop items below minimum support → order items by descending frequency → insert transactions into the FP-tree while maintaining header-table links → for each item (least frequent first) collect its **conditional pattern base** (prefix paths weighted by node count) → build a **conditional FP-tree** → recurse to emit frequent itemsets → derive association rules with support, confidence and lift.
- Filters: category, product, manufacturer, date range, minimum support/confidence/lift, maximum length.
- Interpretation text for each rule is generated from its calculated numbers only. Lift > 1 means co-occurrence above an independence baseline; **association is not causation**.
- Verified by unit tests: hand-computed example, identical output to Apriori on 600 claims at two thresholds, planted pattern recovered.

## 2. Apriori baseline — `fpgrowth.py`
Level-wise candidate generation with downward-closure pruning. `/algorithms/compare` runs both algorithms on 250/500/1000/2000 claims with the same thresholds, reports wall-clock time and candidate count, and checks the outputs are identical. Times are machine-dependent single runs.

## 3. TF-IDF + cosine similarity (duplicate detection) — `ml.py`
Description + product + symptoms are vectorised with TF-IDF (1–2-grams, sublinear TF). A new claim is compared with every claim; matches above a threshold are returned with the terms that contribute most to the dot product (the "why"). Similarity is advisory: officers mark a match duplicate or unrelated and the decision is audited; nothing is rejected automatically. `/similarity/pairs` finds near-identical pairs across the corpus (same product, different customers).

## 4. DBSCAN clustering — `ml.py`
Features: multi-hot symptoms + product family; 2-D PCA is used only for display. `eps` and `min_samples` are parameters; label −1 is noise.

## 5. XGBoost priority prediction — `ml.py`
Features: number of symptoms, critical symptoms, **earlier** claims on the same unit (no look-ahead), family, unit age. Stratified 75/25 split; accuracy, macro precision/recall/F1, confusion matrix and feature importance are computed on the held-out set. Priority labels in the demo data are synthetic (rule + 10 % noise), so the scores demonstrate the pipeline, not real-world accuracy.

## 6. Reliability index — `main.py: prod_stats`
`100 × (1 − [0.40·min(claims/unit ÷ 2, 1) + 0.20·critical-symptom share + 0.15·min(2·repeat-failure rate, 1) + 0.15·min(repair cost per unit ÷ 25 % of price, 1) + 0.10·min(max(recent growth, 0), 1)])`. Risk is the tercile of the index across products. A documented heuristic, not a validated reliability metric.

## 7. Emerging alerts — `main.py: emerging`
FP-Growth on the latest window versus the previous window (default 120 days each). A combination is flagged when its frequency rises by more than 25 % and 0.5 percentage points. Product, manufacturer and category claim counts are flagged at ≥ 35 % growth with ≥ 12 claims.

## Dataset — `gen_data.py`
Deterministic (seed 42): 1,400 customers, 15 fictional products, 5 fictional manufacturers, ~2,015 registered units, ~2,260 claims. Claims are generated per registered unit inside its warranty period, with planted combinations per category plus noise symptoms, status/priority/cost/resolution time distributions that depend on claim age and severity, and one planted recent batch issue (CoolMax 400, batch P-R01-B3).

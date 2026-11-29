# V7.3 numeric recognition

The identical 284 AI-assisted kill proposal fields were evaluated with both retained V7.2 browser captures and the V7.3 pair-scoped captures. A unique field counts as an overlap conflict when its two screenshot OCR values disagree. These are proposal-agreement measurements, not verified accuracy.

| Pipeline | Matches | Value mismatches | Overlap conflicts | Unresolved |
|---|---:|---:|---:|---:|
| V7.2 primary OCR | 233 | 7 | 7 | 37 |
| V7.3 primary OCR | 242 | 8 | 8 | 26 |
| V7.2 CNN consensus | 238 | 1 | 0 | 45 |
| V7.3 CNN consensus | 231 | 3 | 1 | 49 |
| V7.2 conservative OCR/CNN merge | 238 | 1 | 13 | 32 |
| V7.3 conservative OCR/CNN merge | 244 | 2 | 17 | 21 |

V7.3 adds projection-valley segmentation for clearly touching glyphs, uses the existing two CNN models only when both return a confident read, and retains disagreement as alternate evidence. It does not train a model. The benchmark also preserves the V7.2 model ablation counts: Tesseract 233 matches / 14 disagreements; CNN consensus 238 / 1; yellow-first 247 / 5; hybrid 243 / 1. Those counts compare with AI proposals only, and the yellow-first experiment remains isolated from the application scoring path.

See [V73_BENCHMARK_COMPARISON.csv](./V73_BENCHMARK_COMPARISON.csv) for capture-level results. Mismatching and unresolved field locations are represented in the private evaluation JSON; crop review remains private. No poster totals were supplied to recognition.

No claim of accuracy improvement is made: labels are AI-assisted proposals and no independently confirmed per-field ground truth exists.
## CNN and conservative merge comparison

| Pipeline | Matches | Mismatches | Conflicts | Unresolved |
|---|---:|---:|---:|---:|
| V7.2 CNN consensus | 238 | 1 | 0 | 45 |
| V7.3 CNN consensus | 231 | 3 | 1 | 49 |
| V7.2 conservative OCR/CNN merge | 238 | 1 | 13 | 32 |
| V7.3 conservative OCR/CNN merge | 244 | 2 | 17 | 21 |

The V7.3 OCR/CNN union reduces unresolved fields but increases conflicting or mismatching proposal fields relative to V7.2. This is not evidence of improved accuracy. For the explicit pair 4, placement 2, row 2 case, primary OCR reads 1 while both existing CNNs read 11 at high model confidence. The merged field remains conflicting, has no unique value, and cannot pass the scoring gate as 1. The remaining disagreement list is in the private evaluation workspace; reviewers should inspect original crops rather than choose the proposal.

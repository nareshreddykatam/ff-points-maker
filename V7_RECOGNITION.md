# V7 browser recognition assets

These weights are FF Points Maker project outputs trained locally for V6.2 and V6.3 using project-controlled data. The public assets contain ONNX graphs and weights. Original screenshots, roster exports, annotations, secrets and training caches are excluded. The V6 export used native Paddle weights and a locally constructed ONNX graph. ONNX Runtime Web is distributed under its upstream MIT license and pinned in package-lock.json.

| File                       | Bytes | Input                           |
| -------------------------- | ----: | ------------------------------- |
| scoreboard-centers.onnx    | 88735 | BGR 1 × 3 × 144 × 256           |
| kill-digit-cnn.onnx        | 84389 | grayscale glyph 1 × 1 × 26 × 20 |
| kill-digit-cnn-round2.onnx | 84396 | grayscale glyph 1 × 1 × 26 × 20 |

The beta uses single-threaded WASM CPU inference and falls back to existing Tesseract OCR. The matching ONNX Runtime WASM artifacts are copied from the pinned package on build. Recognition runs only on demand and uses no remote inference API.

V6.4 had zero complete real team rows. Local draft points are provisional and require complete reviewed rows. The existing versioned server verification process still governs shared results.

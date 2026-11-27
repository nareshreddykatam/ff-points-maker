import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  outputFileTracingIncludes: {
    "/ocr-assets/*": [
      "./node_modules/tesseract.js/dist/worker.min.js",
      "./node_modules/tesseract.js-core/*-lstm.wasm*",
      "./node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
    ],
  },
  experimental: { serverActions: { bodySizeLimit: "11mb" } },
};

export default config;

import assert from "node:assert/strict";
import { test } from "node:test";
import { loadShadowDataset } from "./shadow-dataset.mjs";

test("shadow import lists missing input and ground-truth files before recognition", async () => {
  await assert.rejects(
    loadShadowDataset(".", { registry: "missing-registry-fixture.json" }, 1),
    /Incomplete shadow dataset: missing-registry-fixture\.json .*verifiedRoster, verifiedKills, verifiedPoints, matchCaptures/,
  );
});

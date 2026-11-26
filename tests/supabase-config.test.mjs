import assert from "node:assert/strict";
import test from "node:test";
import { readSupabaseConfig } from "../src/lib/supabase/config.ts";

test("accepts local Supabase configuration", () => {
  const url = "http://127.0.0.1:54321";
  assert.deepEqual(readSupabaseConfig(url, "test-key"), {
    url,
    publishableKey: "test-key",
  });
});

test("rejects missing config and endpoints with credentials or an unsupported scheme", () => {
  assert.throws(() => readSupabaseConfig(), /Set NEXT_PUBLIC/);
  assert.throws(
    () => readSupabaseConfig("https://example.test", " "),
    /Set NEXT_PUBLIC/,
  );
  assert.throws(
    () => readSupabaseConfig("https://user:pass@example.test", "test-key"),
    /without credentials/,
  );
  assert.throws(() => readSupabaseConfig("file:///tmp", "test-key"), /HTTP/);
});

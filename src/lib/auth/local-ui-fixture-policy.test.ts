import { test } from "node:test";
import assert from "node:assert/strict";
import { canUseLocalUiFixture } from "./local-ui-fixture-policy.ts";

test("local UI fixture requires explicit development opt-in on loopback", () => {
  assert.equal(
    canUseLocalUiFixture("development", "1", "127.0.0.1:3011", null),
    true,
  );
  assert.equal(
    canUseLocalUiFixture("production", "1", "127.0.0.1:3011", null),
    false,
  );
  assert.equal(
    canUseLocalUiFixture("development", "0", "127.0.0.1:3011", null),
    false,
  );
  assert.equal(
    canUseLocalUiFixture("development", "1", "localhost:3011", null),
    false,
  );
  assert.equal(
    canUseLocalUiFixture("development", "1", "127.0.0.1:3011", "example.com"),
    false,
  );
});

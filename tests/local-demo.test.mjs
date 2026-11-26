import assert from "node:assert/strict";
import test from "node:test";
import { allowsLocalDemo, isDemoRole } from "../src/lib/auth/demo.ts";

test("demo requires an explicit opt-in and the numeric loopback development host", () => {
  assert.equal(
    allowsLocalDemo("development", "1", "127.0.0.1:3002", null),
    true,
  );
  assert.equal(
    allowsLocalDemo("development", "1", "127.0.0.1:3002", "127.0.0.1:3002"),
    true,
  );
  for (const params of [
    ["production", "1", "127.0.0.1:3002", null],
    ["development", undefined, "127.0.0.1:3002", null],
    ["development", "1", "example.com:3002", null],
    ["development", "1", "127.0.0.1:3002", "example.com"],
  ])
    assert.equal(allowsLocalDemo(...params), false);
});

test("role selection only permits the three configured identities", () => {
  assert.ok(isDemoRole("owner") && isDemoRole("staff") && isDemoRole("admin"));
  assert.equal(isDemoRole("service_role"), false);
});

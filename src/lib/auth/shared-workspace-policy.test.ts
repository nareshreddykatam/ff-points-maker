import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isolatedWorkspaceUrl,
  sharedWorkspaceRoute,
} from "./shared-workspace-policy.ts";

test("shared sessions are scoped to the workspace segment", () => {
  assert.equal(sharedWorkspaceRoute("1", "/workspace/tournaments"), true);
  assert.equal(sharedWorkspaceRoute("1", "/workspaces"), false);
  assert.equal(sharedWorkspaceRoute("1", "/admin"), false);
  assert.equal(sharedWorkspaceRoute(undefined, "/workspace"), false);
});

test("shared endpoints must be canonical HTTPS Supabase origins", () => {
  const privateUrl = "https://privateproject.supabase.co";
  assert.equal(
    isolatedWorkspaceUrl("https://newproject.supabase.co", privateUrl),
    "https://newproject.supabase.co",
  );
  for (const url of [
    "http://newproject.supabase.co",
    "https://supabase.example",
    "https://newproject.supabase.co:123",
    "https://newproject.supabase.co/auth/v1",
    "https://newproject.supabase.co?mode=shared",
  ])
    assert.equal(isolatedWorkspaceUrl(url, privateUrl), null);
  assert.equal(
    isolatedWorkspaceUrl("https://newproject.supabase.co", undefined),
    null,
  );
});

import "server-only";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { allowsLocalDemo, isDemoRole } from "./demo";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { openSharedWorkspace } from "./shared-workspace";
import { canUseLocalUiFixture } from "./local-ui-fixture-policy";
import {
  createLocalUiFixtureClient,
  localUiFixtureUserId,
} from "./local-ui-fixture";

export async function requireSession(loginPath = "/login") {
  const request = await headers();
  if (
    canUseLocalUiFixture(
      process.env.NODE_ENV,
      process.env.FF_LOCAL_UI_FIXTURE,
      request.get("host"),
      request.get("x-forwarded-host"),
    )
  ) {
    return {
      client: createLocalUiFixtureClient() as unknown as SupabaseClient,
      sharedWorkspace: false as const,
      userId: localUiFixtureUserId,
      email: "fixture@example.invalid",
      demoRole:
        process.env.FF_LOCAL_UI_FIXTURE_ROLE === "admin" ? "admin" : "owner",
      localUiFixture: true as const,
    };
  }
  const client = await createSupabaseServerClient();
  const { data, error } = await client.auth.getClaims();
  if (
    (error || !data?.claims.sub) &&
    process.env.FF_SHARED_WORKSPACE === "1" &&
    request.get("x-ff-shared-workspace") === "1"
  )
    return openSharedWorkspace();
  const userId = data?.claims.sub;
  if (error || !userId) redirect(loginPath + "?notice=sign-in");
  const local = allowsLocalDemo(
    process.env.NODE_ENV,
    process.env.FF_LOCAL_DEMO,
    request.get("host"),
    request.get("x-forwarded-host"),
  );
  const role = request.get("x-ff-local-demo-role");
  const isDemoIdentity = data.claims.app_metadata?.ff_local_demo === true;
  if (isDemoIdentity && (!local || !isDemoRole(role)))
    redirect(loginPath + "?notice=sign-in");
  if (process.env.NODE_ENV === "production") {
    const ids = (process.env.FF_BETA_USER_IDS ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
    if (!ids.includes(userId)) redirect(loginPath + "?notice=beta");
  }
  return {
    client,
    sharedWorkspace: false as const,
    userId,
    email: data.claims.email,
    demoRole: local && isDemoRole(role) ? role : null,
    localUiFixture: false as const,
  };
}

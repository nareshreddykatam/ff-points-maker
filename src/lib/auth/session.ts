import "server-only";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { allowsLocalDemo, isDemoRole } from "./demo";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { openSharedWorkspace } from "./shared-workspace";

export async function requireSession() {
  const request = await headers();
  if (
    process.env.FF_SHARED_WORKSPACE === "1" &&
    request.get("x-ff-shared-workspace") === "1"
  )
    return openSharedWorkspace();
  const client = await createSupabaseServerClient();
  const { data, error } = await client.auth.getClaims();
  const userId = data?.claims.sub;
  if (error || !userId) redirect("/login?notice=sign-in");
  const local = allowsLocalDemo(
    process.env.NODE_ENV,
    process.env.FF_LOCAL_DEMO,
    request.get("host"),
    request.get("x-forwarded-host"),
  );
  const role = request.get("x-ff-local-demo-role");
  const isDemoIdentity = data.claims.app_metadata?.ff_local_demo === true;
  if (isDemoIdentity && (!local || !isDemoRole(role)))
    redirect("/login?notice=sign-in");
  if (process.env.NODE_ENV === "production") {
    const ids = (process.env.FF_BETA_USER_IDS ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
    if (!ids.includes(userId)) redirect("/login?notice=beta");
  }
  return {
    client,
    sharedWorkspace: false as const,
    userId,
    email: data.claims.email,
    demoRole: local && isDemoRole(role) ? role : null,
  };
}

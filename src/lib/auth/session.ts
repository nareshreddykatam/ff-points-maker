import "server-only";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { allowsLocalDemo, isDemoRole } from "./demo";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function requireSession() {
  const client = await createSupabaseServerClient();
  const { data, error } = await client.auth.getClaims();
  const userId = data?.claims.sub;
  if (error || !userId) redirect("/login?notice=sign-in");
  const request = await headers();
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
    userId,
    email: data.claims.email,
    demoRole: local && isDemoRole(role) ? role : null,
  };
}

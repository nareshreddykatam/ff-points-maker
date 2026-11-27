"use server";

import { redirect } from "next/navigation";
import { deploymentOrigin } from "@/lib/auth/deployment-origin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function signIn() {
  const client = await createSupabaseServerClient(true);
  const origin = deploymentOrigin();
  const { data, error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: new URL("/auth/callback", origin).href },
  });
  if (error || !data.url) redirect("/login?notice=provider");
  redirect(data.url);
}

export async function signOut() {
  const client = await createSupabaseServerClient(true);
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) redirect("/workspace/settings?notice=sign-out");
  redirect("/login");
}

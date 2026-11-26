"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function signIn() {
  const client = await createSupabaseServerClient(true);
  const origin = process.env.APP_ORIGIN ?? "http://127.0.0.1:3000";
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

"use server";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { setupEmail } from "./config";

export async function access(form: FormData) {
  const email = await setupEmail();
  const password = form.get("password");
  if (typeof password !== "string" || !password || password.length > 1024)
    redirect("/login/admin-setup?state=failed");
  const client = await createSupabaseServerClient(true);
  if (form.get("operation") === "register") {
    const { error } = await client.auth.signUp({ email, password });
    redirect("/login/admin-setup?state=" + (error ? "failed" : "verify"));
  }
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) redirect("/login/admin-setup?state=failed");
  const admin = await client.rpc("is_platform_admin");
  if (admin.data !== true || admin.error)
    redirect("/login/admin-setup?state=pending");
  redirect("/admin");
}

export async function requestPasswordReset() {
  const email = await setupEmail();
  const client = await createSupabaseServerClient(true);
  const { error } = await client.auth.resetPasswordForEmail(email, {
    redirectTo: "http://127.0.0.1:3012/auth/callback?purpose=admin-reset",
  });
  redirect("/login/admin-setup?state=" + (error ? "failed" : "reset-sent"));
}

export async function setPermanentPassword(form: FormData) {
  const email = await setupEmail();
  const password = form.get("newPassword");
  if (
    typeof password !== "string" ||
    password.length < 14 ||
    password.length > 128
  )
    redirect("/login/admin-setup?state=reset-invalid");
  const client = await createSupabaseServerClient(true);
  const { data, error } = await client.auth.getUser();
  if (error || data.user?.email !== email)
    redirect("/login/admin-setup?state=failed");
  const result = await client.auth.updateUser({ password });
  if (result.error) redirect("/login/admin-setup?state=reset-invalid");
  await client.auth.signOut({ scope: "global" });
  redirect("/login/admin-setup?state=reset-done");
}

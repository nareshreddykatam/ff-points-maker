"use server";

import { redirect } from "next/navigation";
import { deploymentOrigin } from "@/lib/auth/deployment-origin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const path = "/admin/login";
const credentials = (form: FormData) => ({
  email: String(form.get("email") ?? "").trim(),
  password: String(form.get("password") ?? ""),
});

export async function adminLogin(form: FormData) {
  const { email, password } = credentials(form);
  if (!email || email.length > 254 || !password || password.length > 128)
    redirect(path + "?notice=invalid");
  const client = await createSupabaseServerClient(true);
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (error) redirect(path + "?notice=invalid");
  const role = await client.rpc("is_platform_admin");
  if (role.data !== true || data.user.app_metadata.ff_local_demo === true) {
    await client.auth.signOut({ scope: "local" });
    redirect(path + "?notice=denied");
  }
  redirect("/admin");
}

export async function requestAdminRecovery(form: FormData) {
  const { email } = credentials(form);
  if (!email || email.length > 254) redirect(path + "?notice=invalid");
  const client = await createSupabaseServerClient(true);
  const { error } = await client.auth.resetPasswordForEmail(email, {
    redirectTo: deploymentOrigin() + "/auth/callback?purpose=admin-recovery",
  });
  redirect(
    error ? path + "?mode=forgot&notice=send-error" : path + "?notice=sent",
  );
}

export async function updateAdminPassword(form: FormData) {
  const { password } = credentials(form);
  if (password.length < 14 || password.length > 128)
    redirect(path + "?notice=recovery");
  const client = await createSupabaseServerClient(true);
  const { data } = await client.auth.getUser();
  const role = data.user && (await client.rpc("is_platform_admin"));
  if (
    !role ||
    role.data !== true ||
    data.user?.app_metadata.ff_local_demo === true
  )
    redirect(path + "?notice=denied");
  const { error } = await client.auth.updateUser({ password });
  if (error) redirect(path + "?notice=recovery-error");
  await client.auth.signOut({ scope: "global" });
  redirect(path + "?notice=updated");
}

export async function adminLogout() {
  const client = await createSupabaseServerClient(true);
  await client.auth.signOut({ scope: "local" });
  redirect(path);
}

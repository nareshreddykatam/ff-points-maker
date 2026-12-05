import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import Link from "next/link";
import {
  adminLogin,
  requestAdminRecovery,
  updateAdminPassword,
} from "./actions";
import { PasswordField } from "./password-field";

const notices: Record<string, string> = {
  invalid: "Check your email and password and try again.",
  denied: "This account does not have Super Admin access.",
  sent: "If this email is registered, open the recovery email in this browser.",
  "send-error":
    "The recovery request could not be sent. Wait a moment and try again.",
  updated: "Password updated. Sign in with your new password.",
  "recovery-error":
    "The password could not be updated. Try again or request a fresh link.",
};

export default async function AdminLogin({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; mode?: string }>;
}) {
  const { notice, mode } = await searchParams;
  const recovery = notice === "recovery" || notice === "recovery-error";
  const forgot = mode === "forgot";
  if (!notice && !forgot) {
    const client = await createSupabaseServerClient();
    const { data } = await client.auth.getClaims();
    const allowed = (process.env.FF_BETA_USER_IDS ?? "")
      .split(",")
      .map((id) => id.trim());
    if (
      data?.claims.sub &&
      data.claims.app_metadata?.ff_local_demo !== true &&
      (process.env.NODE_ENV !== "production" ||
        allowed.includes(data.claims.sub))
    ) {
      const role = await client.rpc("is_platform_admin");
      if (role.data === true) redirect("/admin");
    }
  }
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-5 px-4 py-8">
      <h1 className="page-title">
        {recovery
          ? "Set a new password"
          : forgot
            ? "Reset admin password"
            : "Super Admin sign-in"}
      </h1>
      {notice && notices[notice] && <p role="status">{notices[notice]}</p>}
      <form
        action={
          recovery
            ? updateAdminPassword
            : forgot
              ? requestAdminRecovery
              : adminLogin
        }
        className="panel grid gap-4"
      >
        {!recovery && (
          <label>
            Email
            <input
              className="w-full"
              type="email"
              name="email"
              autoComplete="email"
              maxLength={254}
              required
            />
          </label>
        )}
        {!forgot && <PasswordField recovery={recovery} />}
        <button className="action min-h-11">
          {recovery
            ? "Update password"
            : forgot
              ? "Email reset link"
              : "Sign in"}
        </button>
        <Link
          className="secondary min-h-11"
          href={
            forgot || recovery ? "/admin/login" : "/admin/login?mode=forgot"
          }
        >
          {forgot || recovery ? "Back to sign-in" : "Forgot password?"}
        </Link>
      </form>
    </main>
  );
}

import { setupEmail } from "@/app/login/admin-setup/config";
import { NextResponse } from "next/server";
import { deploymentOrigin } from "@/lib/auth/deployment-origin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code");
  const adminReset =
    new URL(request.url).searchParams.get("purpose") === "admin-reset";
  const adminRecovery =
    new URL(request.url).searchParams.get("purpose") === "admin-recovery";
  if (adminReset) await setupEmail();
  const origin = adminReset ? "http://127.0.0.1:3012" : deploymentOrigin();
  const respond = (path: string) =>
    NextResponse.redirect(new URL(path, origin), {
      headers: { "Cache-Control": "private, no-store" },
    });
  if (code) {
    const client = await createSupabaseServerClient(true);
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (!error)
      return respond(
        adminReset
          ? "/login/admin-setup?state=reset-password"
          : adminRecovery
            ? "/admin/login?notice=recovery"
            : "/workspace",
      );
  }
  return respond(
    adminRecovery
      ? "/admin/login?mode=forgot&notice=recovery-error"
      : "/login?notice=callback",
  );
}

import { NextResponse } from "next/server";
import { deploymentOrigin } from "@/lib/auth/deployment-origin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code");
  const origin = deploymentOrigin();
  const respond = (path: string) =>
    NextResponse.redirect(new URL(path, origin), {
      headers: { "Cache-Control": "private, no-store" },
    });
  if (code) {
    const client = await createSupabaseServerClient(true);
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (!error) return respond("/workspace");
  }
  return respond("/login?notice=callback");
}

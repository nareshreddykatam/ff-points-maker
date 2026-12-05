import { recognitionEnabled } from "@/lib/events/recognition-feature";
import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { readSupabaseConfig } from "@/lib/supabase/config";
import { allowsLocalDemo, demoCookie, isDemoRole } from "@/lib/auth/demo";

import { sharedWorkspaceRoute } from "@/lib/auth/shared-workspace-policy";
import { canUseLocalUiFixture } from "@/lib/auth/local-ui-fixture-policy";

export async function proxy(request: NextRequest) {
  if (
    /^\/(recognition-models|recognition-runtime)(\/|$)/.test(
      request.nextUrl.pathname,
    ) &&
    !recognitionEnabled
  )
    return new NextResponse(null, { status: 404 });
  request.headers.delete("x-ff-shared-workspace");
  request.headers.delete("x-ff-admin-session");
  request.headers.delete("x-ff-local-demo-role");
  if (
    canUseLocalUiFixture(
      process.env.NODE_ENV,
      process.env.FF_LOCAL_UI_FIXTURE,
      request.headers.get("host"),
      request.headers.get("x-forwarded-host"),
    )
  ) {
    const response = NextResponse.next({ request });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  if (
    sharedWorkspaceRoute(
      process.env.FF_SHARED_WORKSPACE,
      request.nextUrl.pathname,
    )
  ) {
    if (request.method === "POST") {
      const length = Number(request.headers.get("content-length"));
      if (!Number.isSafeInteger(length) || length < 1 || length > 4_000_000)
        return new NextResponse(
          "Workspace request exceeds the public upload limit.",
          { status: 413 },
        );
    }
    request.headers.set("x-ff-shared-workspace", "1");
    const response = NextResponse.next({ request });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  const pathname = request.nextUrl.pathname;
  if (pathname === "/admin/login") return NextResponse.next({ request });
  const adminArea = pathname === "/admin" || pathname.startsWith("/admin/");
  if (!adminArea && !sharedWorkspaceRoute("1", pathname))
    return NextResponse.next({ request });
  const { url, publishableKey } = readSupabaseConfig(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
  if (request.nextUrl.pathname === "/admin/demo")
    return NextResponse.next({ request });
  const local = allowsLocalDemo(
    process.env.NODE_ENV,
    process.env.FF_LOCAL_DEMO,
    request.headers.get("host"),
    request.headers.get("x-forwarded-host"),
  );
  if (
    local &&
    adminArea &&
    request.cookies.get("ffpm-admin-demo")?.value !== "1"
  ) {
    return NextResponse.redirect(
      new URL("/admin/demo", `http://${request.headers.get("host")}`),
    );
  }
  if (local && adminArea) request.headers.set("x-ff-admin-session", "1");
  let response = NextResponse.next({ request });
  const client = createServerClient(url, publishableKey, {
    ...(local && adminArea
      ? { cookieOptions: { name: "ffpm-admin-auth", path: "/admin" } }
      : {}),
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(updates, headers) {
        for (const { name, value } of updates) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of updates)
          response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers ?? {}))
          response.headers.set(name, value);
      },
    },
  });
  const demo = allowsLocalDemo(
    process.env.NODE_ENV,
    process.env.FF_LOCAL_DEMO,
    request.headers.get("host"),
    request.headers.get("x-forwarded-host"),
  );
  const { data } = await client.auth.getClaims();
  if (demo) {
    const selected = request.cookies.get(demoCookie)?.value;
    const role = adminArea
      ? "admin"
      : isDemoRole(selected) && selected !== "admin"
        ? selected
        : "owner";
    const prefix = `FF_DEMO_${role.toUpperCase()}`;
    const email = process.env[prefix + "_EMAIL"];
    const password = process.env[prefix + "_PASSWORD"];
    const identity = process.env[prefix + "_ID"];
    if (!email || !password || !identity) {
      return new NextResponse(
        "Local demo identities are missing. See README.md.",
        { status: 503 },
      );
    }
    if (data?.claims.sub !== identity) {
      const result = await client.auth.signInWithPassword({ email, password });
      if (result.error || result.data.user?.id !== identity) {
        return new NextResponse(
          "The local demo session could not be started.",
          { status: 503 },
        );
      }
    }
    request.headers.set("x-ff-local-demo-role", role);
    // Preserve refreshed cookies while forwarding the trusted local role.
    const next = NextResponse.next({ request });
    for (const cookie of response.cookies.getAll()) next.cookies.set(cookie);
    response = next;
  }
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/((?!_next/|ocr-assets/|favicon.ico).*)"] };

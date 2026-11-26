import { NextResponse } from "next/server";
import { allowsLocalDemo } from "@/lib/auth/demo";

function host(request: Request) {
  const value = request.headers.get("host");
  return allowsLocalDemo(
    process.env.NODE_ENV,
    process.env.FF_LOCAL_DEMO,
    value,
    request.headers.get("x-forwarded-host"),
  )
    ? value
    : null;
}

export async function GET(request: Request) {
  if (!host(request)) return new Response(null, { status: 404 });
  return new Response(
    '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Platform administration</title><body style="background:#0d1120;color:#edf1fc;font:16px system-ui;padding:10vw"><h1>Platform administration</h1><p>Use the isolated administrator identity for this local workspace.</p><form method="post"><button style="padding:12px">Open admin demo</button></form></body></html>',
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
      },
    },
  );
}

export async function POST(request: Request) {
  const target = host(request);
  if (!target) return new Response(null, { status: 404 });
  if (request.headers.get("origin") !== `http://${target}`)
    return new Response(null, { status: 403 });
  const response = NextResponse.redirect(`http://${target}/admin`, 303);
  response.cookies.set("ffpm-admin-demo", "1", {
    path: "/admin",
    httpOnly: true,
    sameSite: "strict",
  });
  return response;
}

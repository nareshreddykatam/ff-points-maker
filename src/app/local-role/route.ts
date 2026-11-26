import { NextResponse } from "next/server";
import { allowsLocalDemo, demoCookie, isDemoRole } from "@/lib/auth/demo";

export async function POST(request: Request) {
  const host = request.headers.get("host");
  if (
    !allowsLocalDemo(
      process.env.NODE_ENV,
      process.env.FF_LOCAL_DEMO,
      host,
      request.headers.get("x-forwarded-host"),
    )
  ) {
    return new NextResponse(null, { status: 404 });
  }
  if (request.headers.get("origin") !== `http://${host}`)
    return new NextResponse(null, { status: 403 });
  const role = String((await request.formData()).get("role"));
  if (!isDemoRole(role) || role === "admin")
    return new NextResponse(null, { status: 400 });
  const response = NextResponse.redirect(
    new URL(`http://${host}/workspace`),
    303,
  );
  response.cookies.set(demoCookie, role, {
    httpOnly: true,
    sameSite: "strict",
    path: "/",
  });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

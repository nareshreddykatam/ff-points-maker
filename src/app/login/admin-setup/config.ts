import "server-only";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

export async function setupEmail() {
  const request = await headers();
  if (
    request.get("host") !== "127.0.0.1:3012" ||
    (request.get("x-forwarded-host") &&
      request.get("x-forwarded-host") !== "127.0.0.1:3012") ||
    process.env.APP_ORIGIN !== "http://127.0.0.1:3012" ||
    process.env.NEXT_PUBLIC_SUPABASE_URL !==
      "https://djfdmekbrgzblaydxtlo.supabase.co" ||
    !process.env.FF_LOCAL_ADMIN_SETUP_EMAIL
  )
    notFound();
  return process.env.FF_LOCAL_ADMIN_SETUP_EMAIL;
}

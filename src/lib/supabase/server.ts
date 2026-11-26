import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { readSupabaseConfig } from "./config";

export async function createSupabaseServerClient(writable = false) {
  const { url, publishableKey } = readSupabaseConfig(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
  const cookieStore = await cookies();
  const adminDemo =
    process.env.NODE_ENV === "development" &&
    (await headers()).get("x-ff-admin-session") === "1";

  return createServerClient(url, publishableKey, {
    ...(adminDemo
      ? { cookieOptions: { name: "ffpm-admin-auth", path: "/admin" } }
      : {}),
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (updates) => {
        if (!writable) return;
        for (const { name, value, options } of updates) {
          cookieStore.set(name, value, options);
        }
      },
    },
  });
}

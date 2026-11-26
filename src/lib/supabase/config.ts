export function readSupabaseConfig(url?: string, publishableKey?: string) {
  if (!url || !publishableKey?.trim()) {
    throw new Error(
      "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }

  const endpoint = new URL(url);
  if (
    !["https:", "http:"].includes(endpoint.protocol) ||
    endpoint.username ||
    endpoint.password
  ) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL must be an HTTP(S) URL without credentials.",
    );
  }

  return { url, publishableKey };
}

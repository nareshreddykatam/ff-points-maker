export function sharedWorkspaceRoute(
  enabled: string | undefined,
  pathname: string,
) {
  return (
    enabled === "1" &&
    (pathname === "/workspace" || pathname.startsWith("/workspace/"))
  );
}

export function isolatedWorkspaceUrl(
  candidate: string | undefined,
  privateUrl: string | undefined,
) {
  if (!candidate || !privateUrl) return null;
  try {
    const url = new URL(candidate);
    if (new URL(privateUrl).protocol !== "https:") return null;
    if (
      url.protocol !== "https:" ||
      !/^[a-z0-9]+\.supabase\.co$/.test(url.hostname) ||
      url.pathname !== "/" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.port
    )
      return null;
    return url.origin;
  } catch {
    return null;
  }
}

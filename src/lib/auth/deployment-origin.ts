import "server-only";

export function deploymentOrigin() {
  const configured = process.env.APP_ORIGIN;
  if (!configured && process.env.NODE_ENV !== "production")
    return "http://127.0.0.1:3000";
  if (!configured)
    throw new Error("APP_ORIGIN must be configured for production.");
  const url = new URL(configured);
  if (
    process.env.NODE_ENV === "production" &&
    (url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash ||
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
  )
    throw new Error("APP_ORIGIN must be the HTTPS beta origin.");
  return url.origin;
}

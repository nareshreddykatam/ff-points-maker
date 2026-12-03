export function canUseLocalUiFixture(
  environment: string | undefined,
  enabled: string | undefined,
  host: string | null,
  forwardedHost: string | null,
) {
  return (
    environment === "development" &&
    enabled === "1" &&
    !!host &&
    /^127\.0\.0\.1:\d{1,5}$/.test(host) &&
    (forwardedHost === null || forwardedHost === host)
  );
}

export const demoRoles = ["owner", "staff", "admin"] as const;
export type DemoRole = (typeof demoRoles)[number];
export const demoCookie = "ffpm-demo-role";

export function isDemoRole(value?: string | null): value is DemoRole {
  return demoRoles.some((role) => role === value);
}

export function allowsLocalDemo(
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

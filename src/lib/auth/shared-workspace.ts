import "server-only";
import { createClient } from "@supabase/supabase-js";
import { isolatedWorkspaceUrl } from "./shared-workspace-policy";

type SessionToken = { value: string; expires: number };
let token: SessionToken | undefined;
let pending: Promise<SessionToken> | undefined;

export async function openSharedWorkspace() {
  const url = isolatedWorkspaceUrl(
    process.env.FF_SHARED_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_URL,
  );
  const key = process.env.FF_SHARED_SUPABASE_PUBLISHABLE_KEY;
  const email = process.env.FF_SHARED_WORKSPACE_EMAIL;
  const password = process.env.FF_SHARED_WORKSPACE_PASSWORD;
  const userId = process.env.FF_SHARED_WORKSPACE_USER_ID;
  if (
    !url ||
    !key?.startsWith("sb_publishable_") ||
    !email ||
    !password ||
    !userId
  )
    throw new Error("The isolated development workspace is not configured.");
  const options = {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  };
  if (!token || token.expires <= Date.now() + 60_000) {
    pending ??= (async () => {
      const auth = createClient(url, key, options);
      const { data, error } = await auth.auth.signInWithPassword({
        email,
        password,
      });
      if (
        error ||
        !data.session ||
        data.user?.id !== userId ||
        data.user.app_metadata?.ff_shared_workspace !== true ||
        data.user.app_metadata?.ff_local_demo === true
      )
        throw new Error(
          "The isolated development workspace identity was rejected.",
        );
      return {
        value: data.session.access_token,
        expires: (data.session.expires_at ?? 0) * 1000,
      };
    })().finally(() => {
      pending = undefined;
    });
    token = await pending;
  }
  const value = token.value;
  const client = createClient(url, key, { accessToken: async () => value });
  const verify = await client.rpc("shared_workspace_is_isolated");
  if (verify.error || verify.data !== true)
    throw new Error("The shared database identity failed the isolation check.");
  return {
    client,
    userId,
    email: undefined,
    demoRole: null,
    sharedWorkspace: true as const,
    localUiFixture: false as const,
  };
}

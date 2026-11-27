import { signOut } from "../../login/actions";
import { requireSession } from "@/lib/auth/session";
import { updateProfile } from "./actions";

const notices: Record<string, string> = {
  saved: "Profile saved.",
  invalid: "Enter a display name of up to 80 characters.",
  error: "The profile could not be saved.",
  "sign-out": "Sign-out failed. Please try again.",
};

export default async function Settings({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { notice } = await searchParams;
  const { client, userId, email, demoRole, sharedWorkspace } =
    await requireSession();
  const { data, error } = await client
    .from("profiles")
    .select("display_name")
    .eq("user_id", userId)
    .single();
  return (
    <>
      <h1 className="mb-6 text-4xl font-black tracking-tight">Settings</h1>
      <section className="panel max-w-xl">
        <h2 className="mb-4 text-xl font-bold">Profile</h2>
        {demoRole ? (
          <p className="mb-4 text-zinc-300">Local demo profile</p>
        ) : (
          email && <p className="mb-4 break-all text-zinc-300">{email}</p>
        )}
        {notice && Object.hasOwn(notices, notice) && (
          <p role="status" className="mb-4">
            {notices[notice]}
          </p>
        )}
        {error ? (
          <p role="alert">Profile unavailable.</p>
        ) : (
          <form action={updateProfile} className="grid gap-4">
            <label>
              Display name
              <input
                name="display_name"
                maxLength={80}
                defaultValue={data.display_name ?? ""}
              />
            </label>
            <button className="action justify-self-start">Save profile</button>
          </form>
        )}
        {!demoRole && !sharedWorkspace && (
          <form action={signOut} className="mt-6">
            <button className="min-h-11 cursor-pointer font-semibold underline">
              Sign out
            </button>
          </form>
        )}
      </section>
    </>
  );
}

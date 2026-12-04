import { setupEmail } from "./config";
import { access, requestPasswordReset, setPermanentPassword } from "./actions";
export default async function AdminAccess({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  const email = await setupEmail();
  const { state } = await searchParams;
  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="page-title">Development administrator access</h1>
      <p>{email}</p>
      {state === "verify" && (
        <p role="status">
          Open the Supabase confirmation email, then return here to sign in.
        </p>
      )}
      {state === "pending" && (
        <p role="status">Signed in. Administrator access is pending.</p>
      )}
      {state === "failed" && (
        <p role="alert">
          The request failed. Check the password and email confirmation before
          trying again.
        </p>
      )}
      {state === "reset-sent" && (
        <p role="status">
          Open the reset link from the designated mailbox in this browser.
        </p>
      )}
      {state === "reset-done" && (
        <p role="status">Password updated. Sign in with your new password.</p>
      )}
      {(state === "reset-password" || state === "reset-invalid") && (
        <form action={setPermanentPassword} className="panel grid gap-4">
          {state === "reset-invalid" && (
            <p role="alert">Choose a new password with 14 to 128 characters.</p>
          )}
          <label>
            New password{" "}
            <input
              name="newPassword"
              type="password"
              autoComplete="new-password"
              minLength={14}
              maxLength={128}
              required
            />
          </label>
          <button className="action">Set permanent password</button>
        </form>
      )}
      <form action={requestPasswordReset}>
        <button className="secondary">Email password reset link</button>
      </form>
      <form action={access} className="panel grid gap-4">
        <label>
          Password
          <input required type="password" name="password" maxLength={1024} />
        </label>
        <button name="operation" value="register" className="secondary">
          Create test account
        </button>
        <button name="operation" value="login" className="action">
          Sign in
        </button>
      </form>
    </main>
  );
}

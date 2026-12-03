import { setupEmail } from "./config";
import { access } from "./actions";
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

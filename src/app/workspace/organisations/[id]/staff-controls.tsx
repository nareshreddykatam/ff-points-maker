"use client";

import { useActionState } from "react";

export function InvitationForm({
  send,
}: {
  send: (
    previous: { message: string; code?: string },
    form: FormData,
  ) => Promise<{ message: string; code?: string }>;
}) {
  const [state, action, pending] = useActionState(send, { message: "" });
  return (
    <form action={action} className="panel grid gap-4">
      <h2 className="text-xl font-bold">Invite staff</h2>
      <label>
        Google account email
        <input type="email" name="email" maxLength={254} required />
      </label>
      <button className="action justify-self-start" disabled={pending}>
        {pending ? "Creating invitation…" : "Create invitation code"}
      </button>
      {state.message && <p role="status">{state.message}</p>}
      {state.code && (
        <label>
          Invitation code
          <input
            value={state.code}
            readOnly
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}
    </form>
  );
}

export function RemoveStaff() {
  return (
    <button
      name="mode"
      value="remove"
      className="min-h-11 cursor-pointer text-red-300"
      onClick={(event) => {
        if (
          !window.confirm(
            "Remove this staff member and revoke their permissions?",
          )
        )
          event.preventDefault();
      }}
    >
      Remove staff
    </button>
  );
}

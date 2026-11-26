"use client";

export function RevokeGrant() {
  return (
    <button
      className="min-h-11 cursor-pointer text-red-300 underline"
      onClick={(event) => {
        if (!window.confirm("Revoke future access to this template?"))
          event.preventDefault();
      }}
    >
      Revoke access
    </button>
  );
}

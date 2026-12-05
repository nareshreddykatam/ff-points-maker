"use client";

import { useState } from "react";

export function PasswordField({ recovery }: { recovery: boolean }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="grid gap-2">
      <label htmlFor="admin-password">
        {recovery ? "New password" : "Password"}
      </label>
      <div className="flex gap-2">
        <input
          id="admin-password"
          className="min-w-0 flex-1"
          name="password"
          type={visible ? "text" : "password"}
          required
          minLength={recovery ? 14 : undefined}
          maxLength={128}
          autoComplete={recovery ? "new-password" : "current-password"}
        />
        <button
          type="button"
          className="secondary"
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}

"use client";

export function RemoveTeam({ name }: { name: string }) {
  return (
    <button
      name="mode"
      value="remove"
      className="min-h-11 cursor-pointer px-3 text-red-300"
      onClick={(event) => {
        if (!window.confirm(`Remove ${name} from future match rosters?`))
          event.preventDefault();
      }}
    >
      Remove
    </button>
  );
}

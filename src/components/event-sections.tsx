"use client";

import { useState, type ReactNode } from "react";

export function EventSections({
  sections,
  initial,
}: {
  sections: { name: string; content: ReactNode }[];
  initial?: string;
}) {
  const [selected, setSelected] = useState(initial ?? sections[0].name);
  const active =
    sections.find((section) => section.name === selected)?.name ??
    sections[0].name;
  return (
    <div className="space-y-4">
      <nav aria-label="Event sections" className="event-sections">
        {sections.map(({ name }) => (
          <button
            type="button"
            key={name}
            aria-pressed={active === name}
            onClick={() => setSelected(name)}
          >
            {name}
          </button>
        ))}
      </nav>
      {sections.map(({ name, content }) => (
        <div key={name} hidden={name !== active} className="min-w-0 space-y-4">
          {content}
        </div>
      ))}
    </div>
  );
}

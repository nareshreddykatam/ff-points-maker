"use client";

import { useState } from "react";
import {
  parseSlotList,
  validateSlots,
  type PastedSlot,
} from "@/lib/events/slot-list";

export function TournamentSlotPaste({
  action,
  capacity,
}: {
  action: (form: FormData) => Promise<void>;
  capacity: number;
}) {
  const [source, setSource] = useState("");
  const [slots, setSlots] = useState<PastedSlot[]>([]);
  const errors = slots.length ? validateSlots(slots, capacity) : [];
  return (
    <form action={action} className="grid gap-3">
      <label>
        Paste slot list
        <textarea
          rows={4}
          value={source}
          onChange={(event) => {
            setSource(event.target.value);
            setSlots([]);
          }}
        />
      </label>
      <button
        className="secondary justify-self-start"
        type="button"
        disabled={!source.trim()}
        onClick={() => setSlots(parseSlotList(source))}
      >
        Preview slots
      </button>
      {slots.map((slot, index) => (
        <label key={index}>
          Slot {slot.number}
          <input
            required
            maxLength={80}
            value={slot.name}
            onChange={(event) =>
              setSlots((current) =>
                current.map((item, i) =>
                  i === index ? { ...item, name: event.target.value } : item,
                ),
              )
            }
          />
        </label>
      ))}
      {!!errors.length && (
        <p role="alert" className="text-amber-200">
          {errors.join(" ")}
        </p>
      )}
      <input
        type="hidden"
        name="teams"
        value={slots.map((slot) => slot.name.trim()).join("\n")}
      />
      <button
        className="action justify-self-start"
        disabled={!slots.length || !!errors.length}
      >
        Register teams
      </button>
    </form>
  );
}

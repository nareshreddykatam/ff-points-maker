export type PastedSlot = { number: number; name: string };

export function validateSlots(slots: PastedSlot[], capacity: number) {
  const errors: string[] = [];
  const positions = new Set<number>();
  const names = new Set<string>();
  if (!slots.length) errors.push("Enter at least one team.");
  if (slots.length > capacity)
    errors.push("This list exceeds the " + capacity + "-team capacity.");
  for (const slot of slots) {
    if (
      !Number.isSafeInteger(slot.number) ||
      slot.number < 1 ||
      slot.number > capacity
    )
      errors.push("Slot " + slot.number + " is outside the allowed range.");
    if (positions.has(slot.number))
      errors.push("Slot " + slot.number + " appears more than once.");
    positions.add(slot.number);
    const name = slot.name.trim();
    if (!name || name.length > 80)
      errors.push(
        "Slot " + slot.number + " needs a team name of 1–80 characters.",
      );
    const key = name.normalize("NFKC").replace(/\s+/g, " ").toLowerCase();
    if (key && names.has(key))
      errors.push("Team " + name + " appears more than once.");
    names.add(key);
  }
  const missing = Array.from(
    { length: Math.min(capacity, slots.length) },
    (_, i) => i + 1,
  ).filter((position) => !positions.has(position));
  if (missing.length) errors.push("Missing slots " + missing.join(", ") + ".");
  return errors;
}

export function parseSlotList(source: string): PastedSlot[] {
  return source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, i) => {
      const numbered = /^(?:slot\s+)?(-?\d+)\s*[.):–—-]\s*(.*)$/i.exec(line);
      return numbered
        ? { number: Number(numbered[1]), name: numbered[2].trim() }
        : { number: i + 1, name: line };
    })
    .sort((a, b) => a.number - b.number);
}

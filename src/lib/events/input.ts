export const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function integer(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || !/^-?\d+$/.test(value)) return null;
  const parsed = Number(value);
  return parsed >= -2147483648 && parsed <= 2147483647 ? parsed : null;
}

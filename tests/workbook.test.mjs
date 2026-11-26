import assert from "node:assert/strict";
import test from "node:test";
import { readSheet } from "read-excel-file/node";
import { createSlotWorkbook } from "../src/lib/events/workbook.ts";

test("XLSX slots round-trip as text, including formula-like team names", async () => {
  const rows = [
    ["Round", "Group", "Slot", "Team"],
    ["Grand Final", "Group A", 1, "=1+1 & <Elite>"],
  ];
  assert.deepEqual(
    await readSheet(Buffer.from(createSlotWorkbook(rows)), 1),
    rows,
  );
});

"use client";

import { useState } from "react";

export function ImportPreview({
  action,
  existing,
}: {
  action: (form: FormData) => Promise<void>;
  existing: string[];
}) {
  const [cells, setCells] = useState<string[][]>([]);
  const [column, setColumn] = useState(0);
  const [skipHeader, setSkipHeader] = useState(true);
  const [error, setError] = useState("");
  const names = new Set(existing.map((name) => name.toLowerCase()));
  const rows = cells.slice(skipHeader ? 1 : 0).map((row, index) => {
    const name = (row[column] ?? "").trim();
    const duplicate = names.has(name.toLowerCase());
    names.add(name.toLowerCase());
    return {
      name,
      number: index + (skipHeader ? 2 : 1),
      issue: !name
        ? "Missing name"
        : name.length > 80
          ? "Name exceeds 80 characters"
          : duplicate
            ? "Duplicate team"
            : "",
    };
  });
  return (
    <div className="grid gap-3">
      <label>
        Excel workbook
        <input
          type="file"
          accept=".xlsx"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            setCells([]);
            setError("");
            setColumn(0);
            if (!file) return;
            if (
              !file.name.toLowerCase().endsWith(".xlsx") ||
              file.size > 2097152
            ) {
              setError("Choose an XLSX workbook up to 2 MB.");
              return;
            }
            try {
              const { readSheet } = await import("read-excel-file/browser");
              const content = await readSheet(file, 1);
              if (content.length > 5001) {
                setError(
                  "Split workbooks with over 5,000 data rows into smaller import batches.",
                );
                return;
              }
              setCells(
                content.map((row) =>
                  row.map((cell) => (cell === null ? "" : String(cell))),
                ),
              );
            } catch {
              setError("The first sheet could not be read.");
            }
          }}
        />
      </label>
      {error && (
        <p role="alert" className="text-amber-200">
          {error}
        </p>
      )}
      {!!cells.length && (
        <>
          <label>
            Team name column
            <select
              value={column}
              onChange={(e) => setColumn(Number(e.target.value))}
            >
              {Array.from(
                { length: Math.max(...cells.map((row) => row.length)) },
                (_, i) => (
                  <option key={i} value={i}>
                    {skipHeader && cells[0][i]
                      ? cells[0][i]
                      : `Column ${i + 1}`}
                  </option>
                ),
              )}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={skipHeader}
              onChange={(e) => setSkipHeader(e.target.checked)}
            />
            First row contains headings
          </label>
          <p>
            {rows.length} rows · {rows.filter((row) => row.issue).length}{" "}
            invalid
          </p>
          <div className="max-h-56 overflow-auto">
            <table className="w-full text-left">
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Team</th>
                  <th>Validation</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr className="border-t border-zinc-800" key={row.number}>
                    <td>{row.number}</td>
                    <td>{row.name}</td>
                    <td>{row.issue || "Ready"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form action={action}>
            <input
              type="hidden"
              name="teams"
              value={rows.map((row) => row.name).join("\n")}
            />
            <button
              className="action disabled:opacity-50"
              disabled={!rows.length || rows.some((row) => row.issue)}
            >
              Import teams
            </button>
          </form>
        </>
      )}
    </div>
  );
}

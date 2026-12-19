import Papa from "papaparse";

export const REQUIRED_COLUMNS = ["Failed?", "Customer Name", "Country Code", "Phone Number"] as const;
export const OUTPUT_COLUMNS = ["Name", "Country Code", "Phone Number"] as const;

export type TransformSuccess = { csvText: string; rowsUploaded: number; rowsAfterFilter: number };
export type TransformResult = TransformSuccess | { error: string };

function normalizedHeaders(headers: string[]) {
  return new Map(headers.map((header) => [header.trim(), header]));
}

export function transformFailedMessages(csvText: string): TransformResult {
  const parsed = Papa.parse<Record<string, string>>(csvText.replace(/^\uFEFF/, ""), {
    header: true,
    dynamicTyping: false,
    skipEmptyLines: "greedy",
  });
  if (parsed.errors.length) return { error: parsed.errors[0].message };

  const headers = normalizedHeaders(parsed.meta.fields ?? []);
  const missing = REQUIRED_COLUMNS.filter((column) => !headers.has(column));
  if (missing.length) return { error: `Missing required column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}` };

  const failedColumn = headers.get("Failed?")!;
  const nameColumn = headers.get("Customer Name")!;
  const countryColumn = headers.get("Country Code")!;
  const phoneColumn = headers.get("Phone Number")!;
  const rows = parsed.data.filter((row) => Object.values(row).some((value) => value.trim() !== ""));
  const failedRows = rows.filter((row) => row[failedColumn].trim().toLowerCase() === "yes");
  const data = failedRows.map((row) => ({ Name: row[nameColumn], "Country Code": row[countryColumn], "Phone Number": row[phoneColumn] }));
  return { csvText: `\uFEFF${Papa.unparse({ fields: [...OUTPUT_COLUMNS], data })}`, rowsUploaded: rows.length, rowsAfterFilter: data.length };
}

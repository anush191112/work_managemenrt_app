import { describe, expect, it } from "vitest";
import { transformFailedMessages } from "./transform";

describe("transformFailedMessages", () => {
  it("keeps failed rows, trims output columns, and preserves leading zeroes", () => {
    const result = transformFailedMessages("Phone Number,Country Code,Customer Name,Failed?,Extra\n00123,IN,Asha,Yes,x\n456,US,Noah,No,y\n");
    expect(result).toMatchObject({ rowsUploaded: 2, rowsAfterFilter: 1 });
    expect((result as { csvText: string }).csvText).toBe("\uFEFFName,Country Code,Phone Number\r\nAsha,IN,00123");
  });

  it("handles zero matches and commas or quotes inside names", () => {
    const result = transformFailedMessages('Phone Number,Country Code,Customer Name,Failed?\n9,IN,"Doe, ""The Boss""",Yes\n');
    expect(result).toMatchObject({ rowsUploaded: 1, rowsAfterFilter: 1 });
    expect((result as { csvText: string }).csvText).toContain('"Doe, ""The Boss"""');
    expect(transformFailedMessages("Phone Number,Country Code,Customer Name,Failed?\n9,IN,No,No\n")).toMatchObject({ rowsAfterFilter: 0 });
  });

  it("reports missing columns, ignores blank trailing lines, and strips a BOM", () => {
    expect(transformFailedMessages("\uFEFFPhone Number,Country Code,Customer Name\n9,IN,Asha\n\n")).toEqual({ error: "Missing required column: Failed?" });
    expect(transformFailedMessages("\uFEFFPhone Number , Country Code, Customer Name , Failed?\n000000000000001,IN,Asha, yes\n\n")).toMatchObject({ rowsUploaded: 1, rowsAfterFilter: 1 });
  });
});

import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { csvReport, xlsxReport } from "./report-files";

describe("Phase 7K spreadsheet exports", () => {
  const rows = [["Metric", "Value"], ["=HYPERLINK(\"x\")", 2000], ["\t+1", "रुग्ण"]];

  it("neutralizes formula-like text and preserves paise as a number in CSV", () => {
    expect(csvReport(rows)).toContain("\"'=HYPERLINK(\"\"x\"\")\",2000");
    expect(csvReport(rows)).toContain("\"'\t+1\",\"रुग्ण\"");
  });

  it("generates a workbook with inline text cells and exact numeric cells", () => {
    const zip = unzipSync(xlsxReport(rows));
    expect(zip["[Content_Types].xml"]).toBeDefined();
    expect(zip["xl/workbook.xml"]).toBeDefined();
    const sheet = strFromU8(zip["xl/worksheets/sheet1.xml"]!);
    expect(sheet).toContain('<c r="B2"><v>2000</v></c>');
    expect(sheet).toContain("&apos;=HYPERLINK");
    expect(sheet).toContain("रुग्ण");
    expect(sheet).not.toContain("<f>");
  });
});

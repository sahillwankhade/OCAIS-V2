import { strToU8, zipSync } from "fflate";

type Cell = string | number;
export type ReportRows = readonly (readonly Cell[])[];

function safeText(text: string) {
  return /^[\s\uFEFF]*[=+\-@＝＋－＠]/u.test(text) || /^[\t\r\n]/u.test(text) ? "'" + text : text;
}

export function csvReport(rows: ReportRows) {
  return "\uFEFF" + rows.map(row => row.map(cell => typeof cell === "number" ? String(cell)
    : '"' + safeText(cell).replaceAll('"', '""') + '"').join(",")).join("\r\n") + "\r\n";
}

function xml(text: string) {
  return Array.from(text).filter(char => char >= " " || "\t\r\n".includes(char)).join("")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

export function xlsxReport(rows: ReportRows) {
  // The report schema has at most three columns. Text cells are typed explicitly.
  const sheetRows = rows.map((row, i) => {
    const number = i + 1;
    const cells = row.map((cell, col) => {
      const address = String.fromCharCode(65 + col) + number;
      return typeof cell === "number"
        ? '<c r="' + address + '"><v>' + cell + '</v></c>'
        : '<c r="' + address + '" t="inlineStr"><is><t xml:space="preserve">' + xml(safeText(cell)) + '</t></is></c>';
    }).join("");
    return '<row r="' + number + '">' + cells + '</row>';
  }).join("");
  return zipSync({
    "[Content_Types].xml": strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
    "_rels/.rels": strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    "xl/workbook.xml": strToU8('<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="OCAIS" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    "xl/_rels/workbook.xml.rels": strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
    "xl/worksheets/sheet1.xml": strToU8('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + sheetRows + '</sheetData></worksheet>'),
  });
}

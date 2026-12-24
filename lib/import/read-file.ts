import * as XLSX from "xlsx";

/**
 * The first sheet of a statement as rows of displayed text. Handles real Excel files, CSV,
 * and tab-separated or HTML text saved with an .xls ending.
 */
export function readCells(file: ArrayBuffer, name: string): string[][] {
  const bytes = new Uint8Array(file);
  const excel = (bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf);
  // `dateNF` keeps Excel's default date format day-first. `raw` stops text being turned into dates.
  const book = excel
    ? XLSX.read(bytes, { type: "array", dateNF: "dd/mm/yyyy" })
    : XLSX.read(new TextDecoder("utf-8").decode(bytes), { type: "string", raw: true });
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet) throw new Error(`${name} has no rows.`);
  return XLSX.utils
    .sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: "", blankrows: true })
    .map((row) => row.map((cell) => String(cell ?? "").trim()));
}

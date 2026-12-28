// Turns a statement PDF on this computer into positioned text lines, so the layout can be studied without the PDF.
// Long numbers, emails and PANs are hidden, but YOU must still mask names, addresses and phone numbers.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { getDocument, PasswordResponses } from "pdfjs-dist/legacy/build/pdf.mjs";

/** Asks without showing what is typed. */
function askPassword(question: string): Promise<string> {
  process.stderr.write(question);
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const prompt = createInterface({ input: process.stdin, output: silent, terminal: true });
  return new Promise((resolve) =>
    prompt.question("", (answer) => {
      prompt.close();
      process.stderr.write("\n");
      resolve(answer);
    }),
  );
}

const mask = (text: string) =>
  text
    .replace(/\S+@\S+/g, "[email]")
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, "[pan]")
    .replace(/[\dXx*][\dXx* -]{7,}[\dXx*]/g, (run) => (run.replace(/[^\dXx*]/g, "").length >= 9 ? "[number]" : run));

async function main() {
  const [input, output = "samples/hdfc-card.txt"] = process.argv.slice(2);
  if (!input || !existsSync(input)) throw new Error("Name the PDF, such as: npx tsx scripts/pdf-text.ts ~/Downloads/statement.pdf");
  if (existsSync(output)) throw new Error(`${output} already exists. Move it away first.`);
  const task = getDocument({ data: new Uint8Array(readFileSync(input)), verbosity: 0 });
  task.onPassword = (answer: (password: string) => void, reason: number) => {
    void askPassword(reason === PasswordResponses.INCORRECT_PASSWORD ? "That password is wrong. Try again: " : "Password: ").then(answer);
  };
  const pdf = await task.promise;
  const lines: string[] = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    lines.push(`--- page ${number}`);
    const rows = new Map<number, { x: number; text: string }[]>();
    for (const item of (await (await pdf.getPage(number)).getTextContent()).items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const y = item.transform[5];
      // Text within 2 points of a line belongs to it.
      const row = [...rows.keys()].find((key) => Math.abs(key - y) <= 2) ?? y;
      rows.set(row, [...(rows.get(row) ?? []), { x: item.transform[4], text: item.str }]);
    }
    for (const [y, items] of [...rows].sort((a, b) => b[0] - a[0])) {
      lines.push(`${Math.round(y)} | ${items.sort((a, b) => a.x - b.x).map((item) => `${Math.round(item.x)}: ${mask(item.text)}`).join(" | ")}`);
    }
  }
  if (lines.length === pdf.numPages) throw new Error("This PDF has no text in it, so it is probably a scan and can't be read.");
  writeFileSync(output, lines.join("\n") + "\n", { flag: "wx", mode: 0o600 });
  console.log(`Wrote ${lines.length - pdf.numPages} lines to ${output}. Before sharing it, open it and mask your name, address, phone and anything else personal.`);
}

main().then(() => process.exit(0)).catch((error) => {
  console.error(error instanceof Error ? error.message : "The PDF could not be read.");
  process.exit(1);
});

import { requireUser } from "@/lib/auth";
import { transactionsCsv } from "@/lib/data/export";
import { getDb } from "@/lib/db";
import { today } from "@/lib/domain/dates";
import { download } from "@/lib/download";

export async function GET(): Promise<Response> {
  await requireUser();
  return download(await transactionsCsv(await getDb()), `khata-transactions-${today()}.csv`, "text/csv");
}

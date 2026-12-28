import { requireUser } from "@/lib/auth";
import { exportAll } from "@/lib/data/export";
import { getDb } from "@/lib/db";
import { today } from "@/lib/domain/dates";
import { download } from "@/lib/download";

export async function GET(): Promise<Response> {
  await requireUser();
  return download(JSON.stringify(await exportAll(await getDb())), `khata-backup-${today()}.json`, "application/json");
}

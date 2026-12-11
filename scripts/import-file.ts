// Imports a BHW export from the command line, the same way the Upload page does.
// Usage: npm run import-file -- path/to/export.json [--date 2026-12-08]
// --date: the day the file is from, for an older file imported late.
import "dotenv/config";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { importExport } from "@/modules/import/run";
import { db } from "@/lib/db";
import { isDayString } from "@/lib/dates";

async function main() {
  const args = process.argv.slice(2);
  const dateAt = args.indexOf("--date");
  const forDay = dateAt >= 0 ? args[dateAt + 1] : undefined;
  const path = args.find((a, i) => !a.startsWith("--") && (dateAt < 0 || i !== dateAt + 1));
  if (!path) throw new Error("Give the path of a JSON file");
  if (forDay !== undefined && !isDayString(forDay)) throw new Error("--date must look like 2026-12-08");
  const summary = await importExport({ fileName: basename(path), jsonText: readFileSync(path, "utf8"), forDay });
  console.log(JSON.stringify(summary, null, 2));
  await db.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await db.$disconnect();
  process.exit(1);
});

// Imports a BHW export from the command line, the same way the Upload page does.
// Usage: npm run import-file -- path/to/export.json
import "dotenv/config";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { importExport } from "@/modules/import/run";
import { db } from "@/lib/db";

async function main() {
  const path = process.argv[2];
  if (!path) throw new Error("Give the path of a JSON file");
  const summary = await importExport({ fileName: basename(path), jsonText: readFileSync(path, "utf8") });
  console.log(JSON.stringify(summary, null, 2));
  await db.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await db.$disconnect();
  process.exit(1);
});

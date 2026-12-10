// Sorts every thread into topics and accounts again (same as the button on the Settings page).
// Run with: npm run sort-threads
import "dotenv/config";
import { sortAllThreads } from "@/modules/matching/match";

const started = Date.now();
sortAllThreads()
  .then((n) => {
    console.log(`Sorted ${n} threads in ${Date.now() - started} ms`);
    process.exit(0);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

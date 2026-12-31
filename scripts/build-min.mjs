// Builds dist/maxplanner.min.js. Needs Bun: `bun run build:min`, or with node and the path of Bun in BUN.
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { sourceHash } from "./source-hash.mjs";

const OUT = "dist/maxplanner.min.js";
const bun = process.env.BUN || (process.versions.bun ? process.execPath : "bun");
const run = spawnSync(bun, ["build", "src/index.ts", "--outfile", OUT, "--format", "esm", "--minify"], { stdio: "inherit" });
if (run.error || run.status !== 0) {
  console.error(run.error?.code === "ENOENT" ? "Bun was not found" : `bun build failed (${run.error?.message ?? run.status})`);
  process.exit(1);
}
appendFileSync(OUT, `\n// source ${sourceHash()}\n`);
console.log(`${OUT}: done`);

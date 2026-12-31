// One number for everything the two files in dist/ are built from. Both carry it, so a file that was not rebuilt shows at once
// (tests/r45-dist-current.mjs), also without Bun.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

export function sourceHash() {
  const files = readdirSync("src", { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.(js|ts)$/.test(f.name))
    .map((f) => `${f.parentPath ?? f.path}/${f.name}`.replace(/\\/g, "/")).sort();
  const hash = createHash("sha256");
  for (const file of [...files, "packages/rs2b0t-api/index.js"])
    hash.update(`${file}\n${readFileSync(file, "utf8").replace(/\r\n/g, "\n")}\n`);
  return hash.digest("hex").slice(0, 16);
}

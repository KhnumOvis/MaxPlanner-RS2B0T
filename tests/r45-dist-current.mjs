// Both files in dist/ belong to the source as it is now. If this fails: bun run build:all
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { sourceHash } from "../scripts/source-hash.mjs";
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
for (const file of ["dist/maxplanner.js", "dist/maxplanner.min.js"])
  test(`${file} is up to date`, () => {
    const code = readFileSync(file, "utf8");
    assert.equal(code.match(/MaxPlanner v(\d+\.\d+\.\d+) for rev289/)?.[1], version, "version (bun run build:all)");
    assert.equal(code.match(/^\/\/ source ([0-9a-f]{16})\r?$/m)?.[1], sourceHash(), "built from other source (bun run build:all)");
  });

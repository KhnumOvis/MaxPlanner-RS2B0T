// The version is the same wherever it is written, and the Bun version GitHub uses is the one in the README.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const read = (file) => readFileSync(file, "utf8");
const pkg = JSON.parse(read("package.json"));

test("package.json, the script, its description and the changelog name the same version", () => {
  assert.equal(read("src/MaxPlanner.js").match(/MAXPLANNER_VERSION = "([^"]+)"/)?.[1], pkg.version);
  assert.equal(read("src/index.ts").match(/MaxPlanner v(\d+\.\d+\.\d+) for/)?.[1], pkg.version);
  assert.equal(read("CHANGELOG.md").match(/^## (\d+\.\d+\.\d+)/m)?.[1], pkg.version);
});

test("the README names the tools and the server files that GitHub uses", () => {
  const readme = read("README.md"), workflow = read(".github/workflows/checks.yml");
  assert.ok(readme.includes(`Bun ${pkg.packageManager.split("@")[1]}`));
  assert.ok(readme.includes(`Node.js ${workflow.match(/node-version: (\d+)/)[1]}`));
  assert.ok(readme.includes(workflow.match(/ref: ([0-9a-f]{40})/)[1]));
});

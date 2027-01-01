// Prints an older patch or test with today's file paths, so that it still works after the files moved. See docs/undo-patches.md.
// node scripts/old-paths.mjs docs/phase-c/patches/10.38.16-C15.patch | git apply -R
import { existsSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const file = process.argv[2];
if (!file) {
  console.error("usage: node scripts/old-paths.mjs <patch or test>");
  process.exit(2);
}
// Only what has really moved so far.
const moved = new Map(readFileSync(`${root}/docs/plan/MaxPlanner-Path-Map.csv`, "utf8").trim().split(/\r?\n/).slice(1).map((l) => l.split(","))
  .filter(([, from, to]) => from !== to && from.startsWith("src/") && existsSync(`${root}/${to}`)).map(([, from, to]) => [from, to]));
const now = (path) => moved.get(path) ?? path;

// `at` is the old place of the file that the line belongs to: relative imports count from there.
const translate = (line, at) => {
  const dir = posix.dirname(now(at));
  let out = line.replace(/(["'`])(\.\.?\/[^"'`\s$]+\.js)\1/g, (all, quote, path) => {
    const target = posix.join(posix.dirname(at), path);
    if (!target.startsWith("src/"))
      return all;
    const to = posix.relative(dir, now(target));
    return quote + (to.startsWith(".") ? to : `./${to}`) + quote;
  });
  for (const [from, to] of moved)
    out = out.replaceAll(from, to).replaceAll(`"${from.slice(4)}"`, `"${to.slice(4)}"`);
  return out;
};

const lines = readFileSync(file, "utf8").split("\n");
let at = "tests/x.mjs"; // the reviewers' tests were written for the tests folder
process.stdout.write(lines.map((line) => {
  at = line.match(/^diff --git a\/(\S+) /)?.[1] ?? line.match(/^--- a\/(\S+)/)?.[1] ?? at;
  return translate(line, at);
}).join("\n"));

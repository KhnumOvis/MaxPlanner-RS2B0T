// Every offline check in one go, on any system: `bun install` once, then `node scripts/check-all.mjs`. `quick` leaves out the
// trade simulations and the checks against the server's map. Those need CONTENT_ROOT=<folder of LostCityRS/Content>.
import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url)).replace(/\\/g, "/").replace(/\/$/, "");
const quick = process.argv.includes("quick") || !process.env.CONTENT_ROOT;
if (!existsSync(`${root}/node_modules/@rs2b0t/api`)) {
  console.error("node_modules is missing: run `bun install` first");
  process.exit(2);
}
if (!quick && !existsSync(`${process.env.CONTENT_ROOT}/maps`)) {
  console.error(`CONTENT_ROOT has no maps folder: ${process.env.CONTENT_ROOT}`);
  process.exit(2);
}
if (quick)
  console.log(`SKIP trade simulations and map checks: ${process.env.CONTENT_ROOT ? "quick" : "CONTENT_ROOT is not set"}`);

const env = { ...process.env };
if (quick)
  delete env.CONTENT_ROOT;
const cores = availableParallelism();
const tests = readdirSync(`${root}/tests`).filter((f) => /^r\d+.*\.mjs$/.test(f)).map((f) => `tests/${f}`);
const builds = [
  ["build", "node", ["scripts/build-bundle.mjs"]],
  ["build, small file", "bun", ["scripts/build-min.mjs"]]
];
const checks = [ // the longest ones first
  ["regression tests", "node", ["--test", "--test-reporter=tap", `--test-concurrency=${Math.max(2, Math.floor(cores / 2))}`, ...tests, "tests/phase-a.mjs"]],
  ...(quick ? [] : [7, 11, 23]).map((seed) => [`trades, seed ${seed}`, "bun", ["tests/phase5-trade.mjs", root], { SEED: String(seed), MP_PHASE_A: "1", ...(seed === 7 ? { MP_PHASE_A_FLEET: "1" } : {}) }]),
  // The same with the lag of the real game: late answers, late clicks, tabs that sleep too long
  ...(quick ? [] : [7, 11, 23]).map((seed) => [`trades in a slow game, seed ${seed}`, "bun", ["tests/phase5-trade.mjs", root], { SEED: String(seed), MP_SLOW: "1" }]),
  ...(quick ? [] : [["all trades with 300 ms lag", "bun", ["tests/phase5-trade.mjs", root], { MP_LAG: "300", MP_JIT: "300" }]]),
  ...(quick ? [] : [1, 2, 3]).map((n) => [`whole map, part ${n} of 3`, "node", ["--test", "--test-reporter=tap", "tests/whole-map.mjs"], { PART: `${n}/3` }]),
  ...(quick ? [] : [["cannon spots", "node", ["scripts/check-cannon-spots.mjs"]]]),
  ["phase2-plan", "bun", ["tests/phase2-plan.mjs", root]],
  ["types", "bun", ["x", "tsc", "--noEmit"]],
  ["names", "bun", ["scripts/check-names.mjs"]],
  ["2004 audit", "node", ["scripts/audit-2004.mjs"]],
  ["quest order", "node", ["scripts/check-quest-order.mjs"]],
  ...["phase01", "phase4-planner", "phase2-shop", "phase2-supply", "phase3", "phase7"].map((t) => [t, "bun", [`tests/${t}.mjs`, root]])
];

let bad = 0;
const run = ([name, cmd, args, extra = {}]) => new Promise((done) => {
  const at = Date.now();
  let out = "";
  const child = spawn(cmd, args, { cwd: root, env: { ...env, ...extra } });
  for (const stream of [child.stdout, child.stderr])
    stream.setEncoding("utf8").on("data", (text) => { out += text; });
  child.on("error", (err) => { out += `\n${err}`; done(report(name, 1, out, at)); });
  child.on("close", (code) => done(report(name, code, out, at)));
});

function report(name, code, out, at) {
  const lines = out.split("\n");
  const fails = lines.filter((l) => /^\s*not ok |^(FAIL|# fail [1-9])/.test(l) || /^(?!#).*(\b[1-9]\d* failed|fail=[1-9])/.test(l));
  const ok = code === 0 && fails.length === 0;
  const passed = lines.find((l) => /^# pass \d+/.test(l))?.slice(7) ?? (lines.filter((l) => /^PASS/.test(l)).length || "");
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${passed ? `: ${passed} passed` : ""} (${Math.round((Date.now() - at) / 1000)} s)`);
  if (!ok) {
    bad++;
    const end = lines.filter((l) => l.trim()).slice(-12);
    const detail = [];
    for (let i = 0; i < lines.length && detail.length < 30; i++) {
      if (/^\s*not ok |^(FAIL|# fail [1-9])/.test(lines[i])) {
        detail.push(lines[i]);
        for (let j = i + 1; j < lines.length && /^\s+/.test(lines[j]) && detail.length < 30; j++) {
          if (/^\s+(error|actual|expected|message):/.test(lines[j]))
            detail.push(lines[j]);
        }
      }
    }
    console.log((detail.length ? [...detail, ...(code ? end : [])] : (fails.length ? [...fails.slice(0, 20), ...(code ? end : [])] : end)).map((l) => `       ${l.trim().slice(0, 300)}`).join("\n"));
  }
}

for (const step of builds)
  await run(step);
// Several at a time: together they take about as long as the slowest one
const queue = [...checks];
await Promise.all(Array.from({ length: Math.min(4, Math.max(2, Math.floor(cores / 2))) }, async () => {
  while (queue.length)
    await run(queue.shift());
}));
console.log(bad ? `${bad} step(s) failed` : "all checks passed");
process.exit(bad ? 1 : 0);

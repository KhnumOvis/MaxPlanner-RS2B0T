// Every offline check in one go, on any system: `bun install` once, then `node scripts/check-all.mjs`. `quick` leaves out the
// trade simulations. Those need CONTENT_ROOT=<folder of LostCityRS/Content>, they read item data from it.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url)).replace(/\\/g, "/").replace(/\/$/, "");
const quick = process.argv.includes("quick") || !process.env.CONTENT_ROOT;
if (!existsSync(`${root}/node_modules/@rs2b0t/api`)) {
  console.error("node_modules is missing: run `bun install` first");
  process.exit(2);
}
if (!process.env.CONTENT_ROOT)
  console.log("SKIP trade simulations: CONTENT_ROOT is not set");

const tests = readdirSync(`${root}/tests`).filter((f) => /^r\d+.*\.mjs$/.test(f)).map((f) => `tests/${f}`);
const steps = [
  ["build", "node", ["scripts/build-bundle.mjs"]],
  ["2004 audit", "node", ["scripts/audit-2004.mjs"]],
  ["quest order", "node", ["scripts/check-quest-order.mjs"]],
  ["types", "bun", ["x", "tsc", "--noEmit"]],
  ["node tests", "node", ["--test", ...tests, "tests/phase-a.mjs"]],
  ...["phase01", "phase4-planner", "phase2-plan", "phase2-shop", "phase2-supply", "phase3", "phase7"].map((t) => [t, "bun", [`tests/${t}.mjs`, root]]),
  ...(quick ? [] : [7, 11, 23]).map((seed) => [`trades, seed ${seed}`, "bun", ["tests/phase5-trade.mjs", root], { SEED: String(seed), MP_PHASE_A: "1", ...(seed === 7 ? { MP_PHASE_A_FLEET: "1" } : {}) }])
];
let bad = 0;
for (const [name, cmd, args, env = {}] of steps) {
  const r = spawnSync(cmd, args, { cwd: root, encoding: "utf8", env: { ...process.env, ...env }, maxBuffer: 1 << 28 });
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}${r.error ?? ""}`;
  const fails = out.split("\n").filter((l) => /^(FAIL|not ok|# fail [1-9])/.test(l) || /\b[1-9]\d* failed|fail=[1-9]/.test(l));
  const ok = r.status === 0 && fails.length === 0;
  const passed = name.startsWith("trades") ? `${(out.match(/^PASS/gm) ?? []).length} passed` : (out.match(/^# pass \d+/m)?.[0] ?? "");
  console.log(`${ok ? "ok  " : "FAIL"} ${name} ${passed}`);
  if (!ok) {
    bad++;
    console.log((fails.length ? fails : out.trim().split("\n").slice(-12)).slice(0, 12).map((l) => `       ${l.slice(0, 300)}`).join("\n"));
  }
}
console.log(bad ? `${bad} step(s) failed` : "all checks passed");
process.exit(bad ? 1 : 0);

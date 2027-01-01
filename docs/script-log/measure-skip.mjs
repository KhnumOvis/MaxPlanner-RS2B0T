import fs from "node:fs";
let s = fs.readFileSync("tests/phase01.mjs", "utf8");
const m = s.lastIndexOf("console.log(`${PROJ}: ${pass} passed");
s = s.slice(0, m) + `
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
await test("measure skip", async () => {
  const PER = Number(process.env.PER); const rows = [];
  for (let run = 0; run < Number(process.env.RUNS ?? 12); run++) {
    const l = () => 10 + Math.floor(rnd() * 60), at = [T(3093,3243), T(3185,3440), T(2946,3369), T(3254,3420)][run % 4];
    world({ me: at, xp: { ...melee(l()), fishing: xpFor(l()), mining: xpFor(l()), woodcutting: xpFor(l()), cooking: xpFor(l()), firemaking: xpFor(l()), smithing: xpFor(l()), crafting: xpFor(l()), fletching: xpFor(l()), thieving: xpFor(l()), agility: xpFor(l()) },
      bank: new Map([[995, 50000], [303, 1], [305, 1], [309, 1], [311, 1], [314, 2000], [307, 1], [313, 500], [1265, 1], [1267, 1], [1351, 1], [1349, 1], [590, 1], [946, 1], [379, 300], [1511, 100], [1521, 100], [317, 100], [335, 50], [2347, 1], [436, 60], [438, 60]]) });
    api.ChatDialog.isMainMakePanel = () => false;
    let statusAt = "", walking = false, pressAt = 0, pressed = 0, wasWalking = false, taken = 0, cpu0 = 0;
    console.log("RUN", run); try { await withPage(async (bot) => {
      W.walk = async (dest, radius) => {
        const f = (t) => T(t.x, t.z > 6400 ? t.z - 6400 : t.z);
        walking = true; try { for (let left = flat(f(W.me), f(dest)); left > 0; left -= 4) { advance(PER * Math.min(4, left)); W.lastAlive = clock; bot.onPaint(canvas()); if (dest.x === W.me.x && dest.z === W.me.z) return true; } } finally { walking = false; }
        if (cheb(W.me, dest) > radius || !reach(dest)) W.me = T(dest.x, dest.z, dest.level ?? 0);
        return true;
      };
      const orig = bot.giveUpTask; bot.giveUpTask = function (k) { taken = clock; return orig.call(this, k); };
      W.onTime = () => { if (pressAt && clock >= pressAt && bot.skipKey() && !bot.isSkipLocked()) { pressAt = 0; pressed = clock; statusAt = bot.mode + ": " + bot.status; wasWalking = walking; bot.onLogButton("skip"); } };
      for (let k = 0; k < 10; k++) {
        pressAt = clock + 15000 + rnd() * 600000; pressed = 0; taken = 0; let from = "";
        for (let i = 0; i < 6000 && !pressed; i++) await bot.loop();
        if (!pressed) break;
        from = bot.skipRequest?.key; cpu0 = performance.now();
        for (let i = 0; i < 6000 && bot.isSkipLocked(); i++) await bot.loop();
        if (bot.isSkipLocked()) { console.log("LOCKED", bot.mode, bot.status); break; }
        rows.push({ statusAt, now: bot.status, walk: wasWalking, take: taken ? (taken - pressed) / 1000 : null, all: (clock - pressed) / 1000, pick: taken ? (clock - taken) / 1000 : null, cpu: performance.now() - cpu0, from, to: bot.skipKey(), mode: bot.mode });
      }
    }); } catch (e) { console.log("THREW " + e.message + " " + (e.stack ?? "").slice(0, 260).replace(/\s+/g, " ")); }
  }
  for (const r of rows.filter((r) => r.all > 20)) console.log("SLOW", JSON.stringify(r));
  const q = (a, p) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * p)]?.toFixed(1);
  const show = (n, a) => console.log(n.padEnd(34), "n", a.length, "avg", (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1), "median", q(a, .5), "90%", q(a, .9), "max", q(a, 1));
  show("all, press to new task s", rows.map((r) => r.all)); show("  walking when pressed", rows.filter((r) => r.walk).map((r) => r.all)); show("  not walking", rows.filter((r) => !r.walk).map((r) => r.all));
  show("  only finding the task", rows.filter((r) => r.pick !== null).map((r) => r.pick)); show("  waiting for the running step", rows.filter((r) => r.take !== null).map((r) => r.take)); show("  computing ms", rows.map((r) => r.cpu));
  console.log("came late", rows.filter((r) => r.take === null).length, "ended in done", rows.filter((r) => !r.to).length, "tasks", [...new Set(rows.map((r) => r.from))].join(", "));
});
` + s.slice(m);
fs.writeFileSync("tests/zz-measure.mjs", s);

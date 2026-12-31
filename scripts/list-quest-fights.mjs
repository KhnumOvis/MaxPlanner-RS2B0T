// Every place in src/quests where a fight can begin: `file | function | who`. The table docs/phase-c/fight-coverage.json has one
// row for each; tests/r26-quest-fights.mjs fails when one is missing.
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const DIR = fileURLToPath(new URL("../src/quests/", import.meta.url));
const FIGHT = /\b(questFightAndLoot|questSafespotFight|legFight|upFight|castOnNpc)\(|\["Attack"\]/;

export function questFights() {
  const out = [];
  for (const file of readdirSync(DIR).filter((f) => f.endsWith(".js") && f !== "helpers.js" && f !== "safespot.js").sort()) {
    const lines = readFileSync(DIR + file, "utf8").split("\n");
    let fn = "";
    const seen = {};
    lines.forEach((line, i) => {
      const m = line.match(/^(?:export )?(?:async )?function (\w+)/) ?? line.match(/^ {2}async (\w+)\(/) ?? line.match(/^export const (\w+_QUEST)\b/) ?? line.match(/^const (\w+) = (?:async )?\(/);
      if (m) {
        fn = m[1] === "step" ? `${fn}.step` : m[1];
        if (/^(async )?function (legFight|upFight)|^export async function (legFight|upFight)/.test(line))
          return;
      }
      if (!FIGHT.test(line) || /^\s*(\/\/|import)/.test(line))
        return;
      const n = seen[fn] = (seen[fn] ?? 0) + 1;
      out.push({ key: `${file.replace(".js", "")}:${fn}${n > 1 ? `#${n}` : ""}`, line: i + 1, text: lines.slice(i, i + 13).join(" ").replace(/\s+/g, " ") });
    });
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  for (const f of questFights())
    console.log(`${f.key} (${f.line}) ${f.text.slice(0, 210)}`);

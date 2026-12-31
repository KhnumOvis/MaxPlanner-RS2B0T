// Checks src/data/questOrder.js: every catalogue quest once, prerequisites earlier, enough quest points by then.
// Run via: node scripts/check-quest-order.mjs
import { readFileSync } from "node:fs";

globalThis.MAXPLANNER_UNTESTED_QUESTS = true;
const code = ["quests", "questOrder"]
  .map((f) => readFileSync(new URL(`../src/data/${f}.js`, import.meta.url), "utf8").replace(/^import .*$/gm, "").replace(/^export /gm, ""))
  .join("\n");
const { QUEST_CATALOG, QUEST_ORDER, normQuest, questPointsOf, questRank } = new Function(`class Tile {}\n${code}\nreturn { QUEST_CATALOG, QUEST_ORDER, normQuest, questPointsOf, questRank };`)();

const problems = [];
const ids = QUEST_ORDER.map(([id]) => id);
for (const id of ids) {
  if (ids.indexOf(id) !== ids.lastIndexOf(id))
    problems.push(`${id} is listed twice`);
  if (!QUEST_CATALOG.some((q) => q.aioId === id))
    problems.push(`${id} is not in the catalogue`);
}
let points = 0;
const done = new Set;
for (const quest of [...QUEST_CATALOG].sort((a, b) => questRank(a) - questRank(b))) {
  if (!ids.includes(quest.aioId))
    console.log(`note: ${quest.aioId} is not listed, placed at ${questRank(quest).toFixed(1)}`);
  for (const name of quest.prereqQuests ?? []) {
    if (QUEST_CATALOG.some((q) => normQuest(q.name) === normQuest(name)) && !done.has(normQuest(name)))
      problems.push(`${quest.name} comes before its prerequisite ${name}`);
  }
  if (points < (quest.questPoints ?? 0))
    problems.push(`${quest.name} needs ${quest.questPoints} points, only ${points} by then`);
  points += questPointsOf(quest.aioId);
  done.add(normQuest(quest.name));
}
console.log(problems.length ? problems.join("\n") : `quest order ok: ${done.size} quests, ${points} points`);
process.exit(problems.length ? 1 : 0);

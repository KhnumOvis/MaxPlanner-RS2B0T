// src/services/unlockPath.js: What an account still has to do until a shop lets it in, quests before the quest included
import { QUEST_CATALOG, normQuest } from "../data/quests.js";
import { SHOP_QUESTS } from "../data/shops.js";

var QUEST_BY_NAME = new Map(QUEST_CATALOG.map((q) => [normQuest(q.name), q]));

// What a quest, a quest point and a combat level count for, next to 1 for every 10,000 XP. Estimates, only to compare bots.
var PATH_QUEST = 5;
var PATH_POINT = 3;
var PATH_COMBAT = 3;

// A quest and all that come before it, the first one first.
export function questChain(name, seen = new Set()) {
  const key = normQuest(name);
  if (seen.has(key))
    return [];
  seen.add(key);
  return [...(QUEST_BY_NAME.get(key)?.prereqQuests ?? []).flatMap((q) => questChain(q, seen)), key];
}

// The quests on the way to a shop. Every bot shares which of them it has done.
export var SHOP_PATH_QUESTS = [...new Set(SHOP_QUESTS.flatMap((q) => questChain(q)))];

function xpFor(level) {
  let sum = 0;
  for (let l = 1; l < level; l++)
    sum += Math.floor(l + 300 * 2 ** (l / 7));
  return Math.floor(sum / 4);
}

// `account` as from ownAccount() or sharedAccount(), with `combat`, its combat level.
// { quests, unsure, levels: [[skill, has, needs]], points, combat, effort }, or null if too little is known about it.
export function unlockPath(shop, account) {
  const levels = new Map();
  const quests = [];
  const unsure = []; // a bot with an older version does not say
  let points = shop.reqQp ?? 0, combat = 0;
  const level = (skill, needs) => levels.set(skill, Math.max(needs, levels.get(skill) ?? 0));
  if (shop.reqSkill)
    level(shop.reqSkill.skill, shop.reqSkill.level);
  const walk = (name) => {
    const key = normQuest(name), done = account.quest(key), quest = QUEST_BY_NAME.get(key);
    if (done || quests.includes(key) || unsure.includes(key))
      return;
    for (const before of quest?.prereqQuests ?? [])
      walk(before);
    (done === null ? unsure : quests).push(key);
    if (done === null)
      return;
    for (const [skill, needs] of Object.entries(quest?.skills ?? {}))
      level(skill, needs);
    points = Math.max(points, quest?.questPoints ?? 0);
    combat = Math.max(combat, quest?.combat ?? 0);
  };
  if (shop.reqQuest)
    walk(shop.reqQuest);
  const has = points > 0 ? account.questPoints() : 0;
  const short = [...levels].map(([skill, needs]) => [skill, account.level(skill), needs]);
  if (has === null || short.some(([, now]) => now === null))
    return null;
  const lacks = short.filter(([, now, needs]) => now < needs);
  const missing = { quests, unsure, levels: lacks, points: has < points ? [has, points] : null, combat: account.combat > 0 && account.combat < combat ? [account.combat, combat] : null };
  const effort = lacks.reduce((sum, [, now, needs]) => sum + (xpFor(needs) - xpFor(now)) / 10000, 0) + (quests.length + unsure.length) * PATH_QUEST
    + Math.max(0, points - has) * PATH_POINT + (missing.combat ? (combat - account.combat) * PATH_COMBAT : 0);
  return { ...missing, effort };
}

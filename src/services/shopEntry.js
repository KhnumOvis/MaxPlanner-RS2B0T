// src/services/shopEntry.js: Who is let into a shop: the one check for every bot, itself or another
import { Quests, Skills } from "@rs2b0t/api";
import { normQuest } from "../data/quests.js";

// What is known about an account. Each answer may be null: not known (yet), which never counts as let in.
export function ownAccount(bot) {
  return {
    level: (skill) => Skills.level(skill),
    quest: (name) => bot.isQuestConfirmedComplete(name) || (bot.questMap?.size > 0 ? false : null),
    questPoints: () => {
      const qp = Quests.points();
      return Number.isFinite(qp) ? qp : null;
    }
  };
}

// The same from what another bot shares: { levels, quests } as mergePeerSkillAndQuestTelemetry() returns it.
export function sharedAccount({ levels, quests } = {}) {
  return {
    level: (skill) => levels?.[skill] ?? null,
    quest: (name) => quests?.[normQuest(name)] ?? null, // a bot with an older version does not say
    questPoints: () => quests?.qp ?? null
  };
}

export const questTitle = (name) => name.replace(/(^|\s)(?!(?:in|of|the|and)\s)\w/g, (c) => c.toUpperCase());

// May this account go in? `shop` is an entry of SHOPS or a row of a table made from it.
// { open, known, text }: "open", "locked: needs 32 quest points" or "not known: needs 32 quest points".
export function shopEntry(shop, account) {
  const { skill, quest, qp } = shop.needs ?? { skill: shop.reqSkill, quest: shop.reqQuest, qp: shop.reqQp };
  const checks = [];
  if (skill) {
    const level = account.level(skill.skill);
    checks.push([level === null ? null : level >= skill.level, `level ${skill.level} ${skill.skill}`]);
  }
  if (quest)
    checks.push([account.quest(quest), questTitle(quest)]);
  if (qp) {
    const points = account.questPoints();
    checks.push([points === null ? null : points >= qp, `${qp} quest points`]);
  }
  const list = (result) => checks.filter(([ok]) => ok === result).map(([, need]) => need).join(" and ");
  const missing = list(false);
  if (missing)
    return { open: false, known: true, text: `locked: needs ${missing}` };
  const unsure = list(null);
  return unsure ? { open: false, known: false, text: `not known: needs ${unsure}` } : { open: true, known: true, text: "open" };
}

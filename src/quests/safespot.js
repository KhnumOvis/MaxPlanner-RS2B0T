// src/quests/safespot.js: Fights quest monsters with Ranged or Magic from tiles where they cannot reach us
import { ChatDialog, Equipment, Execution, Game, GroundItems, Inventory, Npcs, Reachability, Skills, Tile, Traversal } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile, rethrowStop } from "../core/abiHelpers.js";
import { meleeCombatLevel } from "../data/quests.js";
import { advanceQuestDialog, noteQuestStrike, questFightAndLoot, questLootGroundItems, questMayStrike, sustainQuestHp } from "./helpers.js";
import { AIR, ARROWS, BOWS, EARTH, FIRE, QUEST_SAFESPOTS, SAFESPOT_SPELLS, WATER, safespotSupplies } from "./safespotData.js";
export { QUEST_SAFESPOTS, safespotSupplies } from "./safespotData.js";

const DEATH = 560;
const BLAST_SPELLS = [ // never fetched for a safe spot, but used up when a quest had us bring them
  { name: "Fire Blast", level: 59, runes: { [DEATH]: 1, [FIRE]: 5, [AIR]: 4 } },
  { name: "Earth Blast", level: 53, runes: { [DEATH]: 1, [EARTH]: 4, [AIR]: 3 } },
  { name: "Water Blast", level: 47, runes: { [DEATH]: 1, [WATER]: 3, [AIR]: 3 } },
  { name: "Wind Blast", level: 41, runes: { [DEATH]: 1, [AIR]: 3 } }
];
const STAFF_RUNES = [[/^(staff of air|air battlestaff|mystic air staff)$/i, AIR], [/^(staff of water|water battlestaff|mystic water staff)$/i, WATER],
  [/^(staff of earth|earth battlestaff|mystic earth staff)$/i, EARTH], [/^(staff of fire|fire battlestaff|mystic fire staff)$/i, FIRE]];

// Ranged weapons that leave the other hand free for a shield. `ticks` between shots on rapid, `reach` in tiles.
const ONE_HANDED = [
  { name: "Rune knife", weapon: 868, ammo: 868, level: 40, attack: 25, strength: 24, ticks: 2, reach: 4 },
  { name: "Adamant knife", weapon: 867, ammo: 867, level: 30, attack: 15, strength: 14, ticks: 2, reach: 4 },
  { name: "Crossbow", weapon: 837, ammo: 877, level: 1, attack: 6, strength: 10, ticks: 6, reach: 10 }
];
const MAGIC_RANGE = 10;
const BOW_RANGE = 7;

// The strongest spell we can cast now; `reserve` holds back runes for something else, such as a teleport.
export function bestSafespotSpell(reserve = {}) {
  const worn = Equipment.items().map((i) => String(i?.name ?? ""));
  const free = STAFF_RUNES.filter(([re]) => worn.some((name) => re.test(name))).map(([, rune]) => rune);
  const spell = [...BLAST_SPELLS, ...SAFESPOT_SPELLS].find((s) => Skills.level("magic") >= s.level
    && Object.entries(s.runes).every(([id, qty]) => free.includes(Number(id)) || invCountById(Number(id)) >= qty + (reserve[id] ?? 0)));
  return spell?.name ?? null;
}

// Average damage per tick by the server's own formulas. Defence is the monster's (level + 9) x (bonus + 64).
export function shotDamage(level, attack, maxHit, ticks, defence) {
  const roll = (level + 9) * (attack + 64);
  const chance = roll > defence ? 1 - defence / (2 * roll) : roll / (2 * defence);
  return chance * maxHit / 2 / ticks;
}

// The one-handed ranged weapon that does most against `defence`, as { kit, damage }, or null. `count` tells what we have.
export function bestOneHanded(count, defence, minAmmo = 1) {
  const ranged = Math.min(Skills.level("ranged"), Skills.effective("ranged"));
  return ONE_HANDED.filter((k) => ranged >= k.level && count(k.weapon) >= 1 && count(k.ammo) >= minAmmo)
    .map((kit) => ({ kit, damage: shotDamage(ranged, kit.attack, Math.floor(((ranged + 9) * (kit.strength + 64) + 320) / 640), kit.ticks, defence) }))
    .sort((a, b) => b.damage - a.damage)[0] ?? null;
}

export const heldOrWorn = (id) => invCountById(id) + Equipment.items().filter((i) => i?.id === id).reduce((sum, i) => sum + (i.count ?? 1), 0);

// The best bow and arrows we carry or wear that go together.
export function pickBowKit() {
  const worn = Equipment.items().map((i) => i?.id);
  const has = (id) => worn.includes(id) || invCountById(id) > 0;
  for (const [bow, level, bestArrow] of BOWS) {
    if (Skills.level("ranged") < level || !has(bow))
      continue;
    for (let i = bestArrow; i >= 0; i--) {
      if (has(ARROWS[i]))
        return { bow, arrow: ARROWS[i] };
    }
  }
  return null;
}

// "magic", "ranged" or null: what this account can use against the entry with what it carries.
export function pickSafespotStyle(bot, entry, reserve = {}) {
  if (entry.styles.includes("magic") && Skills.level("magic") >= entry.minMagic && bestSafespotSpell(reserve))
    return "magic";
  if (entry.styles.includes("ranged") && Skills.level("ranged") >= entry.minRanged && pickBowKit())
    return "ranged";
  return null;
}

// The client gives the middle tile of a big monster; the server counts from its south-west corner.
export function cornerOf(npc) {
  const middle = npc.networkTile();
  const back = Math.floor(Math.max(1, npc.size ?? 1) / 2);
  return new Tile(middle.x - back, middle.z - back, middle.level);
}

// Distance between a tile and a monster.
export function gapTo(tile, npc) {
  const corner = cornerOf(npc);
  const size = Math.max(1, npc.size ?? 1);
  const axis = (p, start) => (p < start ? start - p : Math.max(0, p - (start + size - 1)));
  return Math.max(axis(tile.x, corner.x), axis(tile.z, corner.z));
}

// True when it stands beside the tile. Corner to corner does not count: monsters cannot hit diagonally.
function besideUs(tile, npc) {
  const corner = cornerOf(npc);
  const size = Math.max(1, npc.size ?? 1);
  const overX = tile.x >= corner.x && tile.x < corner.x + size;
  const overZ = tile.z >= corner.z && tile.z < corner.z + size;
  return gapTo(tile, npc) <= 1 && (overX || overZ);
}

export async function wearBowKit() {
  const kit = pickBowKit();
  for (const id of [kit?.bow, kit?.arrow]) {
    const item = Inventory.items().find((i) => i?.id === id);
    if (item) {
      await interactAny(item, ["Wield", "Wear", "Equip"]);
      await Execution.delayTicks(1);
    }
  }
  if (Game.combatMode() !== 1)
    Game.setCombatMode(1); // rapid
}

// Metal armour costs up to 65 Magic attack, enough to make every spell miss. Behind cover it is not needed.
const METAL_ARMOUR = /platebody|chainbody|platelegs|plateskirt|full helm|med helm|kiteshield|sq shield/i;

export async function shedMetalArmour(state) {
  let shed = false;
  for (const piece of Equipment.items().filter((i) => METAL_ARMOUR.test(String(i?.name ?? "")))) {
    if (invFree() === 0)
      break;
    if (await Equipment.unequip(piece.name)) {
      state.armour.push(piece.id);
      shed = true;
    }
  }
  return shed;
}

// Zero can also mean that the client has never seen a health bar.
export function questTargetGone(before, after) {
  if (!after || after.id !== before.id)
    return true;
  if (after.health !== 0)
    return false;
  // Public health transition first. Some clients also expose the internal maximum.
  return before.health > 0 || (Number.isFinite(after.snap?.totalHealth) && after.snap.totalHealth > 0);
}

// Back to normal after a fight or before a melee one: hit back again, and put on what was taken off.
export async function standDown(state) {
  if (!state)
    return;
  if (typeof Game.setAutoRetaliate === "function" && !Game.autoRetaliateOn?.())
    Game.setAutoRetaliate(true);
  const wear = [state.weapon, ...(state.armour ?? [])].filter(Boolean);
  Object.assign(state, { weapon: 0, armour: [], led: false, hp: null });
  for (const id of wear) {
    const item = Inventory.items().find((i) => i?.id === id);
    if (item) {
      await interactAny(item, ["Wield", "Wear", "Equip"]);
      await Execution.delayTicks(1);
    }
  }
}

// Drop-in for questFightAndLoot: same options and outcomes. Uses the safe spot when the table has one for this fight and
// we carry what it takes, and melee otherwise. `spell` forces one spell; `reserve` holds runes back.
export async function questSafespotFight(bot, aioId, fight, opts, { spell = null, reserve = {}, strict = false, oneHanded = null, staff = 0 } = {}) {
  const entry = QUEST_SAFESPOTS[aioId]?.find((e) => e.fight === fight);
  const key = `${aioId}:${fight}`;
  const state = bot.safespot?.key === key ? bot.safespot : (bot.safespot = { key, tile: 0, hits: 0, hp: null, waits: 0, walks: 0, led: false, shotAt: 0, intruderAt: 0, weapon: bot.safespot?.weapon ?? 0, armour: bot.safespot?.armour ?? [], meleeUntil: 0 });
  if (strict && (!entry || !spell && !oneHanded || state.exhausted)) {
    await standDown(state);
    bot.safespot = null;
    return "retreat_low_hp";
  }
  state.strict = strict;
  const strong = meleeCombatLevel((s) => Skills.level(s)) >= (entry?.meleeFrom ?? 0);
  let style = strict ? (oneHanded ? "one-handed" : "magic") : !entry || strong || Date.now() < state.meleeUntil ? null : spell ? "magic" : pickSafespotStyle(bot, entry, reserve);

  const near = () => Npcs.query().name(...[opts.npcNames].flat()).where((n) => (!opts.npcIds || opts.npcIds.includes(n?.id)) && !n.targetsAnotherPlayer())
    .withinOf(opts.anchorTile ?? localTile(), opts.radius ?? 14);
  const target = near().where((n) => n.targetsMe()).nearest() ?? near().nearest(); // finish the one that is after us

  if (strict && Game.autoRetaliateOn())
    Game.setAutoRetaliate(false);
  if (strict && !target && !ChatDialog.isOpen())
    return "no_target";
  // Arrows lie where the monster stood. Fetch them after the kill, or when the last one is gone.
  if (entry && (!target || !style) && GroundItems.query().where((g) => ARROWS.includes(g.id)).within(12).nearest() && BOWS.some(([bow]) => Equipment.items().some((i) => i?.id === bow))) {
    if (await questLootGroundItems(bot, { ids: ARROWS, radius: 12 }))
      return "looted";
  }
  if (!style || !target || ChatDialog.isOpen()) {
    if (!strict)
      await standDown(state);
    if (ChatDialog.isOpen()) {
      await advanceQuestDialog(bot, opts.dialogMatchers ?? [], { label: opts.label, fallbackFirstOption: false });
      return "dialog";
    }
    return await questFightAndLoot(bot, spell ? { ...opts, useMagicSpell: spell } : opts);
  }

  if (await sustainQuestHp(bot, opts.minFoodHp ?? 0.55)) {
    state.hp = null;
    return "fought";
  }
  if (Skills.hpFraction() < (opts.retreatHp ?? 0.3) && !bot.heldFood()) {
    if (!strict)
      await standDown(state);
    return "retreat_low_hp";
  }
  // The drop we came for goes first: another monster of the same kind may be waiting.
  if ((opts.lootIds?.length || opts.lootNameRe) && await questLootGroundItems(bot, { ids: opts.lootIds, nameRe: opts.lootNameRe, anchorTile: opts.anchorTile, radius: opts.radius })) {
    state.hp = null;
    return "looted";
  }

  if (!strict && !await questMayStrike(bot, target, opts.needs === "nothing" ? "nothing" : { ...(typeof opts.needs === "object" ? opts.needs : { needs: opts.needs }), weapon: false })) {
    await standDown(state);
    return "retreat_low_hp";
  }
  if (style === "ranged" && !Equipment.items().some((i) => i?.id === pickBowKit()?.bow)) {
    state.weapon = Equipment.items().find((i) => /sword|scimitar|axe|mace|dagger|hammer|halberd|spear/i.test(String(i?.name ?? "")))?.id ?? 0;
    const shield = Equipment.items().find((i) => /shield/i.test(String(i?.name ?? "")));
    if (shield)
      state.armour.push(shield.id); // a bow takes both hands
    await wearBowKit();
    return "fought";
  }
  const wanted = style === "one-handed" ? [oneHanded.weapon, oneHanded.ammo] : strict && staff ? [staff] : [];
  const unworn = wanted.find((id) => !Equipment.items().some((i) => i?.id === id) && invCountById(id) > 0);
  if (unworn) {
    await interactAny(Inventory.items().find((i) => i?.id === unworn), ["Wield", "Wear", "Equip"]);
    await Execution.delayTicks(1);
    if (style === "one-handed" && Game.combatMode() !== 1)
      Game.setCombatMode(1); // rapid
    return "fought";
  }
  if (style === "ranged")
    await wearBowKit(); // arrows picked up again
  if (Game.autoRetaliateOn())
    Game.setAutoRetaliate(false); // hitting back would walk us out of cover

  const tile = entry.tiles[state.tile];
  const label = opts.label ?? entry.npcs[0];
  if (!isWithinTile(tile, 0)) {
    const via = entry.via[state.tile];
    const next = via && !state.led ? via : tile;
    bot.status = `${label}: walking to the safe spot`;
    state.hp = null;
    await Traversal.walkResilient(next, { radius: 0, attempts: 1, timeoutMs: 9000 });
    if (isWithinTile(next, 0))
      state.led = true;
    else if (++state.walks >= 5)
      nextSafespot(bot, state, entry, "cannot get there");
    return "fought";
  }
  state.walks = 0;

  // Something else found us, and in most places only one monster can fight us at a time: it has to go first.
  const intruder = Npcs.query().where((n) => n.targetsMe() && n.index !== target.index && n.actions().includes("Attack")).within(2).nearest();
  if (!strict && intruder && !besideUs(tile, target)) {
    bot.status = `${label}: killing ${intruder.name} first`;
    state.hp = null;
    if (Date.now() - state.intruderAt > 6000) {
      state.intruderAt = Date.now();
      await interactAny(intruder, ["Attack"]);
    }
    await Execution.delayTicks(2);
    return "fought";
  }

  // It got to us: lead it round again, and give the spot up when that keeps failing.
  const hp = Skills.level("hitpoints") * Skills.hpFraction();
  const hurt = state.hp !== null && hp < state.hp && target.targetsMe();
  state.hp = hp;
  if (strict && besideUs(tile, target) && !entry.via[state.tile]) {
    nextSafespot(bot, state, entry, "within melee reach");
    return "fought";
  }
  if (besideUs(tile, target) && target.targetsMe() || hurt && !strict) {
    if (++state.hits >= (strict ? 3 : entry.maxHits ?? 6)) {
      nextSafespot(bot, state, entry, "it reaches us");
      return "fought";
    }
    if (besideUs(tile, target)) {
      state.led = false;
      const away = entry.via[state.tile] ?? opts.anchorTile;
      bot.status = `${label}: leading it round again`;
      await Traversal.walkResilient(away, { radius: entry.via[state.tile] ? 0 : 2, attempts: 1, timeoutMs: 6000 });
      state.led = !!entry.via[state.tile] && isWithinTile(away, 0);
      return "fought";
    }
  }

  const stepOut = strict && !!entry.stepOut?.[state.tile];
  const reach = style === "magic" ? MAGIC_RANGE : style === "one-handed" ? Math.min(oneHanded.reach, BOW_RANGE) : BOW_RANGE;
  const inSight = gapTo(tile, target) <= reach && Reachability.lineOfSight(tile, cornerOf(target), target.size ?? 1);
  // It comes after us at a tile per tick, so give it time. One that isn't after us never comes: the shot below wakes it.
  if (strict && !stepOut && !inSight && (target.targetsMe() || state.waits >= STRICT_WAIT_TICKS)) {
    if (++state.waits >= STRICT_WAIT_TICKS)
      nextSafespot(bot, state, entry, "no clear shot");
    await Execution.delayTicks(1);
    return "fought";
  }
  if (!stepOut && !inSight && target.targetsMe()) {
    bot.status = `${label}: waiting for it to come`;
    await Execution.delayTicks(1);
    if (++state.waits % 10 === 0) { // stuck out of sight: show ourselves and come back
      bot.status = `${label}: luring`;
      await Traversal.walkResilient(target.networkTile(), { radius: 2, attempts: 1, timeoutMs: 3000 });
      if (state.waits >= 60)
        nextSafespot(bot, state, entry, "it does not come into sight");
    }
    return "fought";
  }

  if ((style === "magic" || style === "one-handed") && await shedMetalArmour(state))
    return "fought";

  // In sight: shoot. Not yet interested in us: the first shot wakes it, wherever we have to stand for that.
  bot.status = `${label}: ${style === "magic" ? "casting" : "shooting"} from ${inSight || stepOut ? "the safe spot" : "a distance"}`;
  if (inSight) {
    state.waits = 0;
  } else {
    state.led = false;
    if (strict && !stepOut)
      state.waits += 5; // a few wake-up shots at most
  }
  try {
    if (style === "magic") {
      const activeSpell = spell ?? bestSafespotSpell(reserve);
      const spellDef = [...BLAST_SPELLS, ...SAFESPOT_SPELLS].find((s) => s.name === activeSpell);
      const probeRune = Number(Object.keys(spellDef?.runes ?? {}).find((id) => Number(id) !== AIR) ?? AIR);
      const runesBefore = invCountById(probeRune);
      const cast = await Game.castOnNpc(activeSpell, target);
      if (cast !== false)
        noteQuestStrike(bot, target);
      state.castFails = cast === false ? (state.castFails ?? 0) + 1 : 0;
      if (strict && state.castFails >= 3)
        nextSafespot(bot, state, entry, "cast failed");
      await Execution.delayTicks(inSight ? 5 : 3);
      if (stepOut) { // nothing left our hands: she stands where we cannot get a line to her
        state.misses = invCountById(probeRune) < runesBefore ? 0 : (state.misses ?? 0) + 1;
        if (state.misses >= 8)
          nextSafespot(bot, state, entry, "no clear shot from there");
      }
    } else {
      if (Date.now() - state.shotAt > 7000 || !inSight) {
        state.shotAt = Date.now();
        if (await interactAny(target, ["Attack"]))
          noteQuestStrike(bot, target);
      }
      await Execution.delayTicks(3);
    }
  } catch (err) { rethrowStop(err); bot.recordError("safespot:shoot", err); }
  // The quest may move on as soon as it is dead, without calling us again.
  const after = Npcs.query().where((n) => n.index === target.index).nearest();
  if (questTargetGone(target, after))
    await standDown(state);
  return "fought";
}

const STRICT_WAIT_TICKS = 15;

function nextSafespot(bot, state, entry, why) {
  const spot = entry.tiles[state.tile];
  Object.assign(state, { tile: state.tile + 1, hits: 0, hp: null, waits: 0, walks: 0, castFails: 0, misses: 0, led: false });
  const more = state.tile < entry.tiles.length;
  if (!more && state.strict) {
    state.exhausted = true;
    bot.log(entry.npcs[0] + ": no safe firing position, retreating");
    return;
  }
  bot.log(`safe spot ${spot.x}, ${spot.z} for ${entry.npcs[0]}: ${why} - ${more ? "trying the next one" : "fighting hand to hand"}`);
  if (!more)
    Object.assign(state, { tile: 0, meleeUntil: Date.now() + 10 * 60000 });
}

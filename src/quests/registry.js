// src/quests/registry.js: Phase 0-4 Native Quest Registry — 34 Native Quests, 67+ QP Total
import { RUNE_MYSTERIES_QUEST } from "./runemysteries.js";
import { DRUIDIC_RITUAL_QUEST } from "./druidicritual.js";
import { PRIEST_IN_PERIL_QUEST } from "./priestperil.js";
import { WATERFALL_QUEST } from "./waterfall.js";
import { DRAMEN_STAFF_QUEST, LOST_CITY_QUEST } from "./lostcity.js";
import { DEATH_PLATEAU_QUEST } from "./deathplateau.js";
import { TROLL_STRONGHOLD_QUEST } from "./trollstronghold.js";
import { FAMILY_CREST_QUEST } from "./familycrest.js";
import { DRAGON_SLAYER_QUEST } from "./dragonslayer.js";
import { COOKS_ASSISTANT_QUEST, DORICS_QUEST, IMP_CATCHER_QUEST, RESTLESS_GHOST_QUEST, SHEEP_SHEARER_QUEST, WITCHS_POTION_QUEST } from "./f2pQuick.js";
import { GOBLIN_DIPLOMACY_QUEST, KNIGHTS_SWORD_QUEST, PIRATES_TREASURE_QUEST, ROMEO_JULIET_QUEST, VAMPIRE_SLAYER_QUEST } from "./f2pHighQp.js";
import { BLACK_KNIGHTS_FORTRESS_QUEST, ERNEST_CHICKEN_QUEST, PRINCE_ALI_RESCUE_QUEST } from "./f2pPuzzles.js";
import { FIGHT_ARENA_QUEST, MERLINS_CRYSTAL_QUEST, MURDER_MYSTERY_QUEST, TREE_GNOME_VILLAGE_QUEST } from "./p2pHeroesPrereq.js";
import { BIOHAZARD_QUEST, HAZEEL_CULT_QUEST, MONKS_FRIEND_QUEST, PLAGUE_CITY_QUEST, SEA_SLUG_QUEST } from "./p2pArdougne.js";
import { TRIBAL_TOTEM_QUEST } from "./tribaltotem.js";
import { FISHING_CONTEST_QUEST } from "./fishingcontest.js";
import { OBSERVATORY_QUEST } from "./observatory.js";
import { DEMON_SLAYER_QUEST } from "./demonslayer.js";
import { WITCHS_HOUSE_QUEST } from "./witchshouse.js";
import { NATURE_SPIRIT_QUEST } from "./naturespirit.js";
import { TEMPLE_OF_IKOV_QUEST } from "./ikov.js";
import { TAI_BWO_WANNAI_TRIO_QUEST } from "./tbwt.js";
import { ELEMENTAL_WORKSHOP_QUEST } from "./elementalworkshop.js";
import { BARCRAWL_QUEST } from "./barcrawl.js";
import { CLOCK_TOWER_QUEST } from "./clocktower.js";
import { SHEEP_HERDER_QUEST } from "./sheepherder.js";
import { DWARF_CANNON_QUEST } from "./dwarfcannon.js";
import { SCORPION_CATCHER_QUEST } from "./scorpcatcher.js";
import { HOLY_GRAIL_QUEST } from "./holygrail.js";
import { DIGSITE_QUEST } from "./digsite.js";
import { MORTTON_QUEST } from "./mortton.js";
import { GRAND_TREE_QUEST } from "./grandtree.js";
import { BIG_CHOMPY_QUEST } from "./chompybird.js";
import { GERTRUDES_CAT_QUEST, JUNGLE_POTION_QUEST } from "./p2pQuick.js";
import { TOURIST_TRAP_QUEST } from "./touristtrap.js";
import { EADGARS_RUSE_QUEST } from "./eadgar.js";
import { MYREQUE_QUEST } from "./myreque.js";
import { HAUNTED_MINE_QUEST } from "./hauntedmine.js";
import { FREMENNIK_TRIALS_QUEST } from "./fremennik.js";
import { HORROR_QUEST } from "./horror.js";
import { UNDERGROUND_PASS_QUEST } from "./undergroundpass.js";
import { REGICIDE_QUEST } from "./regicide.js";
import { WATCHTOWER_QUEST } from "./watchtower.js";
import { SHILO_QUEST } from "./shilo.js";
import { TROLL_ROMANCE_QUEST } from "./trollromance.js";
import { MONKEY_MADNESS_QUEST } from "./monkeymadness.js";
import { THRONE_QUEST } from "./throne.js";
import { SHIELD_OF_ARRAV_QUEST } from "./shieldofarrav.js";
import { HEROES_QUEST } from "./heroquest.js";
import { LEGENDS_QUEST } from "./legends.js";

const NATIVE_QUESTS = Object.freeze({
  // Phases 1–3: Core Solo Unlock Quests (9)
  runemysteries: RUNE_MYSTERIES_QUEST,
  druidicritual: DRUIDIC_RITUAL_QUEST,
  priestperil: PRIEST_IN_PERIL_QUEST,
  waterfall: WATERFALL_QUEST,
  lostcity: LOST_CITY_QUEST,
  deathplateau: DEATH_PLATEAU_QUEST,
  trollstronghold: TROLL_STRONGHOLD_QUEST,
  familycrest: FAMILY_CREST_QUEST,
  dragonslayer: DRAGON_SLAYER_QUEST,
  // Phase 4A: Fast High-QP F2P Bundle (14 quests = 32 QP)
  romeojuliet: ROMEO_JULIET_QUEST,
  goblindiplomacy: GOBLIN_DIPLOMACY_QUEST,
  ernestchicken: ERNEST_CHICKEN_QUEST,
  vampireslayer: VAMPIRE_SLAYER_QUEST,
  princealirescue: PRINCE_ALI_RESCUE_QUEST,
  blackknightsfortress: BLACK_KNIGHTS_FORTRESS_QUEST,
  piratestreasure: PIRATES_TREASURE_QUEST,
  restlessghost: RESTLESS_GHOST_QUEST,
  cooksassistant: COOKS_ASSISTANT_QUEST,
  sheepshearer: SHEEP_SHEARER_QUEST,
  impcatcher: IMP_CATCHER_QUEST,
  witchspotion: WITCHS_POTION_QUEST,
  doricsquest: DORICS_QUEST,
  knightssword: KNIGHTS_SWORD_QUEST,
  // Phase 4B: Heroes' Prereqs & P2P QP Push (11 quests = 22 QP)
  merlinscrystal: MERLINS_CRYSTAL_QUEST,
  murdermystery: MURDER_MYSTERY_QUEST,
  plaguecity: PLAGUE_CITY_QUEST,
  biohazard: BIOHAZARD_QUEST,
  treegnomevillage: TREE_GNOME_VILLAGE_QUEST,
  fightarena: FIGHT_ARENA_QUEST,
  monksfriend: MONKS_FRIEND_QUEST,
  gertrudescat: GERTRUDES_CAT_QUEST,
  hazeelcult: HAZEEL_CULT_QUEST,
  seaslug: SEA_SLUG_QUEST,
  junglepotion: JUNGLE_POTION_QUEST,
  clocktower: CLOCK_TOWER_QUEST,
  sheepherder: SHEEP_HERDER_QUEST,
  dwarfcannon: DWARF_CANNON_QUEST,
  tribaltotem: TRIBAL_TOTEM_QUEST,
  fishingcontest: FISHING_CONTEST_QUEST,
  observatory: OBSERVATORY_QUEST,
  demonslayer: DEMON_SLAYER_QUEST,
  witchshouse: WITCHS_HOUSE_QUEST,
  druidspirit: NATURE_SPIRIT_QUEST,
  ikov: TEMPLE_OF_IKOV_QUEST,
  tbwt: TAI_BWO_WANNAI_TRIO_QUEST,
  elementalworkshop: ELEMENTAL_WORKSHOP_QUEST,
  scorpcatcher: SCORPION_CATCHER_QUEST,
  holygrail: HOLY_GRAIL_QUEST,
  digsite: DIGSITE_QUEST,
  mortton: MORTTON_QUEST,
  grandtree: GRAND_TREE_QUEST,
  chompybird: BIG_CHOMPY_QUEST,
  touristtrap: TOURIST_TRAP_QUEST,
  eadgar: EADGARS_RUSE_QUEST,
  myreque: MYREQUE_QUEST,
  hauntedmine: HAUNTED_MINE_QUEST,
  viking: FREMENNIK_TRIALS_QUEST,
  horror: HORROR_QUEST,
  upass: UNDERGROUND_PASS_QUEST,
  regicide: REGICIDE_QUEST,
  watchtower: WATCHTOWER_QUEST,
  shilo: SHILO_QUEST,
  trollromance: TROLL_ROMANCE_QUEST,
  monkeymadness: MONKEY_MADNESS_QUEST,
  throne: THRONE_QUEST,
  shieldofarrav: SHIELD_OF_ARRAV_QUEST,
  heroquest: HEROES_QUEST,
  legends: LEGENDS_QUEST,
  // Mini-quests: not in the quest tab, started by their own activity
  barcrawl: BARCRAWL_QUEST,
  dramenstaff: DRAMEN_STAFF_QUEST
});

export function getNativeQuest(aioId) {
  if (!aioId)
    return null;
  return NATIVE_QUESTS[String(aioId).toLowerCase()] ?? null;
}

export function isNativeQuest(aioId) {
  return !!getNativeQuest(aioId);
}

export function listNativeQuestIds() {
  return Object.keys(NATIVE_QUESTS);
}

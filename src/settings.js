// src/settings.js: every setting, by group

export var SETTINGS = {
  // ---- Core & Navigation -------------------------------------------------------------------
  allowCrossWhiteWolf: {
    type: "boolean", default: false, group: "Core & Navigation",
    label: "Work on both sides of White Wolf Mountain (OFF = stay on your side). Below combat 77 bots always cross by boat"
  },
  useTeleports: {
    type: "boolean", default: true, group: "Core & Navigation",
    label: "Use charged teleport jewelry & standard spellbook teleports (Camelot, Glory, Dueling, etc.)"
  },
  useShortcuts: {
    type: "boolean", default: true, group: "Core & Navigation",
    label: "Use agility shortcuts on the way where they save time (OFF = always walk round)"
  },
  eatBelowPercent: {
    type: "number", default: 60, min: 10, max: 95, group: "Core & Navigation",
    label: "Eat when HP is below this %"
  },
  coinReserve: {
    type: "number", default: 2000, min: 0, max: 10000000, group: "Core & Navigation",
    label: "Minimum coin reserve (gp)"
  },
  overlayPosition: {
    type: "string", default: "chat", group: "Core & Navigation",
    options: ["chat", "top"],
    optionLabels: { chat: "Over the chat window (short)", top: "Top left of the game view (everything)" },
    label: "On-screen display position"
  },
  goldTarget: {
    type: "number", default: 25000, min: 1000, max: 10000000, group: "Core & Navigation",
    label: "GP target when earning gold"
  },

  // ---- Quests & Utilities ------------------------------------------------------------------
  questMode: {
    type: "string", default: "unlocks", group: "Quests & Utilities",
    options: ["unlocks", "all", "prep_only", "off"],
    optionLabels: {
      unlocks: "Unlocks Only (Prep & run native unlock quests)",
      all: "All Quests (Prep & run native quests)",
      prep_only: "Prep Only (Stock unlock quest items, do not run quests)",
      off: "Off (Skip quests & quest item prep)"
    },
    label: "Quest automation mode"
  },
  legendsReward: {
    type: "string", default: "Prayer", group: "Quests & Utilities",
    label: "Legends' Quest reward: skill for the four lots of 7,650 xp, or four skills with commas (e.g. Prayer, Prayer, Herblore, Herblore)"
  },
  autoSolveClues: {
    type: "boolean", default: true, group: "Quests & Utilities",
    label: "Solve owned clue scrolls with the built-in ClueSolver (also needs 'Work on both sides of White Wolf Mountain' ON and combat 77)"
  },
  allowWilderness: {
    type: "boolean", default: false, group: "Quests & Utilities",
    label: "Allow Wilderness steps for ClueSolver & Herblore white berries"
  },
  autoUtilities: {
    type: "boolean", default: true, group: "Quests & Utilities",
    label: "Auto-run Barcrawl, BankSorter (right before QM bank sync), ordinary Caskets & Taverley Crystal Chests"
  },

  // ---- Skills & Combat ---------------------------------------------------------------------
  autoTrain: {
    type: "boolean", default: true, group: "Skills & Combat",
    label: "Train skills & combat (runs uninterrupted to next milestone or +1 level when no milestone remains)"
  },
  forceTask: {
    type: "string", default: "normal", group: "Skills & Combat",
    options: ["normal", "cut_oaks", "cut_willows", "cut_yews", "mine_essence", "mine_iron", "fly_fishing", "cage_fishing", "harpoon_fishing"],
    optionLabels: {
      normal: "Normal planning",
      cut_oaks: "Cut Oaks",
      cut_willows: "Cut Willows",
      cut_yews: "Cut Yews",
      mine_essence: "Mine Essence",
      mine_iron: "Mine Iron",
      fly_fishing: "Fly Fishing",
      cage_fishing: "Cage Fishing",
      harpoon_fishing: "Harpoon Fishing"
    },
    label: "Force Task: gather and bank only this, with the tools you own. Skip goes back to normal planning for the rest of the run"
  },
  levelingRoute: {
    type: "string", default: "normal", group: "Skills & Combat",
    options: ["normal", "alternative"],
    optionLabels: {
      normal: "Normal (Default — Standard meta routes)",
      alternative: "Alternative (Obscure & low-traffic routes with auto-fallback)"
    },
    showIf: { key: "autoTrain", anyOf: ["true"] },
    label: "Leveling route"
  },
  bankPlanPriority: {
    type: "string", default: "normal", group: "Skills & Combat",
    options: ["normal", "banked_xp"],
    optionLabels: {
      normal: "Normal (Highest XP/hr first)",
      banked_xp: "Banked XP (Largest banked stack first)"
    },
    showIf: { key: "autoTrain", anyOf: ["true"] },
    label: "Bank Game Plan priority"
  },
  miningPreference: {
    type: "string", default: "iron", group: "Skills & Combat",
    options: ["iron", "coal", "gold"],
    optionLabels: {
      iron: "Iron ore (Default — fastest Mining XP, lvl 15+)",
      coal: "Coal (lvl 30+, falls back to Iron below 30)",
      gold: "Gold ore (lvl 40+, falls back to Iron below 40)"
    },
    showIf: { key: "autoTrain", anyOf: ["true"] },
    label: "Preferred mining ore"
  },
  powermineIron: {
    type: "boolean", default: false, group: "Skills & Combat",
    showIf: { key: "autoTrain", anyOf: ["true"] },
    label: "Drop iron ore while training Mining instead of banking it (faster xp, no ore)"
  },
  disabledSkills: {
    type: "string", default: "", group: "Skills & Combat",
    showIf: { key: "autoTrain", anyOf: ["true"] },
    label: "Disabled skills (comma-separated, e.g. agility, runecraft, combat)"
  },
  rcPriority: {
    type: "string", default: "law_nature", group: "Skills & Combat",
    options: ["law_nature", "alternate", "nature_first"],
    optionLabels: {
      law_nature: "Law to 10k cap, then Nature to 99",
      alternate: "Alternate Law & Nature runs",
      nature_first: "Nature runes first"
    },
    showIf: { key: "autoTrain", anyOf: ["true"] },
    label: "Runecrafting priority"
  },
  brimhavenRedeemAt: {
    type: "number", default: 1000, min: 1, max: 10000, group: "Skills & Combat",
    showIf: { key: "autoTrain", anyOf: ["true"] },
    label: "Brimhaven tickets to accumulate before redeeming (1000 = 320k XP bonus)"
  },
  meleeStyle: {
    type: "string", default: "minimum", group: "Skills & Combat",
    options: ["minimum", "strength_lead", "attack", "strength", "defence", "controlled"],
    optionLabels: {
      minimum: "Minimum (Lowest of Atk/Str/Def)",
      strength_lead: "Strength Lead (Str +7 ahead of Atk -> 40 Def -> 60 Atk -> 99 Str/Atk/Def)",
      attack: "Attack",
      strength: "Strength",
      defence: "Defence",
      controlled: "Controlled"
    },
    showIf: { key: "autoTrain", anyOf: ["true"] },
    label: "Melee combat style"
  },
  pvmMode: {
    type: "string", default: "auto", group: "Skills & Combat",
    options: ["auto", "rockcrab", "chaosdruid", "firegiant", "hillgiant", "dragons", "native"],
    optionLabels: {
      auto: "Auto (Progression by level)",
      rockcrab: "Rock Crabs (Rellekka)",
      chaosdruid: "Chaos Druids (Herbs)",
      firegiant: "Fire Giants (Waterfall)",
      hillgiant: "Hill Giants (Edgeville)",
      dragons: "Blue Dragons (JiveDragons)",
      native: "Native Basic Combat Tiers"
    },
    showIf: { key: "autoTrain", anyOf: ["true"] },
    label: "PvM combat camp mode"
  },
  useCombatPotions: {
    type: "boolean", default: true, group: "Skills & Combat",
    showIf: { key: "autoTrain", anyOf: ["true"] },
    label: "Take attack, strength, defence and ranging potions from the bank to fights and drink them"
  },
  useProtectionPrayers: {
    type: "boolean", default: false, group: "Skills & Combat",
    showIf: { key: "autoTrain", anyOf: ["true"] },
    label: "Use Protect from Melee/Missiles/Magic in high-risk fights and emergency retreats"
  },
  usePrayerPotions: {
    type: "boolean", default: false, group: "Skills & Combat",
    showIf: { key: "useProtectionPrayers", anyOf: ["true"] },
    label: "Withdraw and drink prayer potions during high-risk fights"
  },
  useCannon: {
    type: "boolean", default: false, group: "Skills & Combat",
    showIf: { key: "autoTrain", anyOf: ["true"] },
    label: "Train Ranged with the Dwarf Multi-Cannon (requires quest, 4 parts & cannonballs)"
  },
  cannonSpot: {
    type: "string", default: "mossgiants_varrock", group: "Skills & Combat",
    showIf: { key: "useCannon", anyOf: ["true"] },
    label: "Cannon spot: ogres_camp, dagannoth_lighthouse, mossgiants_varrock, icegiants_wwm, kalphite_lair, or x,z[,level]"
  },

  // ---- Seers' Hub Trading ------------------------------------------------------------------
  enableHubTrading: {
    type: "boolean", default: false, group: "Seers' Hub Trading",
    label: "Enable Seers' hub trading (OFF = self-sufficient only; never trade/chat with hub bots)"
  },
  buyGear: {
    type: "boolean", default: false, group: "Seers' Hub Trading",
    showIf: { key: "enableHubTrading", anyOf: ["true"] },
    label: "Buy better melee gear from hub vendors when affordable"
  },
  maxSpendPerDeal: {
    type: "number", default: 200000, min: 0, max: 100000000, group: "Seers' Hub Trading",
    showIf: { key: "enableHubTrading", anyOf: ["true"] },
    label: "Max gp in any single hub trade"
  },
  priceLimits: {
    type: "string", default: "", group: "Seers' Hub Trading",
    showIf: { key: "enableHubTrading", anyOf: ["true"] },
    label: "Highest price each, e.g. yew logs:300, dragon bones:3k"
  },

  // ---- Bot Mesh & Quartermaster ------------------------------------------------------------
  enableBotMesh: {
    type: "boolean", default: true, group: "Bot Mesh & Quartermaster",
    label: "Enable Bot Mesh (Quartermaster fleet supply, shared intel & spot spreading)"
  },
  quartermasterName: {
    type: "string", default: "", group: "Bot Mesh & Quartermaster",
    showIf: { key: "enableBotMesh", anyOf: ["true"] },
    label: "Quartermaster character name (recommended for MultiBox; blank = use meshRole)"
  },
  meshRole: {
    type: "string", default: "peer", group: "Bot Mesh & Quartermaster",
    options: ["peer", "quartermaster"],
    optionLabels: {
      peer: "Peer (Receive QM Supplies)",
      quartermaster: "Quartermaster (Force Peer Bank Sync & Supply Fleet)"
    },
    showIf: { key: "enableBotMesh", anyOf: ["true"] },
    label: "Bot Mesh fleet role (ignored when Quartermaster character name is set)"
  },
  supplyMode: {
    type: "string", default: "quartermaster", group: "Bot Mesh & Quartermaster",
    options: ["quartermaster", "independent"],
    optionLabels: {
      quartermaster: "Quartermaster only (bots ask him and never buy or gather supplies themselves)",
      independent: "Independent (no Quartermaster: every bot supplies itself)"
    },
    showIf: { key: "enableBotMesh", anyOf: ["true"] },
    label: "Who gets the supplies (choose Independent if you run a bot without a Quartermaster)"
  },
  fleetSize: {
    type: "number", default: 29, min: 0, max: 60, group: "Bot Mesh & Quartermaster",
    showIf: { key: "enableBotMesh", anyOf: ["true"] },
    label: "Quartermaster: number of bots he waits for at his start (without himself)"
  },
  fleetWaitMinutes: {
    type: "string", default: "10", group: "Bot Mesh & Quartermaster",
    options: ["5", "10", "15", "20", "30"],
    optionLabels: { 5: "5 minutes", 10: "10 minutes", 15: "15 minutes", 20: "20 minutes", 30: "30 minutes" },
    showIf: { key: "enableBotMesh", anyOf: ["true"] },
    label: "Quartermaster: longest wait for missing bots at his start"
  },
  qmFightWaitSeconds: {
    type: "string", default: "60", group: "Bot Mesh & Quartermaster",
    options: ["30", "40", "50", "60"],
    optionLabels: { 30: "30 seconds", 40: "40 seconds", 50: "50 seconds", 60: "60 seconds" },
    showIf: { key: "enableBotMesh", anyOf: ["true"] },
    label: "Quartermaster: longest wait per round for bots that are only fighting or talking (30 seconds more for one already on its way out)"
  },
  meshQuartermasterUseHub: {
    type: "boolean", default: false, group: "Bot Mesh & Quartermaster",
    showIf: { key: "enableHubTrading", anyOf: ["true"] },
    label: "Quartermaster: allow buying fleet tools & combat gear at Seers' Village bank"
  },
  meshQuartermasterReserveGp: {
    type: "number", default: 25000, min: 0, max: 100000000, group: "Bot Mesh & Quartermaster",
    showIf: { key: "enableBotMesh", anyOf: ["true"] },
    label: "Quartermaster: minimum GP reserve kept when buying fleet gear & tools"
  },
  qmTreasuryTargetGp: {
    type: "number", default: 0, min: 0, max: 100000000, group: "Bot Mesh & Quartermaster",
    showIf: { key: "enableBotMesh", anyOf: ["true"] },
    label: "Quartermaster: treasury GP target (0=off, e.g. 100000 dispatches Ardougne thieving earners when short)"
  },
  qmTradeOneByOne: {
    type: "boolean", default: false, group: "Bot Mesh & Quartermaster",
    showIf: { key: "enableBotMesh", anyOf: ["true"] },
    label: "Quartermaster: trade items one at a time (debug QM & Peer trades)"
  },
  qmShareSurplusFood: {
    type: "boolean", default: false, group: "Bot Mesh & Quartermaster",
    showIf: { key: "enableBotMesh", anyOf: ["true"] },
    label: "Share surplus cooked food above keep minimum with the Quartermaster"
  },
  qmFoodKeepMin: {
    type: "number", default: 100, min: 0, max: 10000, group: "Bot Mesh & Quartermaster",
    showIf: { key: "qmShareSurplusFood", anyOf: ["true"] },
    label: "Minimum cooked food per type kept before sharing surplus"
  },
  qmEtaDisplay: {
    type: "string", default: "off", group: "Bot Mesh & Quartermaster",
    options: ["off", "log", "panel"],
    optionLabels: { off: "Off", log: "Existing script log", panel: "Floating information panel" },
    showIf: { key: "enableBotMesh", anyOf: ["true"] },
    label: "Show incoming Peer ETA (on the Quartermaster's screen; an estimate)"
  },
  useTickMethods: {
    type: "boolean", default: false, group: "Training Methods",
    label: "Use 3-tick methods (woodcutting so far). Everything is banked unless dropping is on. Needs a Knife and one plain Logs in the pack or the bank"
  },
  dropItemsForXp: {
    type: "boolean", default: false, group: "Training Methods",
    showIf: { key: "useTickMethods", anyOf: ["true"] },
    label: "Drop items for XP (only with 3-tick methods). What the plan, a quest or the Quartermaster wants is still banked"
  }
};

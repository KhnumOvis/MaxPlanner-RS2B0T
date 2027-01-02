// src/mesh/quartermaster/qmConstants.js: Shared leaf constants and pure helpers for Quartermaster & mesh transfers
import { STACKABLE_RANGES, noteOf } from "../../data/items.js";

// How long the Quartermaster's own new quests wait for the fleet before going ahead.
export var QM_OWN_QUEST_MS = 1200000;

// Equivalent spare item IDs QM may substitute when delivering ready-quest items (lowest dose first).
export var QM_QUEST_ANYOF = {
  179: [179, 177, 175, 2446],
  2064: [2064, 2028],
  1079: [1079, 1093], // rune platelegs or plateskirt
  1333: [1333, 1303], // rune scimitar or longsword, no other stand-in
  2028: [2028, 2064]
};

export function isMeshTransferStackable(id) {
  return STACKABLE_RANGES.some(([first, last]) => id >= first && id <= last);
}

export function qmBundleEntrySlots(id, qty = 1) {
  const nQty = Math.max(1, Number(qty) || 1);
  if (isMeshTransferStackable(id))
    return 1;
  if (nQty > 1 && noteOf(id))
    return 1; // Withdrawn as bank notes -> 1 slot!
  return nQty;
}

// Notable bulk commodities that travel as a single bank-note stack (1 slot).
export var QM_BULK_MAX_QTY = {
  1436: 5000, // Rune essence (note 1437)
  1511: 5000, // Logs (note 1512)
  1513: 5000, // Magic logs (note 1514)
  1515: 5000, // Yew logs (note 1516)
  1517: 5000, // Maple logs (note 1518)
  1519: 5000, // Willow logs (note 1520)
  1521: 5000, // Oak logs (note 1522)
  373: 2000, // Swordfish (note 374)
  379: 2000, // Lobster (note 380)
  385: 2000 // Shark (note 386)
};

export var CANNON_PART_IDS = [6, 8, 10, 12];
export var CANNONBALL_ID = 2;
export var CANNON_ASK_BALLS = 500; // matches cannonBank() withdraw cap

// Arrows, cannonballs, and runes by the hundred are ordinary; listed bulk commodities travel noted;
// more than 250 of anything else (e.g. iron bars 2351) is a mistake in the list.
export function qmMaxQty(id) {
  if (isMeshTransferStackable(id))
    return 5000;
  return QM_BULK_MAX_QTY[id] ?? 250;
}

// Core skilling tools checked across full bank + inventory + equipment.
export var QM_CORE_TOOLS = [
  { id: 590, name: "Tinderbox", skill: null, req: 1, estCost: 20, prio: 60 },
  { id: 946, name: "Knife", skill: null, req: 1, estCost: 20, prio: 60 },
  { id: 1755, name: "Chisel", skill: null, req: 1, estCost: 20, prio: 60 },
  { id: 2347, name: "Hammer", skill: null, req: 1, estCost: 20, prio: 60 },
  { id: 1733, name: "Needle", skill: null, req: 1, estCost: 20, prio: 55 },
  { id: 1387, name: "Staff of fire", skill: null, req: 1, estCost: 1800, prio: 65 },
  { id: 303, name: "Small fishing net", skill: "fishing", req: 1, estCost: 25, prio: 55 },
  { id: 309, name: "Fly fishing rod", skill: "fishing", req: 20, estCost: 30, prio: 55 },
  { id: 311, name: "Harpoon", skill: "fishing", req: 35, estCost: 30, prio: 55 },
  { id: 301, name: "Lobster pot", skill: "fishing", req: 40, estCost: 50, prio: 55 },
  { id: 1592, name: "Ring mould", skill: "crafting", req: 5, estCost: 30, prio: 50 },
  { id: 1597, name: "Necklace mould", skill: "crafting", req: 6, estCost: 30, prio: 50 },
  { id: 1595, name: "Amulet mould", skill: "crafting", req: 8, estCost: 30, prio: 50 }
];

export var QM_CORE_TOOL_ID_SET = new Set(QM_CORE_TOOLS.map((t) => t.id));

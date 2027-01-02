// src/core/tickManipulation/clientPort.js: The part of the client that 3-tick woodcutting needs
// None of this is in the script API. It is there in the hosted client 259a05d and in the public source edf6543, both for
// revision 289. The batch has the packet numbers of that revision built in, so any other one gets ordinary woodcutting.
import { Bank, ChatDialog, Execution, Game, Shop, Trade } from "@rs2b0t/api";

const REVISION = 289;
export const TICK_KNIFE_ID = 946;
export const TICK_LOG_ID = 1511;
const MAKE_ARROW_SHAFTS = 8889; // "make 1" in the menu of plain logs, other logs have another menu
const FLETCH_ANIM = 1248;
const SWING = "You swing your axe at the tree."; // the server says it once for every click on a tree it takes
const CHAT_LINES = 100;

// How many of the lines in `now` (newest first) are not in `before`. null: every line is the same, so it can't be told.
export function countNewLines(before, now) {
  if (now.length < CHAT_LINES)
    return now.length >= before.length ? now.length - before.length : now.length;
  if (now.every((line) => line === now[0]) && before.every((line) => line === now[0]))
    return before.length < now.length ? now.length - before.length : null;
  for (let n = 0; n < now.length; n++)
    if (before.every((line, i) => i + n >= now.length || line === now[i + n]))
      return n;
  return now.length;
}

export function createTickPort() {
  const client = globalThis.rs2b0t;
  const { actions, reader, host, runner } = client ?? {};
  const needed = [actions?.woodcutBatchRaw, actions?.flushOut, host?.addTickListener,
    reader?.selfAnim, reader?.chat, reader?.inventory, reader?.locs, reader?.locReachable, reader?.modals];
  if (client?.protocol?.version !== REVISION || !runner || needed.some((f) => typeof f !== "function"))
    return null;

  const readChat = () => reader.chat(CHAT_LINES).map((line) => `${line.type}|${line.text}`);
  let chat = [];

  const readAnswer = () => {
    const now = readChat();
    const fresh = countNewLines(chat, now);
    chat = now;
    if (fresh === null)
      return null;
    return now.slice(0, fresh).includes(`0|${SWING}`) && reader.selfAnim() === FLETCH_ANIM;
  };

  // The same tree, still standing, and the bot right beside it.
  const findTree = (tree) => {
    const at = tree.tile();
    const here = Game.tile();
    const loc = reader.locs().find((l) => l.id === tree.id && l.tile.x === at.x && l.tile.z === at.z && l.ops.some((op) => op?.toLowerCase() === "chop down"));
    if (!loc?.width || !here || here.level !== loc.tile.level)
      return null;
    const gap = (from, me) => Math.max(from - me, 0, me - (from + loc.width - 1));
    const beside = gap(at.x, here.x) + gap(at.z, here.z) === 1 && reader.locReachable(at.x, at.z, loc.width);
    return beside ? loc : null;
  };

  const look = (tree) => {
    const items = reader.inventory();
    const loc = findTree(tree);
    const knife = items.find((i) => i.id === TICK_KNIFE_ID);
    const log = items.find((i) => i.id === TICK_LOG_ID);
    const free = runner.state === "running" && !runner.ctx?.watchdogHold // the client is not busy with a random event
      && Game.ingame() && Game.sceneReady() && !Game.inCombat()
      && !Bank.isOpen() && !Shop.isOpen() && !Trade.active() && !ChatDialog.isOpen() && reader.modals().main === -1;
    return {
      tick: Game.tick(), ms: performance.now(), answered: readAnswer(),
      ready: !!(free && loc && knife && log && items.length < 28), loc, knife, log
    };
  };

  return {
    // Calls decide() once per server tick, until it says stop or the time is up. Nothing is sent after that, also when the
    // script was paused or stopped meanwhile or no tick came at all.
    async drive(tree, ms, decide) {
      const until = performance.now() + ms;
      let open = true, failure = null;
      const unlisten = host.addTickListener(() => {
        if (!open)
          return;
        try {
          const seen = performance.now() < until ? look(tree) : null;
          const order = seen && decide(seen);
          if (!seen || order?.stop)
            open = false;
          if (seen && order?.send) {
            actions.flushOut();
            const accepted = !!actions.woodcutBatchRaw(seen.knife, seen.log, { id: seen.loc.id, x: seen.loc.tile.x, z: seen.loc.tile.z, ops: seen.loc.ops }, "Chop down", MAKE_ARROW_SHAFTS);
            order.submitted(accepted); // not when it threw: then nobody knows
            if (!accepted)
              open = false;
          }
        } catch (err) {
          failure = err;
          open = false;
        }
      });
      try {
        await Execution.delayUntil(() => !open, ms);
      } finally {
        open = false;
        unlisten();
      }
      if (failure)
        throw failure;
    }
  };
}

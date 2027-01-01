/**
 * Optional client contract, implemented only by the offline replay.
 * drive() owns an exclusive, deadline-limited lease. It feeds one snapshot
 * per completed server tick and atomically accepts a whole intent or stops.
 * It must fence outstanding writes across cancellation and target changes.
 */
export function tickClient(bot) {
  const port = bot.tickGatherPort;
  return port?.version === 1 && typeof port.drive === "function" &&
    typeof port.route === "string" && port.route.length ? port : null;
}

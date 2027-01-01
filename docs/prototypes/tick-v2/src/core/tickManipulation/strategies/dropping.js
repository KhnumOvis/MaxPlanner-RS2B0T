export function previewDrops(f) {
  if (!f.safe || f.busy || f.opsUsed !== 0 || f.tick <= f.lastWrite) return [];
  if (f.mode !== "drop") return [];
  return f.items.filter(i => i.disposable === true && !i.reserved &&
    i.slot !== f.knife && i.slot !== f.log).slice(0, 5).map(i => ["drop", i.slot]);
}

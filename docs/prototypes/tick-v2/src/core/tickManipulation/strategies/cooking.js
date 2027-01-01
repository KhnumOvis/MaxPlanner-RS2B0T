export function previewCook(f) {
  if (!f.safe || f.busy || f.opsUsed !== 0 || f.tick <= f.lastWrite) return [];
  if (f.mode === "cook") {
    if (f.raw <= f.keep || f.menu || f.raw >= f.previousRaw ||
        f.tick < f.lastWrite + 3) return [];
    return [["cook", f.rawSlot]];
  }
  return [];
}

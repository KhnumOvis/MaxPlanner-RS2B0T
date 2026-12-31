// src/ui/overlay.js: Pure HUD overlay renderers reading a plain view model

// The client draws its chat window here (479x96 at 17,357).
export var CHAT_OVERLAY = { x: 17, y: 357, w: 479, h: 96, row: 13 };

// Covers the chat window exactly; whatever does not fit is left out.
export function paintChatOverlay(ctx, view) {
  const { x, y, w, h, row } = CHAT_OVERLAY;
  const xpSet = new Set(view.xp);
  const [maxLine, trainingLine] = view.progress;
  const lines = [
    view.title,
    view.next[0] && `Next: ${view.next[0]}`,
    ...view.xp,
    view.summaryLine,
    trainingLine,
    view.meshHudLine,
    view.next[1] && `Then: ${view.next[1]}`,
    maxLine
  ].filter(Boolean).slice(0, Math.floor(h / row));
  ctx.fillStyle = "rgb(20, 18, 14)";
  ctx.fillRect(x, y, w, h);
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.font = "11px monospace";
  ctx.fillStyle = "#ffb15b";
  const fits = Math.floor((w - 8) / ctx.measureText("M").width);
  lines.forEach((line, i) => {
    ctx.fillStyle = xpSet.has(line) ? "#8fe388" : "#ffb15b";
    ctx.fillText(line.length > fits ? `${line.slice(0, fits - 1)}…` : line, x + 4, y + 11 + i * row);
  });
}

export function paintFullOverlay(ctx, view) {
  const lines = [
    view.title,
    `Bank: ${view.bankName} | Trade hub: ${view.tradeHubLabel}`,
    ...view.xp,
    ...view.summary,
    ...view.next.slice(0, 2).map((a, i) => `Next ${i + 1}: ${a}`),
    ...view.progress,
    view.hubLine,
    view.meshHudLine
  ];
  ctx.font = "12px monospace";
  const x = 10;
  const y = 38;
  const w = Math.max(300, ...lines.map((l) => ctx.measureText(l).width + 16));
  const h = lines.length * 15 + 10;
  ctx.fillStyle = "rgba(0, 0, 0, 0.62)";
  ctx.fillRect(x - 4, y - 14, w, h);
  ctx.fillStyle = "#ffb15b";
  lines.forEach((line, i) => ctx.fillText(line, x + 2, y + i * 15));
}

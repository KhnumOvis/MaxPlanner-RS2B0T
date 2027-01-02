// src/ui/overlay.js: Pure HUD overlay renderers reading a plain view model

// The client's chat strip: a frame from 0,338, the chat box at 17,357 and the row of chat settings from y 453 down.
// With buttons the log covers all of it. Minimized, its heading and buttons move up onto the bottom edge of the game
// view, so the game's own chat window is all there, settings row included. Without buttons the settings row stays free.
export const CHAT_OVERLAY = { x: 0, y: 338, w: 516, h: 165, plainH: 115, head: 20, row: 13, pad: 8 };
const MINI = { y: 296, h: 42 };
const BUTTON_H = 17;
const BUTTON_ROW = 23;

function drawButton(ctx, b, y) {
  ctx.fillStyle = b.lit ? "#8a5a1c" : "rgb(74, 58, 34)";
  ctx.fillRect(b.x, y, b.w, BUTTON_H);
  ctx.fillStyle = b.dim ? "#8d7c62" : "#ffe0a3";
  ctx.fillText(b.label, b.x + 9, y + 13);
  return { id: b.id, x: b.x, y, w: b.w, h: BUTTON_H };
}

const pauseButton = (state, x) => ({ id: "pause", x, w: 72, label: state.paused ? "Resume" : "Pause", lit: state.paused });
const skipButton = (state, x) => ({ id: "skip", x, w: 48, label: "Skip", dim: state.skipLocked });

// The box, the heading and the button row below it. Returns the buttons where they were drawn.
function paintFrame(ctx, { x, y, w, h }, heading, buttons, toggle) {
  const { head, pad } = CHAT_OVERLAY;
  ctx.fillStyle = "rgb(20, 18, 14)";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "rgb(58, 44, 24)";
  ctx.fillRect(x, y, w, head);
  ctx.font = "bold 13px Verdana, sans-serif";
  ctx.fillStyle = "#ffe0a3";
  ctx.fillText(heading, x + pad, y + 15);
  const placed = [];
  if (!buttons)
    return placed;
  ctx.font = "12px Verdana, sans-serif";
  const at = y + head + 4;
  if (buttons.canPause)
    placed.push(drawButton(ctx, pauseButton(buttons, x + pad), at));
  placed.push(drawButton(ctx, skipButton(buttons, x + pad + 80), at));
  if (toggle)
    placed.push(drawButton(ctx, { id: "minimize", x: x + w - pad - 84, w: 84, label: toggle }, at));
  ctx.font = "11px monospace";
  ctx.fillStyle = "#ffe0a3";
  ctx.fillText(buttons.note, x + pad + 138, at + 12);
  return placed;
}

// Heading and buttons only. During a dialogue that hid the full log there is nothing to bring back yet: no toggle.
export function paintMinimized(ctx, heading, buttons, canShowLog) {
  const area = { x: CHAT_OVERLAY.x, w: CHAT_OVERLAY.w, ...MINI };
  ctx.save();
  const placed = paintFrame(ctx, area, heading, buttons, canShowLog ? "Show log" : "");
  ctx.restore();
  return { areas: [area], buttons: placed };
}

export function paintChatOverlay(ctx, view, buttons = null) {
  const { x, y, w, head, row, pad } = CHAT_OVERLAY;
  const h = buttons ? CHAT_OVERLAY.h : CHAT_OVERLAY.plainH;
  const top = y + head + (buttons ? BUTTON_ROW : 0);
  const xpSet = new Set(view.xp);
  const [maxLine, trainingLine] = view.progress;
  const lines = [
    view.statusLine,
    view.etaLine,
    view.next[0] && `Next: ${view.next[0]}`,
    ...view.xp,
    view.summaryLine,
    trainingLine,
    view.meshHudLine,
    view.next[1] && `Then: ${view.next[1]}`,
    maxLine
  ].filter(Boolean).slice(0, Math.floor((y + h - top) / row));
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const placed = paintFrame(ctx, { x, y, w, h }, view.heading, buttons, "Minimize");
  ctx.font = "11px monospace";
  const fits = Math.floor((w - 2 * pad) / ctx.measureText("M").width);
  lines.forEach((line, i) => {
    ctx.fillStyle = xpSet.has(line) ? "#8fe388" : "#ffb15b";
    ctx.fillText(line.length > fits ? `${line.slice(0, fits - 1)}…` : line, x + pad, top + 12 + i * row);
  });
  ctx.restore();
  return { areas: [{ x, y, w, h }], buttons: placed };
}

// For the log at the top: the buttons alone, on the frame above the chat box, where nothing of the game can be clicked.
export function paintButtonStrip(ctx, buttons) {
  const { x, y, pad } = CHAT_OVERLAY;
  const row = [];
  let at = x + pad;
  const add = (b) => { row.push({ ...b, x: at }); at += b.w + 8; };
  if (buttons.canPause)
    add(pauseButton(buttons, 0));
  add(skipButton(buttons, 0));
  ctx.save();
  ctx.font = "12px Verdana, sans-serif";
  const placed = row.map((b) => drawButton(ctx, b, y + 1));
  ctx.restore();
  return { areas: [], buttons: placed };
}

export function paintFullOverlay(ctx, view) {
  const lines = [
    `${view.heading} ${view.statusLine}`,
    ...(view.etaLine ? [view.etaLine] : []),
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
  return { x: x - 4, y: y - 14, w, h };
}

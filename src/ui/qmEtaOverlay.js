// src/ui/qmEtaOverlay.js: The small panel with the bot the Quartermaster waits for. It takes no clicks.

// The game view of the client ends at 516 on the right and at 338 above the chat; the map and the pack are to the right of it.
const ETA_PANEL = { w: 262, h: 88, right: 510, bottom: 332, top: 8, gap: 6, pad: 10 };
const ETA_TONES = { recalculating: "#6fd6e8", transit: "#6fd6e8", delayed: "#ffb347", awaiting: "#ffb347", travelling: "#7dff7a", arrived: "#7dff7a", ready: "#7dff7a" };
const ETA_GREY = "#b8b8b8";

// In the lower right corner, above whatever is drawn there already. Null when nothing is free.
export function placeEtaPanel(taken) {
  const { w, h, right, top, gap } = ETA_PANEL;
  const box = { x: right - w, y: ETA_PANEL.bottom - h, w, h };
  for (const a of [...taken].sort((p, q) => q.y - p.y)) {
    if (a.x < box.x + w + gap && a.x + a.w + gap > box.x && a.y < box.y + h + gap && a.y + a.h + gap > box.y)
      box.y = a.y - gap - h;
  }
  return box.y >= top ? box : null;
}

function fitText(ctx, text, room) {
  let s = String(text);
  if (ctx.measureText(s).width <= room)
    return s;
  while (s && ctx.measureText(`${s}…`).width > room)
    s = s.slice(0, -1);
  return `${s}…`;
}

// taken: the boxes of the script log in this frame, { x, y, w, h } each.
export function paintEtaPanel(ctx, view, taken = []) {
  const box = placeEtaPanel(taken);
  if (!box)
    return null;
  const left = box.x + ETA_PANEL.pad;
  const right = box.x + box.w - ETA_PANEL.pad;
  const line = (font, color, text, y, side = "left", room = right - left) => {
    ctx.font = font;
    ctx.fillStyle = color;
    const shown = fitText(ctx, text, room);
    const width = ctx.measureText(shown).width;
    ctx.fillText(shown, side === "left" ? left : right - width, box.y + y);
    return width;
  };
  const plain = "13px Verdana, sans-serif";
  const bold = "bold 13px Verdana, sans-serif";
  const tone = ETA_TONES[view.state] ?? ETA_GREY;
  ctx.save();
  try {
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(24, 24, 26, 0.78)";
    ctx.fillRect(box.x, box.y, box.w, box.h);
    const title = line(bold, "#ffd24a", "QUARTERMASTER", 17);
    if (view.distance)
      line(plain, "#6fd6e8", view.distance, 17, "right", right - left - title - 8);
    const name = line(bold, "#ffffff", view.peerName, 36, "left", 112);
    line(plain, ETA_GREY, view.place, 36, "right", right - left - name - 8);
    const eta = view.eta ? line("bold 18px Verdana, sans-serif", "#7dff7a", view.eta, 59, "right") : 0;
    line(plain, view.eta ? ETA_GREY : tone, view.label, 58, "left", right - left - (eta ? eta + 8 : 0));
    line(plain, ETA_GREY, "Timeout", 79);
    line(plain, ETA_GREY, view.timeout, 79, "right");
  } finally {
    ctx.restore();
  }
  return box;
}

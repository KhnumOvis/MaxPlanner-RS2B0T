// src/ui/logControls.js: Clicks on the script log. The client's overlay canvas takes no clicks, they all go to the game canvas below it.

const HEARD = ["pointerdown", "mousedown", "pointermove", "pointerup", "mouseup", "click", "dblclick", "contextmenu"];
const PRESS_LOCK_MS = 400; // a double-click is one press

const inside = (r, p) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;

export class LogControls {
  constructor(onPress, isShown = () => true) {
    this.onPress = onPress;
    this.isShown = isShown;
    this.canvas = null;
    this.areas = [];
    this.buttons = [];
    this.ours = false; // the press under way began on the log: the game must not see the rest of it
    this.pressed = { id: "", at: 0 };
    this.mouse = null;
    this.hear = (e) => this.onEvent(e);
  }

  // Listens on the window: the client's own handler sits on the canvas and was there first.
  install() {
    const canvas = globalThis.document?.getElementById?.("canvas");
    if (this.canvas || !canvas || typeof globalThis.addEventListener !== "function")
      return;
    this.canvas = canvas;
    for (const type of HEARD)
      globalThis.addEventListener(type, this.hear, true);
  }

  remove() {
    if (!this.canvas)
      return;
    for (const type of HEARD)
      globalThis.removeEventListener(type, this.hear, true);
    this.canvas = null;
    this.publish([], []);
  }

  get ready() {
    return !!this.canvas;
  }

  // What is on screen from this frame to the next, however long that takes. `areas` keep clicks from the game, `buttons` do something.
  publish(areas, buttons) {
    this.areas = areas;
    this.buttons = buttons;
  }

  onEvent(e) {
    if (e.target !== this.canvas || e.isTrusted === false) // a quest may click the game by itself
      return;
    if (e.type === "pointermove") {
      this.mouse = { clientX: e.clientX, clientY: e.clientY };
      return;
    }
    if (e.type === "pointerdown") {
      const box = this.canvas.getBoundingClientRect();
      const at = { x: (e.clientX - box.left) * 765 / box.width, y: (e.clientY - box.top) * 503 / box.height };
      this.ours = this.isShown() && [...this.areas, ...this.buttons].some((r) => inside(r, at));
      const hit = this.ours && e.button === 0 ? this.buttons.find((b) => inside(b, at)) : null;
      if (hit)
        this.press(hit.id);
    }
    if (this.ours) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
  }

  press(id) {
    const now = Date.now();
    const again = this.pressed.id === id && now - this.pressed.at < PRESS_LOCK_MS;
    this.pressed = { id, at: now };
    if (!again)
      this.onPress(id);
  }

  // The client logs out after five minutes without the mouse, unless the script is running. Same spot, so nothing moves.
  nudge() {
    if (!this.canvas || typeof globalThis.PointerEvent !== "function")
      return;
    const box = this.canvas.getBoundingClientRect();
    const at = this.mouse ?? { clientX: box.left + 1, clientY: box.top + 1 };
    this.canvas.dispatchEvent(new PointerEvent("pointermove", { ...at, pointerType: "mouse", bubbles: true }));
  }
}

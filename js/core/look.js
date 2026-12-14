import { clamp } from "./base.js";

// Pointer Lock can report a cursor warp as one large relative movement.
export class MouseLook {
  constructor() {
    this.reset();
  }
  reset() {
    this.dx = 0;
    this.dy = 0;
    this.first = true;
  }
  move(x, y, sensitivity) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const scale = sensitivity * 0.001;
    const length = Math.hypot(x, y);
    if (!length) return;
    const limit = this.first ? 0.32 : 1.05;
    this.first = false;
    if (length > 480 || length * scale > limit) return;
    this.dx += x * scale;
    this.dy += y * scale;
  }
  apply(player) {
    // Bound a burst of queued input to one frame. Never replay a discarded jump.
    const scale = 1 / Math.max(1, Math.hypot(this.dx, this.dy) / 1.15);
    player.yaw -= this.dx * scale;
    player.pitch = clamp(player.pitch - this.dy * scale, -1.39, 1.39);
    this.dx = this.dy = 0;
  }
}

// input.js — keyboard and mouse for the pilot.
// One clear job: turn key presses and pointer drags into a control vector.

export class Input {
  constructor() {
    this.keys = new Set();
    this.pitch = 0; // -1 climb .. +1 dive
    this.roll = 0; // -1 left .. +1 right
    this.throttleDelta = 0; // -1 .. +1
    this.brake = false;
    this.cameraYaw = 0; // drag offset, radians; eases back to 0
    this.dragging = false;
    this.lastX = 0;
    this.anyKey = false;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);
      this.anyKey = true;
      if (e.code === 'KeyM') this.onMute?.();
      if (e.code === 'KeyR') this.onReset?.();
      if (e.code === 'KeyP' || e.code === 'Escape') this.onPause?.();
      if (e.code === 'Enter') this.onConfirm?.();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    // Drag with the mouse to look around; the view eases back behind the plane.
    const el = document.getElementById('game-canvas') || window;
    el.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
      el.setPointerCapture?.(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      this.cameraYaw += (e.clientX - this.lastX) * 0.004;
      this.cameraYaw = Math.max(-1.1, Math.min(1.1, this.cameraYaw));
      this.lastX = e.clientX;
    });
    const endDrag = () => {
      this.dragging = false;
    };
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);
  }

  // Read the current control vector from the held keys.
  poll() {
    const k = this.keys;
    this.pitch = 0;
    if (k.has('ArrowUp') || k.has('KeyI')) this.pitch -= 1;
    if (k.has('ArrowDown') || k.has('KeyK')) this.pitch += 1;
    this.roll = 0;
    if (k.has('ArrowLeft') || k.has('KeyA')) this.roll -= 1;
    if (k.has('ArrowRight') || k.has('KeyD')) this.roll += 1;
    this.throttleDelta = 0;
    if (k.has('KeyW') || k.has('ShiftLeft') || k.has('ShiftRight')) this.throttleDelta += 1;
    if (k.has('KeyS')) this.throttleDelta -= 1;
    this.brake = k.has('Space');
    // Ease the look-around offset back to centre when not dragging.
    if (!this.dragging) this.cameraYaw *= 0.94;
    return {
      pitch: this.pitch,
      roll: this.roll,
      throttleDelta: this.throttleDelta,
      brake: this.brake,
    };
  }
}

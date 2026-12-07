// One input state for keyboard, mouse and touch. The world only ever reads
// this object, so a new control scheme is a new writer, not a new game.
import { VIEW } from './config.js';

export class InputState {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    // Movement vector from keys or the virtual joystick, -1..1 on each axis.
    this.moveX = 0;
    this.moveY = 0;
    this.sprint = false;
    this.shootHeld = false;
    this.shootPressed = false; // true for exactly one frame after release
    this.shootCharge = 0;
    this.passPressed = false;
    this.confirmPressed = false; // Enter / click to start or play again
    this.moveTarget = null; // {x, y} in canvas coordinates, from a mouse click
    this.pointer = { x: VIEW.width / 2, y: VIEW.height / 2, active: false };
    this.touchMode = false;
    this.joystick = { active: false, id: null, baseX: 0, baseY: 0, dx: 0, dy: 0 };
    this.touchButtons = { shoot: false, pass: false };
    this._shootWasHeld = false;
    this._listeners = [];
  }

  attach() {
    const onKeyDown = (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
      if (event.repeat) return;
      this.keys.add(event.key.toLowerCase());
      if (event.key === 'Enter') this.confirmPressed = true;
      if (event.key.toLowerCase() === 'x' || event.key.toLowerCase() === 'k') this.passPressed = true;
      if (event.key.toLowerCase() === 'm') this.mutePressed = true;
      if (event.key.toLowerCase() === 'p') this.pausePressed = true;
    };
    const onKeyUp = (event) => this.keys.delete(event.key.toLowerCase());
    const onPointerDown = (event) => this.handlePointerDown(event);
    const onPointerMove = (event) => this.handlePointerMove(event);
    const onPointerUp = (event) => this.handlePointerUp(event);
    const onBlur = () => {
      this.keys.clear();
      this.joystick.active = false;
      this.shootHeld = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    this.canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('blur', onBlur);
    this._listeners.push(
      ['keydown', onKeyDown], ['keyup', onKeyUp], ['blur', onBlur],
    );
    this._pointerHandlers = { onPointerDown, onPointerMove, onPointerUp };
  }

  // Canvas CSS pixels -> logical game coordinates.
  toGameCoords(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  handlePointerDown(event) {
    const pos = this.toGameCoords(event);
    this.pointer = { ...pos, active: true };
    if (event.pointerType === 'touch') {
      this.touchMode = true;
      // Left half: the virtual joystick. Right side: shoot / pass buttons.
      if (pos.x < VIEW.width * 0.45 && pos.y > VIEW.height * 0.55) {
        this.joystick = { active: true, id: event.pointerId, baseX: pos.x, baseY: pos.y, dx: 0, dy: 0 };
        return;
      }
      if (this._hitTouchButton(pos, 'shoot')) { this.touchButtons.shoot = true; this.shootHeld = true; return; }
      if (this._hitTouchButton(pos, 'pass')) { this.touchButtons.pass = true; this.passPressed = true; return; }
      this.confirmPressed = true;
      return;
    }
    // Mouse: a click on the pitch steers the active player there; a click on
    // a button or overlay confirms instead.
    if (this._isOverlayClick(pos)) {
      this.confirmPressed = true;
      return;
    }
    this.moveTarget = pos;
  }

  handlePointerMove(event) {
    const pos = this.toGameCoords(event);
    this.pointer = { ...pos, active: event.buttons > 0 };
    if (this.joystick.active && event.pointerId === this.joystick.id) {
      const dx = pos.x - this.joystick.baseX;
      const dy = pos.y - this.joystick.baseY;
      const len = Math.hypot(dx, dy) || 1;
      const clamped = Math.min(64, len);
      this.joystick.dx = (dx / len) * clamped;
      this.joystick.dy = (dy / len) * clamped;
    }
  }

  handlePointerUp(event) {
    if (this.joystick.active && event.pointerId === this.joystick.id) {
      this.joystick = { active: false, id: null, baseX: 0, baseY: 0, dx: 0, dy: 0 };
    }
    if (event.pointerType === 'touch' && this.touchButtons.shoot) {
      this.touchButtons.shoot = false;
      this.shootHeld = false;
      this.shootPressed = true;
    }
    this.pointer.active = false;
  }

  // The two round touch buttons live at the bottom-right of the canvas.
  touchButtonRect(kind) {
    return kind === 'shoot'
      ? { x: VIEW.width - 118, y: VIEW.height - 118, r: 52 }
      : { x: VIEW.width - 226, y: VIEW.height - 92, r: 40 };
  }

  _hitTouchButton(pos, kind) {
    const b = this.touchButtonRect(kind);
    return Math.hypot(pos.x - b.x, pos.y - b.y) <= b.r + 8;
  }

  // The mute toggle (top-right) and the big centre buttons are DOM-free
  // canvas regions; a click there confirms instead of steering.
  _isOverlayClick(pos) {
    const inMute = pos.x > VIEW.width - 64 && pos.y < 64;
    return inMute;
  }

  // Called once per frame by the main loop: folds keys + joystick + mouse
  // target into the movement vector and edge-triggered actions.
  poll() {
    const k = this.keys;
    let x = 0;
    let y = 0;
    if (k.has('a') || k.has('arrowleft')) x -= 1;
    if (k.has('d') || k.has('arrowright')) x += 1;
    if (k.has('w') || k.has('arrowup')) y -= 1;
    if (k.has('s') || k.has('arrowdown')) y += 1;
    if (this.joystick.active) {
      x = this.joystick.dx / 64;
      y = this.joystick.dy / 64;
    }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    this.moveX = x;
    this.moveY = y;
    this.sprint = k.has('shift');
    const held = k.has(' ') || this.touchButtons.shoot;
    this.shootHeld = held;
    // Release after a hold fires one shot, charged by how long it was held.
    if (this._shootWasHeld && !held && this.shootCharge > 0.05) this.shootPressed = true;
    this._shootWasHeld = held;
    if (held) this.shootCharge = Math.min(1, this.shootCharge + 1 / 42);
    else if (!this.shootPressed) this.shootCharge = 0;
  }

  // Edge-triggered flags are consumed by the world each frame.
  consumeEdges() {
    const edges = {
      shootPressed: this.shootPressed,
      shootCharge: this.shootCharge,
      passPressed: this.passPressed,
      confirmPressed: this.confirmPressed,
      mutePressed: this.mutePressed === true,
      pausePressed: this.pausePressed === true,
    };
    this.shootPressed = false;
    this.shootCharge = 0;
    this.passPressed = false;
    this.confirmPressed = false;
    this.mutePressed = false;
    this.pausePressed = false;
    return edges;
  }
}

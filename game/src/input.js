// input.js — keyboard and mouse state for Cloudpost Courier.
//
// One job: turn raw browser events into a plain state object the flight
// model reads every frame. No game logic lives here.
//
//   pitch    -1 (push over) .. +1 (climb)   ArrowUp / ArrowDown, stick style
//   roll     -1 (bank left) .. +1 (bank right)
//   rudder   -1 .. +1                        A / D
//   throttleUp / throttleDown                W / S held
//   brake                                    B held
//   mousePitch / mouseRoll                   while the pointer is held down
// One-shot flags (pause, mute, restart) are latched and cleared by game.js.

'use strict';

const Input = {
  pitch: 0,
  roll: 0,
  rudder: 0,
  throttleUp: false,
  throttleDown: false,
  brake: false,
  mouseActive: false,
  mousePitch: 0,
  mouseRoll: 0,
  pausePressed: false,
  mutePressed: false,
  restartPressed: false,

  _keys: Object.create(null),
  _canvas: null,

  attach(canvas) {
    this._canvas = canvas;
    window.addEventListener('keydown', (e) => this._onKey(e, true));
    window.addEventListener('keyup', (e) => this._onKey(e, false));
    canvas.addEventListener('pointerdown', (e) => {
      this.mouseActive = true;
      this._setMouse(e);
    });
    window.addEventListener('pointermove', (e) => {
      if (this.mouseActive) this._setMouse(e);
    });
    window.addEventListener('pointerup', () => {
      this.mouseActive = false;
      this.mousePitch = 0;
      this.mouseRoll = 0;
    });
    window.addEventListener('blur', () => {
      this._keys = Object.create(null);
      this._refresh();
    });
  },

  _setMouse(e) {
    const r = this._canvas.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
    // Drag up to climb, down to descend; drag sideways to bank.
    this.mouseRoll = Math.max(-1, Math.min(1, nx * 1.2));
    this.mousePitch = Math.max(-1, Math.min(1, -ny * 1.2));
  },

  _onKey(e, down) {
    const handled = [
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
    ].includes(e.code);
    if (handled) e.preventDefault();
    if (down && !e.repeat) {
      if (e.code === 'KeyP') this.pausePressed = true;
      if (e.code === 'KeyM') this.mutePressed = true;
      if (e.code === 'KeyR') this.restartPressed = true;
    }
    this._keys[e.code] = down;
    this._refresh();
  },

  _refresh() {
    const k = this._keys;
    // Stick style: ArrowDown pulls the nose up, ArrowUp pushes it down.
    this.pitch = (k.ArrowDown ? 1 : 0) + (k.ArrowUp ? -1 : 0);
    this.roll = (k.ArrowRight ? 1 : 0) + (k.ArrowLeft ? -1 : 0);
    this.rudder = (k.KeyD ? 1 : 0) + (k.KeyA ? -1 : 0);
    this.throttleUp = !!k.KeyW;
    this.throttleDown = !!k.KeyS;
    this.brake = !!k.KeyB;
  },

  // Combined stick command: keyboard wins, mouse adds while dragging.
  stick() {
    return {
      pitch: Math.max(-1, Math.min(1, this.pitch + (this.mouseActive ? this.mousePitch : 0))),
      roll: Math.max(-1, Math.min(1, this.roll + (this.mouseActive ? this.mouseRoll : 0))),
      rudder: this.rudder,
    };
  },
};

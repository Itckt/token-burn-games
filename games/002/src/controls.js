(() => {
  "use strict";
  const movementKeys = ["KeyW", "KeyA", "KeyS", "KeyD"];
  const bufferTime = 0.12;

  // Keep taps between display frames, with a short grace period at cooldown edges.
  class Controls {
    constructor() {
      this.keys = new Set();
      this.clear();
    }
    clear() {
      this.keys.clear();
      this.held = false;
      this.tap = false;
      this.dash = false;
      this.pulse = false;
      this.vane = false;
      this.rally = false;
      this.rallyPoint = null;
      this.focusTarget = undefined;
      this.pass = false;
      this.passPoint = null;
      this.cards = [];
      this.grace = {tap:0, dash:0, pulse:0};
    }
    queue(action) {
      // A second edge replaces no more than one pending action.
      if (!this[action]) this.grace[action] = bufferTime;
      this[action] = true;
    }
    press(code, ground) {
      if (movementKeys.includes(code)) this.keys.add(code);
      if (code === "Space") this.queue("dash");
      if (code === "KeyE") this.queue("pulse");
      if (code === "KeyF") this.vane = true;
      if (code === "KeyR") {
        this.rally = true;
        this.rallyPoint = ground;
      }
      if (code === "KeyQ") {
        this.pass = true;
        this.passPoint = ground;
      }
      if (code === "Digit1" || code === "Digit2") this.card(code === "Digit1" ? 0 : 1);
    }
    card(slot) {
      if (this.cards.length < 2) this.cards.push(slot);
    }
    trigger() {
      this.queue("tap");
      this.held = true;
    }
    buffered(action, valid, ready, dt) {
      if (!this[action]) return false;
      this.grace[action] -= dt;
      if (!valid || this.grace[action] < -1e-8) {
        this[action] = false;
        this.grace[action] = 0;
        return false;
      }
      if (!ready) return false;
      this[action] = false;
      this.grace[action] = 0;
      return true;
    }
    sample(cameraYaw, aim, match, dt=1/60) {
      const right = Number(this.keys.has("KeyD")) - Number(this.keys.has("KeyA"));
      const down = Number(this.keys.has("KeyS")) - Number(this.keys.has("KeyW"));
      const c = Math.cos(cameraYaw), s = Math.sin(cameraYaw);
      let fire = this.held || this.tap, dash = this.dash, pulse = this.pulse;
      if (match) {
        const player = match.actors?.[0];
        const live = match.phase === "playing" && player?.hp > 0;
        const step = Math.min(0.05, Number.isFinite(dt) && dt > 0 ? dt : 1/60,
          Number.isFinite(match.remaining) ? Math.max(0,match.remaining) : Infinity);
        // Game cooldowns tick down before actions; dodge protection ends afterwards.
        const ready = value => value <= step + 1e-8;
        const carrying = match.relay?.carrier === player?.id;
        dash = this.buffered("dash", live && (!carrying || this.pass), live && ready(player.dashCd), step);
        const canAttack = live && !dash && player.dashLeft <= 0;
        pulse = this.buffered("pulse", live, canAttack && ready(player.pulseCd), step);
        const tap = this.buffered("tap", live, canAttack && ready(player.fireCd), step);
        fire = live && (this.held || tap);
      } else {
        // Preserve the one-tick sampling API for callers without simulation state.
        this.tap = this.dash = this.pulse = false;
        this.grace = {tap:0, dash:0, pulse:0};
      }
      const input = {
        mx: right * c + down * s, mz: down * c - right * s,
        aimX: aim?.[0], aimZ: aim?.[2], fire,
        dash, pulse, vane: this.vane, card: this.cards.shift(),
        rally: this.rally, rallyX: this.rallyPoint?.[0], rallyZ: this.rallyPoint?.[2],
        focusTarget: this.focusTarget,
        pass: this.pass, passX: this.passPoint?.[0], passZ: this.passPoint?.[2]
      };
      this.vane = this.rally = this.pass = false;
      this.rallyPoint = this.passPoint = null;
      this.focusTarget = undefined;
      return input;
    }
  }
  const api = { Controls, movementKeys, bufferTime };
  if (typeof module === "object" && module.exports) module.exports = api;
  else (globalThis.Slipwake ||= {}).controls = api;
})();

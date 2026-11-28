(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Atlas.minibus = factory();
})(globalThis, function () {
  'use strict';
  const MAX_SPEED = 15, ACCELERATION = 2.3, BRAKE = 4.4, COAST = .65, DWELL = 1.8;
  const modes = {
    local: {name:'街坊班', en:'Local', radius:9, limit:0, minutes:16*60+30, date:'2026-11-26', brake:BRAKE, maxScore:400},
    express: {name:'黃昏快班', en:'Express', radius:5, limit:155, minutes:17*60+38, date:'2026-11-26', brake:BRAKE, maxScore:400},
    rain: {name:'雨夜接駁', en:'Night shuttle', radius:6, limit:210, minutes:21*60+10, date:'2026-06-21', brake:3, maxScore:600}
  };
  const SAVE_KEY = 'campus-atlas.minibus.v1.';
  function clock(seconds) {
    const s = Math.max(0,Math.floor(seconds));
    return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
  }
  function brakingDistance(speed, deceleration=BRAKE) { return speed*speed/(2*deceleration); }
  class Service {
    constructor(route, mode = 'local') {
      this.reset(mode,route);
    }
    reset(mode, route=this.route) {
      this.route = route;
      this.mode = Object.hasOwn(modes,mode) ? mode : 'local';
      this.phase = 'ready';
      this.paused = false;
      this.distance = this.speed = this.elapsed = this.dwell = this.score = 0;
      this.calls = [];
      this.bendCalls = [];
      this.bendPeak = 0;
      this.assisted = false;
    }
    get rules() { return modes[this.mode]; }
    get stop() { return this.route.stops[this.calls.length]; }
    get gap() { return this.stop ? this.stop.at-this.distance : 0; }
    get inBay() { return !!this.stop && Math.abs(this.gap) <= this.rules.radius; }
    get predictedError() { return brakingDistance(this.speed,this.rules.brake)-this.gap; }
    get bend() { return this.mode==='rain' ? this.route.bends?.[this.bendCalls.length] : undefined; }
    get bendAhead() {
      const b=this.bend;
      return this.phase==='driving' && b && b.enter-this.distance<105 && b.at<this.stop.at ? b : null;
    }
    get active() { return ['driving','boarding','missed'].includes(this.phase); }
    get cue() {
      if (this.phase === 'missed') return 'missed';
      if (this.phase === 'boarding') return 'boarding';
      if (this.inBay && this.speed === 0) return 'doors';
      const b = this.bendAhead;
      if (b) {
        const slowBy = brakingDistance(this.speed,this.rules.brake)-brakingDistance(b.limit/3.6,this.rules.brake);
        if (slowBy>0 && b.enter-this.distance<=slowBy+this.speed*.9+2) return 'bend-brake';
        return this.distance>=b.enter ? 'bend-hold' : 'bend-ahead';
      }
      if (this.predictedError >= -(this.speed*.18+.55)) return 'brake';
      if (this.gap < 45) return 'approach';
      return 'drive';
    }
    start() { if (this.phase === 'ready') this.phase = 'driving'; }
    pause() { if (this.active) this.paused = true; }
    expire() {
      if (!this.rules.limit || this.elapsed < this.rules.limit) return false;
      this.elapsed = this.rules.limit;
      this.speed = 0;
      this.phase = 'expired';
      return true;
    }
    action() {
      if (this.paused) return false;
      if (this.phase === 'missed') {
        this.distance = Math.max(0,this.stop.at-42);
        this.assisted = true;
        this.elapsed += 5;
        if (!this.expire()) this.phase = 'driving';
        return true;
      }
      if (this.phase !== 'driving' || !this.inBay || this.speed > 0) return false;
      const error = Math.abs(this.gap);
      const points = this.assisted ? 50 : error <= 1.5 ? 100 :
        Math.round(95 - 30 * error / this.rules.radius);
      this.calls.push({stop:this.stop, error, points, assisted:this.assisted});
      this.score += points;
      this.assisted = false;
      this.dwell = 0;
      this.phase = 'boarding';
      return true;
    }
    measureBend(from, initialSpeed, acceleration) {
      const b=this.bend;
      if (!b || this.distance<=from || this.distance<b.enter || from>b.exit) return;
      // Sample the peak inside the gate, even if this frame straddles a line.
      const at=acceleration>0 ? Math.min(this.distance,b.exit) : Math.max(from,b.enter);
      const peak=Math.sqrt(Math.max(0,initialSpeed**2+2*acceleration*(at-from)));
      this.bendPeak=Math.max(this.bendPeak,Math.min(MAX_SPEED,peak));
      if (this.distance < b.exit) return;
      const kmh=Math.round(this.bendPeak*3.6);
      const points=Math.max(0,50-5*Math.max(0,kmh-b.limit));
      this.bendCalls.push({bend:b,kmh,points,elapsed:this.elapsed});
      this.score+=points;
      this.bendPeak=0;
    }
    step(dt, throttle, brake) {
      if (!Number.isFinite(dt) || dt <= 0 || this.paused || !this.active) return;
      dt = Math.min(dt,.25);
      this.elapsed += dt;
      // Opening the final doors before the deadline earns the last call.
      if (this.calls.length < this.route.stops.length && this.expire()) return;
      if (this.phase === 'boarding') {
        this.dwell += dt;
        if (this.dwell >= DWELL) this.phase = this.stop ? 'driving' : 'complete';
        return;
      }
      if (this.phase !== 'driving') return;
      const a = brake ? -this.rules.brake : throttle ? ACCELERATION : -COAST;
      const from=this.distance, initialSpeed=this.speed;
      const v = Math.min(MAX_SPEED,Math.max(0,this.speed+a*dt));
      // Integrate up to the cap or standstill, then coast at the capped speed.
      const changeTime = (v-this.speed)/a;
      this.distance += (this.speed+v)*.5*changeTime + v*(dt-changeTime);
      this.speed = v;
      if (this.gap < -this.rules.radius) {
        this.distance = this.stop.at+this.rules.radius;
        this.speed = 0;
        this.phase = 'missed';
      }
      this.measureBend(from,initialSpeed,a);
    }
  }
  function readBest(storage,mode) {
    try {
      const r = JSON.parse(storage().getItem(SAVE_KEY+mode));
      return r && Object.hasOwn(modes,mode) && Number.isInteger(r.score) && r.score >= 0 && r.score <= modes[mode].maxScore &&
        Number.isFinite(r.elapsed) && r.elapsed > 0 ? r : null;
    } catch { return null; }
  }
  function saveBest(storage, game) {
    const old = readBest(storage,game.mode);
    if (game.phase !== 'complete') return old;
    if (old && (old.score > game.score || old.score === game.score && old.elapsed <= game.elapsed)) return old;
    const best = {score:game.score, elapsed:game.elapsed};
    try { storage().setItem(SAVE_KEY+game.mode, JSON.stringify(best)); }
    catch { return {...best, sessionOnly:true}; }
    return best;
  }
  return {Service, modes, clock, brakingDistance, readBest, saveBest, SAVE_KEY, DWELL};
});

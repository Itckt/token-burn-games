(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MongKokShift = factory();
})(globalThis, function () {
  'use strict';
  const settings = {
    practice: {windows: [12, 9, 7], limit: Infinity},
    express: {windows: [7, 5, 3.5], limit: 95}
  };
  const key = 'nightferry.mong-kok.shift.v1';
  const maxSpeed = 14, braking = 5.5, dwell = 1.6;
  function create(stops, mode = 'practice') {
    return {stops, mode: Object.hasOwn(settings, mode) ? mode : 'practice', phase: 'ready', metres: 0,
      speed: 0, elapsed: 0, stop: 0, scores: [], misses: 0, doorTime: 0, resumedPhase: null, outcome: null};
  }
  function start(s) {
    if (s.phase === 'ready') s.phase = 'driving';
  }
  function remaining(s) { return Math.max(0, settings[s.mode].limit - s.elapsed); }
  function allowance(s) { return settings[s.mode].windows[Math.min(s.stop, s.stops.length - 1)]; }
  function distanceLeft(s) { return s.stop < s.stops.length ? s.stops[s.stop].metres - s.metres : 0; }
  function cue(s) {
    const left = distanceLeft(s), bay = allowance(s);
    if (Math.abs(left) <= bay) return s.speed <= .4 ? 'doors' : 'brake';
    const brakingDistance = s.speed * s.speed / (2 * braking);
    if (left < brakingDistance + s.speed * .55 + 1.2) return 'brake';
    if (s.speed > 3 && left < brakingDistance + s.speed * 1.7 + 4) return 'coast';
    return 'drive';
  }
  function openDoors(s) {
    if (s.phase !== 'driving') return false;
    const error = Math.abs(distanceLeft(s)), radius = allowance(s);
    if (s.speed > .4 || error > radius) return false;
    const points = Math.max(25, Math.round(100 - 47 * error / radius) - 12 * s.misses);
    s.scores.push({points, error, misses: s.misses});
    s.speed = 0; s.doorTime = 0; s.phase = 'boarding';
    return true;
  }
  function finish(s, outcome) {
    s.phase = 'result'; s.speed = 0; s.outcome = outcome;
  }
  function advance(s, dt, drive = false, brake = false) {
    if (!Number.isFinite(dt) || dt <= 0 || (s.phase !== 'driving' && s.phase !== 'boarding')) return;
    // The shift clock counts real active time. Bound motion on a stalled frame
    // so a returning driver never jumps several bus lengths through a stop.
    const lastBoarding = s.phase === 'boarding' && s.stop === s.stops.length - 1;
    const time = lastBoarding ? dt : Math.min(dt, remaining(s));
    if (!lastBoarding) s.elapsed += time;
    if (s.phase === 'boarding') {
      s.doorTime += time;
      if (s.doorTime >= dwell) {
        s.stop++; s.misses = 0;
        if (s.stop === s.stops.length) finish(s, 'complete');
        else s.phase = 'driving';
      }
    } else {
      let motion = Math.min(time, .25);
      while (motion > 1e-8) {
        const step = Math.min(motion, 1 / 60), before = s.speed;
        const acceleration = brake ? -braking : drive ? 3 - .045 * before : -.46 - .024 * before;
        s.speed = Math.max(0, Math.min(maxSpeed, before + step * acceleration));
        s.metres += (before + s.speed) * .5 * step;
        motion -= step;
      }
      if (distanceLeft(s) < -allowance(s)) { s.phase = 'missed'; s.speed = 0; s.misses++; }
    }
    if (s.phase !== 'result' && !lastBoarding && remaining(s) <= 0) finish(s, 'timeout');
  }
  function retry(s) {
    if (s.phase !== 'missed') return;
    if (s.mode === 'express') s.elapsed = Math.min(settings.express.limit, s.elapsed + 5);
    if (remaining(s) <= 0) { finish(s, 'timeout'); return; }
    s.metres = Math.max(0, s.stops[s.stop].metres - 38); s.speed = 0; s.phase = 'driving';
  }
  function pause(s) {
    if (s.phase === 'driving' || s.phase === 'boarding') {
      s.resumedPhase = s.phase; s.phase = 'paused';
    }
  }
  function resume(s) {
    if (s.phase === 'paused') { s.phase = s.resumedPhase; s.resumedPhase = null; }
  }
  function total(s) {
    const bonus = s.outcome === 'complete' && s.mode === 'express' ? Math.floor(remaining(s)) : 0;
    return s.scores.reduce((sum, shot) => sum + shot.points, bonus);
  }
  function readBest(storage, mode) {
    try {
      const best = Number(storage.getItem(key + '.' + mode));
      return Number.isInteger(best) && best >= 0 && best <= 395 ? best : 0;
    } catch (_) { return 0; }
  }
  function record(storage, s) {
    const best = Math.max(total(s), readBest(storage, s.mode));
    try { storage.setItem(key + '.' + s.mode, String(best)); return {best, saved: true}; }
    catch (_) { return {best, saved: false}; }
  }
  return {settings, maxSpeed, dwell, create, start, advance, remaining, allowance, distanceLeft, cue,
    openDoors, pause, resume, retry, total, readBest, record};
});

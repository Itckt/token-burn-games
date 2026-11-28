(function (root, factory) {
  const common = typeof module === 'object' && module.exports;
  const api = factory(common ? require('./coils.js') : root.Rift.coils);
  if (common) module.exports = api;
  else (root.Rift = root.Rift || {}).transit = api;
})(globalThis, function (Coils) {
  'use strict';

  const COST = 1, RECHARGE = 12, REACH = 2.2;
  const PERIOD = 14, WARNING = 3, HOLD = 2, TARGET = 3, BOOST = 1.3, RUSH_REACH = 1.6;
  const EPSILON = 1e-8;

  function create() { return {readyAt:[0, 0], moved:[0, 0]}; }

  // The preview and the order use exactly the same deterministic selection.
  // A whole group never jumps: one machine nearest the footbridge goes first.
  function candidate(s, team, fromLane) {
    if (![0, 1].includes(team) || ![0, 1].includes(fromLane)) return null;
    let best = null;
    for (const unit of s.units) {
      if (unit.team !== team || unit.lane !== fromLane || unit.hp <= 0 || unit.cardId === 'carrier' ||
          Math.abs(unit.x) > REACH + EPSILON || Coils.isSnared(unit, s.age)) continue;
      if (!best || Math.abs(unit.x) < Math.abs(best.x) ||
          (Math.abs(unit.x) === Math.abs(best.x) && unit.id < best.id)) best = unit;
    }
    return best;
  }
  function canTransfer(s, team, fromLane) {
    if (![0, 1].includes(team) || ![0, 1].includes(fromLane)) return 'Invalid transfer lane';
    if (s.phase !== 'playing') return s.phase === 'ready' ? 'Deploy a card first' : 'Transfer requires a live match';
    if (s.age < s.transit.readyAt[team] - EPSILON) return 'Footbridge recharging';
    if (s.energy[team] + EPSILON < COST) return 'Need 1 energy';
    if (!candidate(s, team, fromLane)) return 'No free machine near the center of Lane ' + (fromLane ? 'B' : 'A');
    return '';
  }

  function createRush() {
    return {score:[0, 0], lane:0, phase:'incoming', opensAt:WARNING, closesAt:PERIOD,
      holder:null, held:0, contested:false, claimedBy:null, cycle:0};
  }
  function activeLane(s) {
    if (s.mode !== 'rush') return null;
    const route = s.objective;
    return route.phase !== 'done' && s.age >= route.opensAt - EPSILON && s.age < route.closesAt - EPSILON ? route.lane : null;
  }
  function advanceRush(s, from, to, onClaim) {
    const route = s.objective;
    if (route.phase === 'done' || to < route.opensAt - EPSILON) return;
    const closesAt = Math.min(route.closesAt, s.duration);
    if (route.phase === 'incoming') route.phase = 'open';
    if (route.phase === 'open') {
      let presence = 0;
      for (const unit of s.units) {
        if (unit.hp > 0 && unit.lane === route.lane && Math.abs(unit.x) <= RUSH_REACH + EPSILON) presence |= 1 << unit.team;
      }
      const holder = presence === 1 ? 0 : presence === 2 ? 1 : null;
      if (holder === null || holder !== route.holder) route.held = 0;
      route.holder = holder;
      route.contested = presence === 3;
      if (holder !== null) {
        route.held += Math.max(0, Math.min(to, closesAt) - Math.max(from, route.opensAt));
        if (route.held >= HOLD - EPSILON) {
          route.held = HOLD;
          route.phase = 'claimed';
          route.claimedBy = holder;
          route.score[holder]++;
          onClaim(s, holder, route.lane);
        }
      }
    }
    // Resolve the closing tick before changing lanes. A last-tick link counts.
    if (to >= closesAt - EPSILON) {
      if (closesAt >= s.duration - EPSILON) {
        route.phase = 'done';
      } else {
        route.cycle++;
        route.lane = 1 - route.lane;
        route.opensAt = route.cycle * PERIOD + WARNING;
        route.closesAt = Math.min((route.cycle + 1) * PERIOD, s.duration);
        route.phase = 'incoming';
        route.holder = route.claimedBy = null;
        route.held = 0;
        route.contested = false;
      }
    }
  }
  function rushOutcome(s) {
    const [you, rival] = s.objective.score;
    if (Math.max(you, rival) < TARGET && s.time > 0) return null;
    return {winner:you === rival ? null : you > rival ? 0 : 1,
      reason:Math.max(you, rival) >= TARGET ? 'Greenlight links complete' : 'Greenlight time limit'};
  }
  function rushReadout(s) {
    const route = s.objective, lane = route.lane ? 'B' : 'A';
    const score = 'You ' + route.score[0] + ' / Vanta ' + route.score[1] + ' · First to ' + TARGET;
    if (s.phase === 'ended') return {text:'Greenlight links · ' + score, progress:1};
    if (s.age < route.opensAt - EPSILON) return {text:'Lane ' + lane + ' opens in ' + Math.max(0, Math.ceil(route.opensAt - s.age - EPSILON)) + 's · ' + score, progress:0};
    const remaining = Math.max(0, Math.ceil(route.closesAt - s.age - EPSILON));
    const condition = route.phase === 'claimed' ? (route.claimedBy ? 'Vanta linked' : 'You linked') :
      route.contested ? 'Contested — clear the center' : route.holder === null ? 'Hold center alone for 2s' :
      (route.holder ? 'Vanta linking' : 'Linking') + ' ' + Math.round(route.held / HOLD * 100) + '%';
    return {text:'Lane ' + lane + ' GREEN · ' + condition + ' · ' + remaining + 's · ' + score,
      progress:Math.min(1, route.held / HOLD)};
  }

  // Vanta buys a transfer only to contest a green route or meet an undefended
  // push near home. It leaves two energy available for a cheap reinforcement.
  function aiTransferLane(s) {
    if (s.energy[1] < COST + 2 || s.age < s.transit.readyAt[1] - EPSILON) return null;
    const danger = [0, 0], defenders = [0, 0];
    for (const unit of s.units) if (unit.hp > 0 && unit.x > 2.4) {
      if (unit.team === 0) danger[unit.lane]++;
      else defenders[unit.lane]++;
    }
    let target = null;
    for (const lane of [0, 1]) if (danger[lane] >= 2 && defenders[lane] === 0 &&
        danger[1 - lane] === 0 && candidate(s, 1, 1 - lane)) target = lane;
    if (target === null && s.mode === 'rush' && s.objective.claimedBy !== 1) {
      const lane = s.objective.lane;
      if (danger[1 - lane] === 0 && candidate(s, 1, 1 - lane) &&
          !s.units.some(unit => unit.hp > 0 && unit.team === 1 && unit.lane === lane && Math.abs(unit.x) <= RUSH_REACH)) target = lane;
    }
    return target === null ? null : 1 - target;
  }

  return {COST, RECHARGE, REACH, PERIOD, WARNING, HOLD, TARGET, BOOST, RUSH_REACH,
    create, candidate, canTransfer, createRush, activeLane, advanceRush, rushOutcome, rushReadout, aiTransferLane};
});

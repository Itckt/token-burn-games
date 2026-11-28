(function (root, factory) {
  const common = typeof module === 'object' && module.exports;
  const load = name => common ? require('./' + name) : root.Rift[name];
  const api = factory(load('place'), load('route'), load('coils'));
  if (common) module.exports = api;
  else root.Rift.bridgeRelay = api;
})(globalThis, function (Place, Route, Coils) {
  'use strict';

  // Wai Hang to the southern campus. The northern connector meets BU Bridge
  // at an interior node. Follow only the southbound arm of that way.
  const wayIds = [293754624, 152360107, 563364066, 922423548, 563364067];
  const ways = wayIds.map(id => Place.BRIDGES.find(bridge => bridge.source.id === id));
  const [north, main, shaw, link, south] = ways.map(way => way.points);
  const junction = main.findIndex(point => Place.distanceMeters(point, north[0]) < .02);
  if (junction < 0) throw new Error('Northern connector does not meet BU Bridge');
  const full = Route.measure([[...north].reverse(), main.slice(junction), [...shaw].reverse(), link, [...south].reverse()]);
  const gates = ['shaw-tower', 'wing-lung-building', 'wu-yee-sun-building'].map((id, i) => {
    const landmark = Place.LANDMARKS.find(item => item.id === id);
    const meters = Route.nearestMeters(full, landmark);
    const building = Place.BUILDINGS.find(item => item.id === landmark.sourceIds[0]);
    return {landmark, ref:building.ref, meters, lane:i % 2, point:Route.at(full, meters)};
  });
  const finishMeters = gates.at(-1).meters;
  const path = [...full.filter(p => p.meters < finishMeters), {...gates.at(-1).point, meters:finishMeters}];
  const centerAt = meters => Route.at(path, meters);
  const deckHeight = ways[1].y;
  const DURATION = 85, THRESHOLD = 2.2, SPEED = [0, 7.5, 12], EPSILON = 1e-8;

  function create() {
    return {meters:[0,0], prevMeters:[0,0], score:[0,0], splits:[[],[]]};
  }
  function linkedCrew(s, team, lane) {
    let count = 0;
    for (const u of s.units) {
      if (u.team !== team || u.lane !== lane || u.hp <= 0 || Coils.isSnared(u, s.age)) continue;
      if ((team === 0 ? u.x : -u.x) >= -THRESHOLD && ++count === SPEED.length-1) break;
    }
    return count;
  }
  function advance(s, from, to, onGate) {
    const race = s.objective;
    for (const team of [0, 1]) {
      race.prevMeters[team] = race.meters[team];
      let time = from;
      while (time < to && race.score[team] < gates.length) {
        const leg = race.score[team], gate = gates[leg];
        const speed = SPEED[linkedCrew(s, team, gate.lane)];
        if (!speed) break;
        const arrival = time + (gate.meters - race.meters[team])/speed;
        if (arrival > to + EPSILON) {
          race.meters[team] += (to-time)*speed;
          break;
        }
        time = Math.min(arrival, to);
        race.meters[team] = gate.meters;
        race.splits[team].push(time);
        race.score[team]++;
        onGate(s, team, leg);
      }
    }
  }
  function outcome(s) {
    const {score, splits, meters} = s.objective;
    const finished = Math.max(...score) === gates.length;
    if (!finished && s.time > 0) return null;
    const both = Math.min(...score) === gates.length;
    // Resolve both transmissions before deciding. Arrival times distinguish
    // two finishes that fall inside the same simulation tick.
    const lead = both ? splits[1].at(-1) - splits[0].at(-1) : meters[0] - meters[1];
    return {winner:Math.abs(lead) < EPSILON ? null : lead > 0 ? 0 : 1,
      reason:finished ? 'Bridge relay finish' : 'Bridge relay distance'};
  }
  function readout(s) {
    const {score, meters} = s.objective, gate = gates[score[0]];
    if (!gate || s.phase === 'ended') {
      return {text:'你 ' + meters[0].toFixed(1) + ' m · Vanta ' + meters[1].toFixed(1) + ' m'};
    }
    const lane = gate.lane ? 'B' : 'A', crew = linkedCrew(s, 0, gate.lane);
    return {text:lane + ' 線 → ' + gate.landmark.name + ' · 餘 ' + Math.ceil(gate.meters-meters[0]) + ' m · ' +
      (crew ? '傳送中 ' + SPEED[crew] + ' m/s' : '派機械過發光標線 ' + (gate.lane ? 'E' : 'Q'))};
  }
  return {wayIds, path, gates, finishMeters, deckHeight, centerAt, DURATION, THRESHOLD, SPEED,
    create, linkedCrew, advance, outcome, readout};
});

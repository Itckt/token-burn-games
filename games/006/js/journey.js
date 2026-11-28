(function () {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const route = node ? require('./route.js') : Nightline.route;
  const { LENGTH, STATIONS, legLength, openAir } = route;
  const LEGS = STATIONS.length, MAX_SCORE = LEGS * 100;
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  const positionOnLoop = ride => ((ride.position % LENGTH) + LENGTH) % LENGTH;

  // These are original keepsakes from this fictional line, not real MTR awards.
  const STAMPS = Object.freeze([
    { id: 'kowloon', title: '九龍塘出發', description: '由九龍塘嘅綠色馬賽克月台出發。',
      hint: '停靠九龍塘，按 V 望右邊月台，再蓋印。', at: 0 },
    { id: 'court', title: '天台三對三', description: '高架橋旁邊，放學之後再打一場。',
      hint: '由九龍塘出發，駛上第一段高架橋；望右前方嘅天台球場。', at: 128 },
    { id: 'campus', title: '放學食西多', description: '校園站嘅街坊海報同深夜小食。',
      hint: '停靠校園站，按 V 望右邊月台同海報，再蓋印。', at: 432 },
    { id: 'shuttle', title: '擦身而過', description: '同左邊軌道嘅校園接駁車打個招呼。',
      hint: '喺高架橋按 L 望左邊；接駁車駛到身旁嗰刻再蓋印。', at: 100 },
    { id: 'lion', title: '獅子山下', description: '由樂富開出，喺高架橋望獅子山。',
      hint: '由樂富開出上高架橋，望正前至右前方嘅山景。', at: 1510 }
  ].map(stamp => Object.freeze(stamp)));
  const ids = new Set(STAMPS.map(stamp => stamp.id));

  function validStamps(values) {
    if (!Array.isArray(values)) return [];
    return STAMPS.filter(stamp => values.includes(stamp.id)).map(stamp => stamp.id);
  }

  function create(saved = {}) {
    if (!saved || typeof saved !== 'object') saved = {};
    return { active: false, startCount: 0, startStation: 0, processedCount: 0,
      legs: [], score: 0, result: null,
      best: Number.isInteger(saved.best) && saved.best >= 0 && saved.best <= MAX_SCORE ? saved.best : 0,
      stamps: validStamps(saved.stamps) };
  }

  function serialize(state) {
    return { version: 1,
      best: Number.isInteger(state.best) && state.best >= 0 && state.best <= MAX_SCORE ? state.best : 0,
      stamps: validStamps(state.stamps) };
  }

  function start(state, ride) {
    if (ride.paused) return '先繼續行車，再開始五站夜更。';
    if (ride.berth === null) return '返到月台先開始夜更；唔使由九龍塘重新出發。';
    state.active = true;
    state.startCount = state.processedCount = ride.sheet.count;
    state.startStation = ride.berth;
    state.legs = [];
    state.score = 0;
    state.result = null;
    return '';
  }

  function cancel(state) {
    state.active = false;
    state.startCount = state.processedCount = 0;
    state.legs = [];
    state.score = 0;
    state.result = null;
  }

  function scoreLeg(entry) {
    // Timing uses the same rounded seconds and booked allowance as the run sheet.
    const difference = Math.abs(entry.seconds - entry.booked);
    const timing = finite(difference) ? Math.round(clamp(40 - Math.max(0, difference - 5) * 2, 0, 40)) : 0;
    const quality = entry.quality || {};
    const forceScore = (value, limit) => finite(value) && value >= 0 ?
      clamp(15 - Math.max(0, value - limit) * 15, 0, 15) : 0;
    const comfort = Math.round(forceScore(quality.peakBrake, 1.60) + forceScore(quality.peakSide, 1.05));
    const netEnergy = finite(entry.drawn) && finite(entry.returned) ? Math.max(0, entry.drawn - entry.returned) : null;
    // 1.20 kWh for a 432 m leg, scaled by distance; energy beyond three times
    // this allowance earns no economy points. Passenger mass stays in physics.
    const energyGoal = legLength(entry.from) / 360;
    const energy = netEnergy === null ? 0 : Math.round(clamp(30 - Math.max(0, netEnergy / energyGoal - 1) * 15, 0, 30));
    const points = { timing, comfort, energy };
    return { number: entry.number, from: entry.from, to: entry.to,
      seconds: entry.seconds, booked: entry.booked, netEnergy: netEnergy ?? 0, energyGoal,
      peakBrake: finite(quality.peakBrake) ? quality.peakBrake : null,
      peakSide: finite(quality.peakSide) ? quality.peakSide : null,
      points, score: timing + comfort + energy };
  }

  function grade(score) {
    if (score >= 450) return '九龍金牌司機';
    if (score >= 380) return '九龍銀牌司機';
    if (score >= 300) return '九龍銅牌司機';
    return '見習夜更完成';
  }

  function update(state, ride) {
    if (!state.active) return null;
    const fresh = ride.sheet.entries.filter(entry => entry.number > state.processedCount)
      .slice().sort((a, b) => a.number - b.number);
    let event = null;
    for (const entry of fresh) {
      if (!state.active) break;
      const leg = scoreLeg(entry);
      state.processedCount = entry.number;
      state.legs.push(leg);
      state.score += leg.score;
      event = { type: 'arrived', leg, count: state.legs.length };
      if (state.legs.length === LEGS) {
        state.active = false;
        // Let the final arrival open its doors, but do not auto-depart while
        // the driver is reading the result. Pausing the result UI is app-owned.
        ride.target = 0;
        const newBest = state.score > state.best;
        state.best = Math.max(state.best, state.score);
        state.result = { score: state.score, maxScore: MAX_SCORE, grade: grade(state.score),
          startStation: state.startStation, endStation: leg.to, newBest, best: state.best,
          seconds: state.legs.reduce((sum, item) => sum + item.seconds, 0),
          netEnergy: state.legs.reduce((sum, item) => sum + item.netEnergy, 0),
          legs: state.legs.map(item => ({ ...item, points: { ...item.points } })) };
        event = { type: 'finished', leg, count: LEGS, result: state.result };
      }
    }
    return event;
  }

  function lookingAtCourt(ride, camera, seat, pitch) {
    // A real point on the half-court, checked against the uploaded mesh rays.
    // Use the current eye and track heading, so looking further right only
    // counts once the train is close enough for the court to be beside it.
    const courtAt = ride.position - positionOnLoop(ride) + 184;
    const heading = Math.atan(route.trackSlope(ride.position));
    const cosine = Math.cos(heading), sine = Math.sin(heading);
    const eyeSide = -0.12 - 0.92 * seat, eyeRear = 4.50 * seat;
    const eyeX = route.trackOffset(ride.position) + eyeSide * cosine - eyeRear * sine;
    const eyeZ = eyeSide * sine + eyeRear * cosine;
    const dx = route.trackOffset(courtAt) + 13.5 - eyeX;
    const dy = 0.48 - (2.465 - 0.16 * seat);
    const dz = ride.position - courtAt - eyeZ;
    const yawToCourt = Math.atan2(dx, -dz) - heading - 0.105;
    const pitchToCourt = Math.atan2(dy, Math.hypot(dx, dz)) + 0.040;
    const difference = yawToCourt - camera.yaw;
    const yawError = Math.atan2(Math.sin(difference), Math.cos(difference));
    return seat < 0.35 && Math.abs(yawError) <= 0.65 && Math.abs(pitchToCourt - pitch) <= 0.38;
  }

  function sceneChecks(ride, camera, traffic) {
    const at = positionOnLoop(ride), yaw = camera.yaw;
    const pitch = finite(camera.pitch) ? camera.pitch : 0, seat = finite(camera.seat) ? camera.seat : 0;
    const inCab = seat < 0.35, level = pitch >= -0.40 && pitch <= 0.45;
    const platformView = inCab && level && yaw >= 1.7 && yaw <= 2.85;
    const beside = Array.isArray(traffic) && traffic.some(car => finite(car.at) && Math.abs(car.at - ride.position) <= 12);
    return {
      kowloon: { location: ride.berth === 0, view: platformView,
        look: '已到九龍塘；按 V 望右邊月台，再蓋印。' },
      court: { location: at >= 128 && at <= 180 && openAir(ride.position) > 0.6,
        view: lookingAtCourt(ride, camera, seat, pitch),
        look: '球場喺右前方；按 R 返駕駛位，望正前或稍向右。' },
      campus: { location: ride.berth === 1, view: platformView,
        look: '已到校園站；按 V 望右邊月台同海報，再蓋印。' },
      shuttle: { location: openAir(ride.position) > 0.6 && beside,
        view: inCab && level && yaw >= -2.1 && yaw <= -0.8,
        look: '接駁車到身旁喇；按 L 望左邊，再蓋印。' },
      lion: { location: at >= 1510 && at <= 1700 && openAir(ride.position) > 0.6,
        view: inCab && pitch >= -0.20 && pitch <= 0.45 && yaw >= -0.10 && yaw <= 0.95,
        look: '山景喺正前偏右；按 R，稍微望向右邊。' }
    };
  }

  function opportunity(state, ride, camera, traffic = []) {
    const collected = new Set(state.stamps.filter(id => ids.has(id)));
    const checks = sceneChecks(ride, camera, traffic);
    const count = collected.size;
    const remaining = STAMPS.filter(stamp => !collected.has(stamp.id));
    if (!remaining.length) return { id: null, title: '五個印齊晒！', description: '你已經收集齊九龍沿線回憶。',
      ready: false, collected: true, message: '五個印齊晒！可以繼續自由行車，或者挑戰五站夜更。', count, total: STAMPS.length };

    let stamp = remaining.find(item => checks[item.id].location && checks[item.id].view) ||
      remaining.find(item => checks[item.id].location);
    if (!stamp) stamp = STAMPS.find(item => collected.has(item.id) && checks[item.id].location && checks[item.id].view);
    if (!stamp) {
      const at = positionOnLoop(ride);
      const ahead = item => ((item.at - at) % LENGTH + LENGTH) % LENGTH;
      stamp = remaining.slice().sort((a, b) => ahead(a) - ahead(b))[0];
    }
    const check = checks[stamp.id], already = collected.has(stamp.id);
    const ready = !already && check.location && check.view;
    const message = already ? '「' + stamp.title + '」已經蓋咗，繼續搵其他沿線回憶。' :
      ready ? '就係呢度！按「蓋印」收集「' + stamp.title + '」。' : check.location ? check.look : stamp.hint;
    return { id: stamp.id, title: stamp.title, description: stamp.description,
      ready, collected: already, message, count, total: STAMPS.length };
  }

  function capture(state, ride, camera, traffic = []) {
    const found = opportunity(state, ride, camera, traffic);
    if (!found.ready) return { ok: false, message: found.message };
    state.stamps.push(found.id);
    return { ok: true, id: found.id,
      message: '收集到「' + found.title + '」！ ' + state.stamps.length + ' / ' + STAMPS.length,
      complete: state.stamps.length === STAMPS.length };
  }

  const api = { LEGS, MAX_SCORE, STAMPS, create, start, update, cancel, scoreLeg, opportunity, capture, serialize };
  if (node) module.exports = api;
  else Nightline.journey = api;
})();

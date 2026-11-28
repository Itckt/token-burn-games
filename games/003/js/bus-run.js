(function (root, factory) {
  const common = typeof module === 'object' && module.exports;
  const api = factory(common ? require('./place') : root.Rift.place, common ? require('./math') : root.Rift.math,
    common ? require('./route') : root.Rift.route);
  if (common) module.exports = api;
  else root.Rift.busRun = api;
})(globalThis, function (Place, M, Route) {
  'use strict';

  // A continuous one-way section of Broadcast Drive, in traffic order.
  const ways = [34360972, 832492633, 34360971].map(id => Place.ROADS.find(way => way.source.id === id));
  const path = Route.measure(ways.map(way => way.direction === -1 ? [...way.points].reverse() : way.points));
  const stops = Place.STOPS.filter(stop => stop.network === 'KMB' && stop.routes.includes('208') &&
    [1705682827, 2414714376, 7821587814].includes(stop.source.id))
    .map(stop => ({...stop, meters:Route.nearestMeters(path, stop)})).sort((a, b) => a.meters - b.meters);
  if (stops.length !== 3) throw new Error('Missing route 208 platform');
  const finishMeters = stops.at(-1).meters;
  const centerAt = distance => Route.at(path, distance);
  function poseAt(meters) {
    const p = centerAt(meters), a = centerAt(meters - 2), b = centerAt(meters + 2);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    // Offset 1.6 m into the left-hand lane; the stop posts retain their own mapped coordinates.
    return {x:p.x + Math.cos(yaw) * 1.6 / Place.METERS_PER_UNIT,
      z:p.z - Math.sin(yaw) * 1.6 / Place.METERS_PER_UNIT, yaw};
  }
  const course = [...path.filter(p => p.meters < finishMeters), centerAt(finishMeters), ...stops];
  const xs = course.map(p => p.x), zs = course.map(p => p.z);
  const bounds = {minX:Math.min(...xs), maxX:Math.max(...xs), minZ:Math.min(...zs), maxZ:Math.max(...zs)};

  const DUTIES = Object.freeze({
    practice:Object.freeze({label:'練習 · Practice', tolerance:8, limit:null}),
    timetable:Object.freeze({label:'限時 · Timed', tolerance:4, limit:60})
  });
  // Game physics in metres and seconds. The duty clock is a fictional challenge.
  const ACCEL = 2.2, BRAKE = 3.5, MAX_SPEED = 11, BOARD_TIME = 1, RETRY_COST = 3;
  const stoppingDistance = speed => speed * speed / (2 * BRAKE);
  function create(duty = 'practice') {
    return {duty:typeof duty === 'string' && Object.hasOwn(DUTIES, duty) ? duty : 'practice', phase:'ready', meters:0, prevMeters:0,
      speed:0, braking:true, elapsed:0, dwell:0, served:[], misses:0};
  }
  function pause(run) {
    if (run.phase === 'running') { run.phase = 'paused'; run.prevMeters = run.meters; }
  }
  function command(run) {
    if (run.phase === 'paused') { run.phase = 'running'; return; }
    if (run.phase === 'missed') {
      const limit = DUTIES[run.duty].limit;
      run.elapsed += RETRY_COST;
      if (limit && run.elapsed >= limit) { run.elapsed = limit; run.phase = 'late'; return; }
      run.meters = run.prevMeters = Math.max(0, stops[run.served.length].meters - 40);
      run.speed = run.dwell = 0;
    } else if (run.phase === 'running') {
      run.braking = !run.braking;
      if (!run.braking) run.dwell = 0;
      return;
    } else if (run.phase !== 'ready') return;
    run.braking = false;
    run.phase = 'running';
  }
  function step(run, dt) {
    if (run.phase !== 'running' || !Number.isFinite(dt) || dt <= 0) return;
    const {limit, tolerance} = DUTIES[run.duty], target = stops[run.served.length];
    if (limit) dt = Math.min(dt, limit - run.elapsed);
    run.elapsed += dt;
    run.prevMeters = run.meters;
    const accel = run.braking ? -BRAKE : ACCEL, start = run.speed;
    run.speed = M.clamp(start + accel * dt, 0, MAX_SPEED);
    const changing = (run.speed - start) / accel;
    run.meters += (start + run.speed) * .5 * changing + run.speed * (dt - changing);
    const error = run.meters - target.meters;
    if (error > tolerance + 1e-8) {
      run.misses++;
      run.phase = 'missed';
      run.speed = 0;
      run.braking = true;
    } else if (run.braking && run.speed === 0 && error >= -tolerance - 1e-8) {
      run.dwell += dt - changing;
      if (run.dwell >= BOARD_TIME - 1e-8) {
        run.served.push({error, elapsed:run.elapsed});
        run.dwell = 0;
        if (run.served.length === stops.length) run.phase = 'complete';
      }
    } else run.dwell = 0;
    if (limit && run.elapsed >= limit - 1e-8 && run.phase !== 'complete') {
      run.elapsed = limit;
      run.phase = 'late';
      run.speed = 0;
      run.braking = true;
    }
  }
  return {path, stops, finishMeters, bounds, centerAt, poseAt, DUTIES, BOARD_TIME, RETRY_COST,
    stoppingDistance, create, command, step, pause};
});

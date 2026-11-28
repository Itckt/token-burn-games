/* Five independent last-block deliveries on the bundled Lands Department centrelines. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./hk-geography.js'), require('./hk-weather.js'));
  else root.LastOrders = factory(root.CupGeography, root.CupWeather);
})(globalThis, function (geo, weather) {
  'use strict';

  // Negative feature IDs mean traverse the source line in reverse. A loading
  // bay is a game location on the approach to the landmark's road anchor.
  const stops = [
    {site:2, roads:[7739, 7810, 18969], approach:52, bayOffset:0, speed:7.5, brake:3.2, halfBay:5, minutes:1058,
      customer:'The herbalist', note:'Lui Seng Chun · This four-storey tong lau was completed in 1931.'},
    {site:1, roads:[3807, 13089], approach:61, bayOffset:-13, speed:8.5, brake:3.1, halfBay:4.3, minutes:1066,
      customer:'The florist', note:'Flower Market Road · The shops here sell cut flowers and potted plants.'},
    {site:0, roads:[-9174, -9172, -9171, -9170, 9169], approach:65, bayOffset:-31, speed:9.5, brake:3.4, halfBay:3.8, minutes:1074,
      customer:'The night student', note:'Kowloon Tong · Junction Road meets Waterloo Road near HKBU’s Ho Sin Hang Campus.'},
    {site:3, roads:[22233, -15998], approach:71, bayOffset:18, speed:10, brake:3.0, halfBay:3.2, minutes:1085,
      customer:'The hostel cook', note:'Mei Ho House · Built in 1954, its six storeys follow an H-shaped plan.'},
    {site:4, roads:[7099, 16011, 19468], approach:76, bayOffset:0, speed:11, brake:2.9, halfBay:2.8, minutes:1101,
      customer:'The museum keeper', note:'Sam Tung Uk · Founded in 1786, the village has three halls along its central axis.'}
  ];
  const laneM = 2.55, spares = 2;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const roadsById = new Map(geo.roads.map(road => [road.id, road]));

  function nearest(point, start, end) {
    const x = end[0]-start[0], y = end[1]-start[1];
    const length = Math.hypot(x, y);
    const along = length ? clamp(((point[0]-start[0])*x + (point[1]-start[1])*y)/length, 0, length) : 0;
    const t = length ? along/length : 0;
    return {along, distance:Math.hypot(start[0]+x*t-point[0], start[1]+y*t-point[1])};
  }
  function sample(points, cumulative, metres) {
    const distance = clamp(metres, 0, cumulative[cumulative.length-1]);
    let i = 1;
    while (i < points.length-1 && cumulative[i] < distance) i++;
    const a = points[i-1], b = points[i], length = cumulative[i]-cumulative[i-1];
    const dx = (b[0]-a[0])/length, dz = (b[1]-a[1])/length;
    return {x:a[0]+dx*(distance-cumulative[i-1]), z:a[1]+dz*(distance-cumulative[i-1]), dx, dz};
  }
  function makeCourse(spec) {
    const district = geo.stops[spec.site];
    const site = geo.landmarks.find(l => l.id === district.landmarkIds[0]);
    const line = [];
    for (const id of spec.roads) {
      const road = roadsById.get(Math.abs(id)), points = [...road.points];
      if (id < 0) points.reverse();
      if (line.length) {
        if (geo.distance(line[line.length-1], points[0]) > 0.1) throw new Error('Disconnected road at '+id);
        points.shift();
      }
      line.push(...points);
    }
    const metreLine = line.map(geo.project), anchor = geo.project(site.roadAnchor);
    const cumulative = geo.pathMetrics(line).cumulativeM;
    let closest = Infinity, anchorM = 0;
    for (let i = 1; i < line.length; i++) {
      const p = nearest(anchor, metreLine[i-1], metreLine[i]);
      if (p.distance < closest) { closest = p.distance; anchorM = cumulative[i-1]+p.along; }
    }
    const bayM = anchorM+spec.bayOffset, startM = bayM-spec.approach;
    const origin = sample(metreLine, cumulative, bayM), start = sample(metreLine, cumulative, startM);
    const length = Math.hypot(origin.x-start.x, origin.z-start.z);
    const east = (origin.x-start.x)/length, north = (origin.z-start.z)/length;
    // Positive x is along the approach and positive z is to its right.
    function local(lonLat) {
      const [e,n] = geo.project(lonLat), x = e-origin.x, y = n-origin.z;
      return [x*east+y*north, x*north-y*east];
    }
    const points = line.map(local);
    function pose(distance, lane = -laneM) {
      const m = clamp(startM+distance, 0, cumulative[cumulative.length-1]);
      const p = sample(points, cumulative, m);
      // Look along a van-length chord so the left-hand lane and wheels turn
      // continuously at survey vertices. The centre still follows the polyline.
      const a = sample(points, cumulative, m-2.5), b = sample(points, cumulative, m+2.5);
      const chord = Math.hypot(b.x-a.x,b.z-a.z);
      const dx = (b.x-a.x)/chord, dz = (b.z-a.z)/chord;
      return {x:p.x-dz*lane, z:p.z+dx*lane, dx, dz, yaw:-Math.atan2(dz,dx)};
    }
    const street = roadsById.get(Math.abs(spec.roads[0]));
    const lighting = weather.state('autumn',spec.minutes), northAxis = [north,-east];
    return {...spec, district, landmark:site, street, local, line, points, pose,
      startM, bayM, approach:bayM-startM, lengthM:cumulative[cumulative.length-1], lighting, north:northAxis,
      sun:weather.streetSun(lighting,northAxis)};
  }
  const courses = stops.map(makeCourse);

  function settings(index, pace) {
    const c = courses[index];
    return {speed:c.speed*(pace === 'easy' ? 0.78 : 1), brake:c.brake,
      halfBay:c.halfBay*(pace === 'easy' ? 1.35 : 1), target:c.approach};
  }
  const stoppingDistance = (speed, deceleration) => speed*speed/(2*deceleration);
  function newShift(pace = 'regular') {
    return {pace:pace === 'easy' ? 'easy' : 'regular', index:0, phase:'ready', distance:0, speed:0,
      elapsed:0, previousStop:null, combo:0, spares, delivered:0, score:0, result:null, tickets:[]};
  }
  function depart(run) {
    if (run.phase !== 'ready' && run.phase !== 'receipt') return run;
    const index = run.delivered;
    const previousStop = run.result?.grade==='miss' && !run.result.passed ? run.distance : null;
    return {...run, index, phase:'driving', distance:0, speed:settings(index,run.pace).speed,
      elapsed:0, previousStop, result:null};
  }
  function brake(run) {
    return run.phase === 'driving' ? {...run, phase:'braking'} : run;
  }
  function settle(run, distance, passed) {
    const {target, halfBay} = settings(run.index,run.pace);
    const error = distance-target, offset = Math.abs(error);
    const success = !passed && offset <= halfBay+1e-8;
    const perfect = success && offset <= 1+1e-8;
    const grade = perfect ? 'perfect' : success ? 'delivered' : 'miss';
    const bonus = success ? 10*run.combo : 0;
    const points = success ? (perfect ? 100 : 70)+bonus : 0;
    const delivered = run.delivered+Number(success);
    const failed = !success && run.spares === 0;
    const result = {index:run.index, error, grade, points, bonus, passed};
    return {...run, distance, speed:0, result, delivered, score:run.score+points,
      spares:success ? run.spares : Math.max(0,run.spares-1), combo:success ? run.combo+1 : 0,
      tickets:success ? [...run.tickets, result] : run.tickets,
      phase:failed ? 'failed' : delivered === courses.length ? 'complete' : 'receipt'};
  }
  // Integrate only up to the instant of rest. A long frame cannot reverse
  // the van or resolve a second ticket while the player reads the first.
  function advance(run, seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return run;
    const s = settings(run.index,run.pace);
    if (run.phase === 'driving') {
      const distance = run.distance+run.speed*seconds, limit = s.target+s.halfBay+1;
      const end = Math.min(distance,limit);
      const next = {...run,distance:end,elapsed:run.elapsed+(end-run.distance)/run.speed};
      return distance >= limit ? settle(next,limit,true) : next;
    }
    if (run.phase !== 'braking') return run;
    const t = Math.min(seconds, run.speed/s.brake);
    const distance = run.distance+t*(run.speed-0.5*s.brake*t), speed = Math.max(0,run.speed-s.brake*t);
    const next={...run,distance,speed,elapsed:run.elapsed+t};
    return speed < 1e-8 ? settle(next,distance,false) : next;
  }
  return {courses, settings, nearest, stoppingDistance, newShift, depart, brake, advance, spares, laneM};
});

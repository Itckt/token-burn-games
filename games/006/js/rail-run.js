(function () {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const G = node ? require('./hk-geography.js') : Nightline.geography;
  const E = node ? require('./hk-environment.js') : Nightline.hkEnvironment;
  const { clamp } = node ? require('./math.js') : Nightline.math;

  // The part of east-going 港鐵觀塘綫 way 623 (array index) that brackets
  // both stations in data/osm-mtr.js. Keep the neighbouring vertices so the
  // two stop marks can be projected onto the original segments.
  const extract = {
    origin: { lat: 22.465807, lon: 114.053771 },
    track: [[12214,14343.3],[12624.4,14348.9],[13141.9,14362.2],[13219.9,14357.7],
      [13345.4,14336.6],[13485.4,14300.7],[13845.2,14177.3]],
    stations: [[12559.3,14338.6], [13729.4,14225]],
    // Westbound way 554, consecutive vertices 22 through 27, in travel order.
    westTrack: [[13812.1,14208],[13490.8,14317.5],[13318,14360],[13227,14373.3],
      [13141.9,14375.7],[12214.9,14357.6]]
  };
  function local(lonLat) {
    const [east, north] = G.project(lonLat);
    return [east, -north];
  }
  function railLocal([x, z]) {
    const { lon, lat } = extract.origin;
    return local([lon + x / (111320 * Math.cos(lat * Math.PI / 180)), lat - z / 111320]);
  }
  function nearest(points, [x, z]) {
    let best = null;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], dx = b[0] - a[0], dz = b[1] - a[1];
      const t = clamp(((x-a[0])*dx + (z-a[1])*dz) / (dx*dx + dz*dz), 0, 1);
      const point = [a[0] + t*dx, a[1] + t*dz], gap = Math.hypot(x-point[0], z-point[1]);
      if (!best || gap < best.gap) best = { index: i, point, gap };
    }
    return best;
  }
  function crossing(points, distances, road) {
    const street = road.points.map(local);
    for (let i = 1; i < points.length; i++) {
      const a = points[i-1], dx = points[i][0]-a[0], dz = points[i][1]-a[1];
      for (let j = 1; j < street.length; j++) {
        const b = street[j-1], u = street[j][0]-b[0], v = street[j][1]-b[1];
        const determinant = dx*v - dz*u;
        if (Math.abs(determinant) < 1e-8) continue;
        const x = b[0]-a[0], z = b[1]-a[1];
        const t = (x*v-z*u)/determinant, s = (x*dz-z*dx)/determinant;
        if (t >= 0 && t <= 1 && s >= 0 && s <= 1) return distances[i-1] + t*Math.hypot(dx,dz);
      }
    }
    throw new Error('Street does not cross the rail trace: ' + road.name);
  }
  function buildCourse(source, westbound) {
    const track = source.map(railLocal);
    const stations = westbound ? extract.stations.slice().reverse() : extract.stations;
    const [start, end] = stations.map(p => nearest(track, railLocal(p)));
    const points = [start.point, ...track.slice(start.index, end.index), end.point];
    const distances = [0];
    for (let i = 1; i < points.length; i++) {
      distances.push(distances[i-1] + Math.hypot(points[i][0]-points[i-1][0], points[i][1]-points[i-1][1]));
    }
    const length = distances.at(-1);
    // Negative chainage is useful for the trailing car at departure. Beyond
    // either station the model continues along the last known tangent.
    function at(metres) {
      let i = 1;
      while (i < points.length-1 && distances[i] < metres) i++;
      const a = points[i-1], b = points[i], span = distances[i]-distances[i-1];
      const dx = (b[0]-a[0])/span, dz = (b[1]-a[1])/span, s = metres-distances[i-1];
      return { x: a[0]+s*dx, z: a[1]+s*dz, dx, dz };
    }
    const gates = ['osm-way-98687207','osm-way-249552414'].map(id => {
      const road = G.data.roads.find(r => r.id === id);
      return { id, name: road.name, chinese: road.chinese, metres: crossing(points, distances, road) };
    }).sort((a,b) => a.metres-b.metres);
    const [from,to] = (westbound ? ['lok-fu','kowloon-tong'] : ['kowloon-tong','lok-fu']).map(G.getPOI);
    return { points, distances, length, gates, at, westbound, from, to };
  }
  const course = buildCourse(extract.track, false), west = buildCourse(extract.westTrack, true);
  const sunrise = E.solarEvents(E.getPreset('january').date).sunriseMinute;
  const shifts = {
    dusk: { title: '黃昏練習', english: 'Dusk', preset: 'november', minute: 17*60+28,
      course, bands: [[46,58],[25,37]], brake: 1.36, tolerance: 8 },
    rain: { title: '雨夜當值', english: 'Rain', preset: 'june', minute: 19*60+33,
      course, bands: [[49,55],[28,34]], brake: 1.02, tolerance: 3 },
    dawn: { title: '晨光接駁', english: 'First Light', preset: 'january', minute: sunrise-1.5,
      course: west, bands: [[34,42],[43,51]], brake: 1.24, tolerance: 5, dueMinute: sunrise, gateSeconds:[14,58] }
  };
  const STEP = 1/60, TOP_SPEED = 72/3.6;
  function create(shift = 'dusk') {
    if (!Object.hasOwn(shifts, shift)) throw new RangeError('Unknown service');
    return { shift, phase: 'ready', handle: 'coast', metres: 0, speed: 0, elapsed: 0,
      remainder: 0, checks: [], stop: null };
  }
  function approach(shift) {
    const run = create(shift);
    run.practice = true;
    run.metres = shifts[shift].course.length - 70;
    run.speed = 36/3.6;
    return run;
  }
  function drive(run, handle) {
    if (!['power','coast','brake'].includes(handle)) return;
    if (run.phase === 'ready' && (handle === 'power' || run.practice)) run.phase = 'running';
    if (run.phase === 'running') run.handle = handle;
  }
  function pause(run) {
    if (run.phase === 'running') run.phase = 'paused';
    else if (run.phase === 'paused') run.phase = 'running';
    run.remainder = 0;
  }
  function tick(run) {
    const shift = shifts[run.shift], old = run.speed;
    const acceleration = run.handle === 'power' ? 1.06 : run.handle === 'brake' ? -shift.brake : -0.047;
    const speed = clamp(old + acceleration*STEP, 0, TOP_SPEED);
    const movingTime = (speed-old)/acceleration;
    const next = run.metres + (old+speed)*0.5*movingTime + speed*(STEP-movingTime);
    const index = run.checks.length, gate = !run.practice && shift.course.gates[index];
    if (gate && next >= gate.metres) {
      const kmh = Math.min(TOP_SPEED, Math.sqrt(Math.max(0, old*old + 2*acceleration*(gate.metres-run.metres)))) * 3.6;
      // Score against the same tenth of a km/h printed on the ticket.
      const reading = Math.round(kmh*10)/10, [low,high] = shift.bands[index];
      const check={ kmh: reading, passed: reading >= low && reading <= high };
      if (shift.gateSeconds) {
        // Interpolate the crossing time using distance and the two end speeds.
        // Split accuracy is a tenth of a second on the player's ticket.
        const dt=2*(gate.metres-run.metres)/(old+kmh/3.6);
        check.seconds=Math.round((run.elapsed+Math.min(STEP,dt))*10)/10;
      }
      run.checks.push(check);
    }
    run.elapsed += STEP; run.metres = next; run.speed = speed;
    const error = next-shift.course.length;
    if (error > shift.tolerance || (!speed && Math.abs(error) <= shift.tolerance)) {
      run.stop = { error, passed: !speed && Math.abs(error) <= shift.tolerance, kmh: speed*3.6 };
      run.phase = 'finished'; run.remainder = 0;
    }
  }
  function advance(run, seconds) {
    if (run.phase !== 'running' || !Number.isFinite(seconds) || seconds <= 0) return;
    run.remainder += Math.min(seconds, 0.1);
    while (run.phase === 'running' && run.remainder + 1e-10 >= STEP) {
      run.remainder = Math.max(0, run.remainder - STEP);
      tick(run);
    }
  }
  function target(run) {
    const shift = shifts[run.shift], index = run.checks.length;
    const gate = !run.practice && shift.course.gates[index], band = gate ? shift.bands[index] : [0,0];
    const left = (gate ? gate.metres : shift.course.length) - run.metres;
    const wanted = (band[0]+band[1])/7.2;
    const braking = Math.max(0, (run.speed*run.speed - wanted*wanted)/(2*shift.brake));
    return { gate, band, left, brakeIn: left-braking };
  }
  function marks(run) {
    return run.checks.filter(check => check.passed).length + Number(Boolean(run.stop?.passed));
  }
  function landing(run) {
    const shift = shifts[run.shift];
    const metres = run.metres + run.speed*run.speed/(2*shift.brake);
    const error = metres - shift.course.length;
    return { metres, error, within: Math.abs(error) <= shift.tolerance };
  }
  // Each car's nose stays on the source line. The chord to its rear lets the
  // body turn progressively as its two ends traverse a mapped bend.
  function carPose(route, metres) {
    const head=route.at(metres), tail=route.at(metres-17.8);
    const dx=head.x-tail.x, dz=head.z-tail.z, span=Math.hypot(dx,dz);
    return [head.x,head.z,dx/span,dz/span];
  }
  function opposingTrain(run) {
    if (run.practice) return null;
    const route=shifts[run.shift].course.westbound ? course : west;
    const cruise=14.5, acceleration=0.95, brake=1.1;
    const up=cruise/acceleration, down=cruise/brake;
    const level=route.length/cruise-(up+down)/2;
    const t=clamp(run.elapsed-7,0,up+level+down);
    let metres;
    if (t<up) metres=acceleration*t*t/2;
    else if (t<up+level) metres=cruise*(t-up/2);
    else metres=route.length-brake*(up+level+down-t)**2/2;
    return { head:carPose(route,metres), rear:carPose(route,metres-19) };
  }
  function connection(run) {
    const shift = shifts[run.shift];
    if (run.practice || shift.dueMinute === undefined) return null;
    // Compare integer simulation ticks, including a standstill on the deadline.
    const duration=(shift.dueMinute-shift.minute)*60;
    const remaining = duration - Math.round(run.elapsed*60)/60;
    const status = run.stop ? (run.stop.passed && remaining >= 0 ? 'made' : 'missed') :
      remaining < 0 ? 'late' : 'open';
    // The timetable diamond interpolates booked crossing times by chainage.
    const times=[0,...shift.gateSeconds,duration], distances=[0,...shift.course.gates.map(g=>g.metres),shift.course.length];
    let i=1;
    while (i<times.length-1 && run.elapsed>times[i]) i++;
    const fraction=clamp((run.elapsed-times[i-1])/(times[i]-times[i-1]),0,1);
    const paceMetres=distances[i-1]+fraction*(distances[i]-distances[i-1]);
    return { remaining, status, paceMetres };
  }
  const api = { extract, local, railLocal, course, west, shifts, create, approach, drive, pause, advance, target, marks,
    landing, carPose, opposingTrain, connection };
  if (node) module.exports = api;
  else Nightline.railRun = api;
})();

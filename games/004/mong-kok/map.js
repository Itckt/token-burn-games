(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MongKokMap = factory();
})(globalThis, function () {
  'use strict';

  // The bundled extract is already projected. All geometry, speeds and stopping
  // distances in this chapter use metres, with east along +X and south along +Z.
  const walking = new Set(['footway', 'pedestrian', 'path', 'steps', 'junction']);
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  function fraction(p, a, b) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    return clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  }
  function lineDistance(p, a, b) {
    const t = fraction(p, a, b);
    return Math.hypot(p[0] - a[0] - (b[0] - a[0]) * t, p[1] - a[1] - (b[1] - a[1]) * t);
  }
  function simplify(points, tolerance) {
    if (points.length < 3) return points;
    let split = 0, error = tolerance;
    for (let i = 1; i < points.length - 1; i++) {
      const d = lineDistance(points[i], points[0], points[points.length - 1]);
      if (d > error) { split = i; error = d; }
    }
    if (!split) return [points[0], points[points.length - 1]];
    return simplify(points.slice(0, split + 1), tolerance).slice(0, -1).concat(simplify(points.slice(split), tolerance));
  }
  function roadWidth(road) {
    if (walking.has(road.kind)) return road.kind === 'pedestrian' ? 4 : 1.7;
    const lanes = Number.parseInt(road.lanes, 10);
    if (lanes > 0) return clamp(lanes, 1, 6) * 3.1 + 0.8;
    return ({primary: 10.2, secondary: 8, trunk: 11, service: 3.6})[road.kind] || 5.8;
  }

  // Each pair identifies actual junctions in one named street. Stitch the
  // source vertices between them, including the short crossing of Argyle Street.
  const legs = [
    ['Luen Wan Street', [160.5,-439.6], [226.5,-201.5]],
    ['Yim Po Fong Street', [226.5,-201.5], [229.1,-189.7]],
    ['Argyle Street', [229.1,-189.7], [-233.4,-105]],
    ['Shanghai Street', [-233.4,-105], [-208.2,30.5]]
  ];
  function streetPath(roads, name, start, end) {
    const graph = new Map();
    for (const road of roads) {
      if (road.name_en !== name || road.walk) continue;
      for (let i = 1; i < road.pts.length; i++) {
        const a = road.pts[i - 1], b = road.pts[i];
        for (const [from, to] of [[a, b], [b, a]]) {
          const key = from.join(',');
          if (!graph.has(key)) graph.set(key, []);
          graph.get(key).push({a: from, b: to, road});
        }
      }
    }
    const first = start.join(','), last = end.join(',');
    const seen = new Map([[first, null]]), queue = [first];
    for (let i = 0; i < queue.length && !seen.has(last); i++) {
      for (const edge of graph.get(queue[i]) || []) {
        const next = edge.b.join(',');
        if (!seen.has(next)) { seen.set(next, edge); queue.push(next); }
      }
    }
    if (!seen.has(last)) throw new Error('Missing street connection on ' + name);
    const path = [];
    for (let key = last; key !== first;) {
      const edge = seen.get(key);
      path.push(edge); key = edge.a.join(',');
    }
    return path.reverse();
  }
  function buildRoute(roads) {
    const segments = legs.flatMap(([name, a, b]) => streetPath(roads, name, a, b));
    for (const seg of segments) {
      seg.length = distance(seg.a, seg.b);
      seg.dx = (seg.b[0] - seg.a[0]) / seg.length; seg.dz = (seg.b[1] - seg.a[1]) / seg.length;
      seg.offset = Math.max(0, seg.road.width / 2 - 1.8);
    }
    const shift = (p,s) => [p[0] + s.dz*s.offset, p[1] - s.dx*s.offset];
    const lerp = (p,q,t) => [p[0]+(q[0]-p[0])*t, p[1]+(q[1]-p[1])*t];
    const last = segments[segments.length-1], corners = [shift(segments[0].a,segments[0])];
    for (let i=1;i<segments.length;i++) {
      const a=segments[i-1], b=segments[i], p=shift(b.a,a), q=shift(b.a,b);
      const cross=a.dx*b.dz-a.dz*b.dx;
      const along=Math.abs(cross)>.05 ? ((q[0]-p[0])*b.dz-(q[1]-p[1])*b.dx)/cross : Infinity;
      corners.push(Math.abs(along)<9 ? [p[0]+along*a.dx,p[1]+along*a.dz] : lerp(p,q,.5));
    }
    corners.push(shift(last.b,last));
    // Round the kerbside lane at each junction, then measure that travelled
    // line. Changing carriageway width cannot jump the bus or its chase camera.
    const lane=[]; let length=0, previous=corners[0];
    function add(point, road) {
      const span=distance(previous,point);
      if(span>.001) {
        lane.push({a:previous,b:point,start:length,length:span,road});
        length+=span; previous=point;
      }
    }
    for (let i=1;i<corners.length-1;i++) {
      const p=corners[i], back=distance(p,corners[i-1]), front=distance(p,corners[i+1]);
      const cut=Math.min(7,back*.32,front*.32);
      const entry=lerp(p,corners[i-1],cut/back), exit=lerp(p,corners[i+1],cut/front);
      add(entry,segments[i-1].road);
      for (let j=1;j<=4;j++) {
        const t=j/4;
        add(lerp(lerp(entry,p,t),lerp(p,exit,t),t),segments[j<=2?i-1:i].road);
      }
    }
    add(corners[corners.length-1],last.road);
    return {segments, lane, length};
  }
  function laneAt(route, metres) {
    const seg = route.lane.find(s => metres < s.start + s.length) || route.lane[route.lane.length - 1];
    const t = (metres - seg.start) / seg.length;
    return {x: seg.a[0] + (seg.b[0] - seg.a[0]) * t, z: seg.a[1] + (seg.b[1] - seg.a[1]) * t, seg};
  }
  function poseAt(route, metres) {
    const p = laneAt(route, metres), back = laneAt(route, metres - 1.5), front = laneAt(route, metres + 1.5);
    const angle = Math.atan2(front.x - back.x, front.z - back.z);
    return {x: p.x, z: p.z, angle, width: p.seg.road.width, street: p.seg.road.name, english: p.seg.road.name_en};
  }
  function nearestOnRoute(route, point, street) {
    let best = Infinity, metres = 0;
    for (const seg of route.lane) {
      if (street && seg.road.name_en !== street) continue;
      const d = lineDistance(point, seg.a, seg.b);
      if (d < best) { best = d; metres = seg.start + fraction(point, seg.a, seg.b) * seg.length; }
    }
    return {distance: best, metres};
  }
  // Clip a convex plan in anchor-relative metres to nx*x + nz*z <= limit.
  function clip(plan, nx, nz, limit) {
    const out = [];
    for (let i = 0; i < plan.length; i++) {
      const a = plan[i], b = plan[(i + 1) % plan.length];
      const da = nx * a[0] + nz * a[1] - limit, db = nx * b[0] + nz * b[1] - limit;
      if (da <= 0) out.push(a);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
        const t = da / (da - db);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    return out;
  }
  function estimatePlan(p, across, along, streets, neighbours) {
    const reach = Math.hypot(across, along), nearby = [];
    let clearance = Infinity, angle = 0;
    for (const s of streets) {
      const t = fraction(p, s.a, s.b);
      const dx = s.a[0] + (s.b[0] - s.a[0]) * t - p[0], dz = s.a[1] + (s.b[1] - s.a[1]) * t - p[1];
      const d = Math.hypot(dx, dz), edge = d - s.width / 2 - .65;
      if (edge < clearance) { clearance = edge; angle = s.angle; }
      if (edge < reach && d > .001) nearby.push([dx / d, dz / d, edge]);
      if (d <= .001) return [];
    }
    const c = Math.cos(angle), s = Math.sin(angle);
    let plan = [[-across,along],[across,along],[across,-along],[-across,-along]]
      .map(([x,z]) => [x*c + z*s, z*c - x*s]);
    for (const plane of nearby) plan = clip(plan, ...plane);
    for (const other of neighbours) {
      const dx = other.pts[0][0] - p[0], dz = other.pts[0][1] - p[1], d2 = dx*dx + dz*dz;
      if (d2 > 0 && d2 < 4.5*reach*reach) plan = clip(plan, dx, dz, d2 * .48);
    }
    plan = plan.filter((pt, i) => distance(pt, plan[(i + 1) % plan.length]) > .15);
    return plan.filter((pt, i) => lineDistance(pt, plan[(i + plan.length - 1) % plan.length],
      plan[(i + 1) % plan.length]) > .035).map(([x,z]) => [p[0] + x, p[1] + z]);
  }
  function create(raw) {
    const roads = raw.roads.map(r => ({...r, width: roadWidth(r), walk: walking.has(r.kind),
      points: simplify(r.pts.filter((p, i, a) => !i || distance(p, a[i - 1]) > 0.05), 0.75)}));
    const route = buildRoute(roads), streets = [];
    for (const road of roads.filter(r => !r.walk)) {
      for (let i = 1; i < road.points.length; i++) {
        const a = road.points[i - 1], b = road.points[i];
        streets.push({a, b, width: road.width, angle: Math.atan2(b[0] - a[0], b[1] - a[1])});
      }
    }
    // Every building in this extract has two identical points. Fit modest
    // envelopes at the actual anchors, respecting carriageways and neighbours.
    const representatives = new Map();
    for (const source of raw.buildings) {
      const key = source.pts[0].join(','), other = representatives.get(key);
      if (!other || (source.h || 0) > (other.h || 0)) representatives.set(key, source);
    }
    const buildings = raw.buildings.map((source, i) => {
      const p = source.pts[0], name = source.name_en;
      const station = source.kind === 'train_station', tower = name === 'Langham Place Office Tower';
      const across = station || tower ? 23 : 8 + i % 6, along = station ? 49 : tower ? 25 : 7 + i % 9;
      const plan = representatives.get(p.join(',')) === source ? estimatePlan(p, across, along, streets, raw.buildings) : [];
      const estimated = station ? 13 : name === 'Tung Wah Museum' ? 9 : source.kind === 'school' ? 16 : 20 + (i * 17 % 24);
      return {x: p[0], z: p[1], plan, height: source.h > 0 ? source.h : estimated,
        taggedHeight: source.h > 0, name, han: source.name, station, tower, index: i};
    });
    const station = buildings.find(b => b.station), tower = buildings.find(b => b.tower);
    const argyle = new Set(route.segments.filter(s => s.road.name_en === 'Argyle Street')
      .flatMap(s => [s.a.join(','), s.b.join(',')]));
    const marketStreet = roads.find(r => r.name_en === 'Tung Choi Street' && r.pts.some(p => argyle.has(p.join(','))));
    const junction = marketStreet.pts.find(p => argyle.has(p.join(',')));
    const stops = [
      {name: station.han + '站', english: station.name, anchor: [station.x,station.z], street: 'Luen Wan Street', lead: 0},
      {name: marketStreet.name, english: marketStreet.name_en, anchor: junction, street: 'Argyle Street', lead: 16},
      {name: '朗豪坊', english: 'Langham Place', anchor: [tower.x,tower.z], street: 'Shanghai Street', lead: 0}
    ].map(s => {
      const metres = nearestOnRoute(route, s.anchor, s.street).metres - s.lead;
      return {...s, metres, pose: poseAt(route, metres)};
    });
    return {origin: raw.origin, roads, buildings, route, stops};
  }
  return {create, poseAt, nearestOnRoute, simplify, lineDistance};
});

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Atlas.district = factory();
})(globalThis, function () {
  'use strict';

  const widths = {trunk:14, primary:11, secondary:10, tertiary:8, service:4,
    footway:1.8, path:1.3, steps:1.5, pedestrian:3.5};
  const metre = Math.PI / 180 * 6371008.8;
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  function fraction(p, a, b) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    return Math.max(0, Math.min(1, ((p[0]-a[0])*dx + (p[1]-a[1])*dz) / (dx*dx + dz*dz || 1)));
  }
  function simplify(points, tolerance) {
    if (points.length < 3) return points;
    const last = points.length - 1, a = points[0], b = points[last];
    let split = 0, far = tolerance;
    for (let i = 1; i < last; i++) {
      const d = distance(points[i], between(a, b, fraction(points[i], a, b)));
      if (d > far) { split = i; far = d; }
    }
    if (!split) return [a, b];
    return simplify(points.slice(0, split + 1), tolerance).slice(0, -1)
      .concat(simplify(points.slice(split), tolerance));
  }
  // The extract already uses east/south metres. Shift it once, keeping the
  // neighbourhood close to the GPU origin and an inverse for the map readout.
  function frame(origin, offset) {
    const east = metre * Math.cos(origin.lat * Math.PI / 180);
    return {
      local: p => [p[0] - offset[0], p[1] - offset[1]],
      project: (lat, lon) => [(lon-origin.lon)*east-offset[0], (origin.lat-lat)*metre-offset[1]],
      geographic: ([x,z]) => ({lat:origin.lat-(z+offset[1])/metre, lon:origin.lon+(x+offset[0])/east})
    };
  }
  function roadWidth(r) {
    const lanes = Number(r.lanes);
    return lanes > 0 ? Math.max(3.4, Math.min(20, lanes * 3.3)) : widths[r.kind] || 6.8;
  }
  function streetGraph(roads) {
    const nodes = new Map();
    for (const road of roads) {
      if (!road.name_en || !['primary','secondary','tertiary','unclassified','residential','secondary_link'].includes(road.kind)) continue;
      let previous;
      for (const p of road.pts) {
        const key = p.join(',');
        if (!nodes.has(key)) nodes.set(key, {p, streets:new Set(), edges:[]});
        const node = nodes.get(key);
        node.streets.add(road.name_en);
        if (previous && previous !== node) {
          const length = distance(previous.p, p);
          node.edges.push({to:previous, road, length});
          previous.edges.push({to:node, road, length});
        }
        previous = node;
      }
    }
    return [...nodes.values()];
  }
  function shortest(start, end) {
    const cost = new Map([[start, 0]]), parent = new Map(), open = new Set([start]);
    while (open.size) {
      let here;
      for (const n of open) if (!here || cost.get(n) < cost.get(here)) here = n;
      if (here === end) {
        const steps = [];
        while (here !== start) {
          const {from, road} = parent.get(here);
          steps.unshift({p:here.p, road});
          here = from;
        }
        steps.unshift({p:start.p, road:steps[0].road});
        return steps;
      }
      open.delete(here);
      for (const {to, road, length} of here.edges) {
        const next = cost.get(here) + length;
        if (next >= (cost.get(to) ?? Infinity)) continue;
        cost.set(to, next);
        parent.set(to, {from:here, road});
        open.add(to);
      }
    }
    throw Error('The streets in the local extract do not connect the two termini.');
  }
  function leftLane(steps) {
    // Round the centreline inside each corner before offsetting to the left.
    const smooth = [steps[0]];
    for (let i = 1; i < steps.length - 1; i++) {
      const a = steps[i-1].p, b = steps[i].p, c = steps[i+1].p;
      const ab = distance(a,b), bc = distance(b,c), trim = Math.min(8, ab*.32, bc*.32);
      const enter = between(b,a,trim/ab), exit = between(b,c,trim/bc);
      for (let j = 0; j <= 4; j++) {
        const t = j/4;
        smooth.push({p:between(between(enter,b,t), between(b,exit,t), t), road:steps[t < .5 ? i : i+1].road});
      }
    }
    smooth.push(steps.at(-1));
    let length = 0;
    const points = [];
    for (let i = 0; i < smooth.length; i++) {
      const {p,road} = smooth[i], a = smooth[Math.max(0,i-1)].p, b = smooth[Math.min(i+1,smooth.length-1)].p;
      const scale = Math.min(3.0, road.width*.24) / (distance(a,b) || 1);
      const lane = [p[0]+(b[1]-a[1])*scale, p[1]-(b[0]-a[0])*scale];
      if (i) length += distance(lane, points.at(-1).p);
      points.push({p:lane, road, at:length});
    }
    return {points, length};
  }
  function sample(route, metres) {
    const {points, length} = route;
    const s = Math.max(0, Math.min(length, metres));
    let lo = 0, hi = points.length - 1;
    while (hi-lo > 1) {
      const mid = (hi+lo) >> 1;
      if (points[mid].at <= s) lo = mid; else hi = mid;
    }
    const a = points[lo], b = points[hi], span = b.at-a.at;
    const [x,z] = between(a.p,b.p,(s-a.at)/(span || 1));
    return {x,z, yaw:Math.atan2(b.p[0]-a.p[0], a.p[1]-b.p[1]), road:b.road};
  }
  function nearestOnRoute(route, target, street) {
    let at = 0, best = Infinity;
    for (let i = 1; i < route.points.length; i++) {
      const a = route.points[i-1], b = route.points[i];
      if (b.road.name_en !== street) continue;
      const t = fraction(target,a.p,b.p), d = distance(between(a.p,b.p,t),target);
      if (d < best) { best = d; at = a.at+(b.at-a.at)*t; }
    }
    if (!Number.isFinite(best)) throw Error('Route is missing '+street);
    return at;
  }
  function placeStops(route, stops) {
    return stops.map(stop => ({...stop, at:nearestOnRoute(route,stop.anchor,stop.street)-(stop.setback || 0)}));
  }
  function signedBends(route) {
    const bends = [];
    for (let i = 1; i < route.points.length; i++) {
      const {road, at} = route.points[i];
      if (road.name_en === route.points[i-1].road.name_en) continue;
      const enter = at-9, exit = at+9;
      const delta = sample(route,exit).yaw - sample(route,enter).yaw;
      const angle = Math.atan2(Math.sin(delta),Math.cos(delta));
      if (Math.abs(angle) < Math.PI/6) continue;
      // Mean radius over the signed section. The comfort target (2.3 m/s²)
      // and the advisory signs are for this game, not mapped speed limits.
      const radius = (exit-enter)/Math.abs(angle);
      const kmh = Math.round(3.6*Math.sqrt(2.3*radius)/5)*5;
      bends.push({road,at,enter,exit,side:angle>0?'right':'left',limit:Math.max(15,Math.min(35,kmh))});
    }
    return bends;
  }
  function create(data) {
    const station = data.rail.find(r => r.kind === 'station');
    const geo = frame(data.origin, station.pts[0]);
    const convert = f => {
      const pts = f.pts.filter((p,i) => !i || distance(p, f.pts[i-1]) > .02).map(geo.local);
      return {...f, pts};
    };
    const roads = data.roads.map(convert).filter(r => r.pts.length > 1);
    for (const r of roads) r.width = roadWidth(r);
    const nodes = streetGraph(roads);
    const junction = (a,b) => nodes.find(n => n.streets.has(a) && n.streets.has(b));
    const buildings = data.buildings.map(convert), areas = data.areas.map(convert);
    const building = name => buildings.find(b => b.name_en === name);
    const start = junction('Kent Road','Suffolk Road');
    const house = building('Radio Television Hong Kong Broadcasting House');
    const end = nodes.filter(n => n.streets.has('Broadcast Drive')).reduce((a,b) =>
      distance(a.p,house.pts[0]) < distance(b.p,house.pts[0]) ? a : b);
    const somerset = junction('Kent Road','Somerset Road');
    const cornwall = junction('Cornwall Street','Kent Road');
    const steps = shortest(start,somerset).concat(shortest(somerset,cornwall).slice(1), shortest(cornwall,end).slice(1));
    // Leave a run-out beyond the last bay on the same mapped street.
    const onward = end.edges.find(e => e.road.name_en === 'Broadcast Drive' && e.to.p !== steps.at(-2).p);
    if (onward) steps.push({p:onward.to.p, road:onward.road});
    const route = leftLane(steps);
    const garden = areas.find(a => a.name === '歌和老街兒童遊樂場');
    const tower = building('Shaw Tower');
    route.stops = placeStops(route, [
      {name:'森麻實道', en:'Somerset Road', anchor:somerset.p, street:'Kent Road', setback:16},
      {name:garden.name, en:'Cornwall St Playground', anchor:garden.pts[0], street:'Cornwall Street', setback:0},
      {name:tower.name, en:tower.name_en, anchor:tower.pts[0], street:'Junction Road', setback:13},
      {name:'廣播大廈', en:'Broadcasting House', anchor:house.pts[0], street:'Broadcast Drive', setback:0}
    ]);
    const west = junction('Cornwall Street','Tat Chee Avenue');
    const south = junction('Tat Chee Avenue','Parc Oasis Road');
    const nightRoute = leftLane(shortest(end,west).concat(shortest(west,south).slice(1)));
    const academic = building('Lau Ming Wai Academic Building'), mall = building('Festival Walk');
    nightRoute.stops = placeStops(nightRoute, [
      {name:tower.name,en:tower.name_en,anchor:tower.pts[0],street:'Junction Road'},
      {name:garden.name,en:'Cornwall St Playground',anchor:garden.pts[0],street:'Cornwall Street'},
      {name:academic.name,en:academic.name_en,anchor:academic.pts[0],street:'Tat Chee Avenue'},
      {name:mall.name,en:mall.name_en,anchor:mall.pts[0],street:'Tat Chee Avenue'}
    ]);
    // Keep enough lane beyond the doors for an overshoot and chase-camera lookahead.
    const finish = nightRoute.stops.at(-1).at+24, last = sample(nightRoute,finish);
    nightRoute.points = nightRoute.points.filter(p => p.at<finish);
    nightRoute.points.push({at:finish,p:[last.x,last.z],road:last.road});
    nightRoute.length = finish;
    nightRoute.bends = signedBends(nightRoute);
    for (const r of roads) r.pts = simplify(r.pts, r.width < 4 ? 1.2 : .65);
    return {geo, route, nightRoute, roads, buildings, areas, rail:data.rail.map(convert), credit:data.credit};
  }
  return {create, frame, sample, distance, fraction, between, simplify};
});

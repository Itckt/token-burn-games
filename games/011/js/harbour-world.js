(function (root) {
  "use strict";
  const common = typeof module === "object" && module.exports;
  const geo = common ? require("./geography.js") : root.Isobar.geography;
  const place = id => geo.PLACES.find(p => p.id === id);
  const origin = geo.project(place("clock-tower"));
  const district = [-920, -1320, 1390, 420]; // west, north, east, south in local metres
  const waters = [-300, -18, 490, 340];
  const quay = 2.8;
  const ferry = Object.freeze({ x: -129, z: 53, heading: 3.82 });
  // Vertices 6 and 2 bound the straight outer face of the eastern finger
  // in the original LandsD footprint, before display simplification.
  const terminal = geo.BUILDINGS.find(b => b.sourceFeatureId === place("star-ferry").sourceFeatureId);
  const pierFace = [6, 2].map(index => metres(terminal.points[index]));
  let cached;

  function metres(lonLat) {
    const p = geo.project(lonLat);
    return [(p.x - origin.x) * 1000, (p.z - origin.z) * 1000];
  }

  function bounds(points) {
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, z] of points) {
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], z);
      box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], z);
    }
    return box;
  }

  function segmentDistance2(x, z, a, b) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    return (x - a[0] - dx * t) ** 2 + (z - a[1] - dz * t) ** 2;
  }

  // Iterative Douglas–Peucker retains both endpoints (including street junctions).
  // A closed ring's first subdivision splits it at the vertex farthest from its seam.
  function simplify(points, tolerance) {
    if (points.length < 3) return points;
    const keep = new Uint8Array(points.length), work = [[0, points.length - 1]];
    keep[0] = keep[points.length - 1] = 1;
    while (work.length) {
      const [a, b] = work.pop();
      let split = -1, max = tolerance * tolerance;
      for (let i = a + 1; i < b; i++) {
        const d = segmentDistance2(points[i][0], points[i][1], points[a], points[b]);
        if (d > max) { split = i; max = d; }
      }
      if (split >= 0) { keep[split] = 1; work.push([a, split], [split, b]); }
    }
    return points.filter((_, i) => keep[i]);
  }

  function ring(points, tolerance) {
    const simplified = simplify(points, tolerance);
    return (simplified.length >= 4 ? simplified : points).slice(0, -1);
  }

  function clipRing(points, box) {
    let result = points;
    for (const [axis, edge, sign] of [[0, box[0], 1], [1, box[1], 1], [0, box[2], -1], [1, box[3], -1]]) {
      if (!result.length) break;
      const input = result;
      result = [];
      let a = input[input.length - 1];
      for (const b of input) {
        const insideA = (a[axis] - edge) * sign >= 0, insideB = (b[axis] - edge) * sign >= 0;
        if (insideA !== insideB) {
          const t = (edge - a[axis]) / (b[axis] - a[axis]);
          result.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
        if (insideB) result.push(b);
        a = b;
      }
    }
    return result;
  }

  function overlaps(a, b) {
    return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
  }

  // Fill pairs of edge crossings in each horizontal slab. This also handles
  // concave podiums and interior courtyards without a triangle-fan shortcut.
  function tessellate(rings, triangle, extraCuts = []) {
    const edges = [], levels = new Set(extraCuts);
    for (const loop of rings) {
      let a = loop[loop.length - 1];
      for (const b of loop) {
        levels.add(b[1]);
        if (Math.abs(a[1] - b[1]) > 1e-7) {
          const low = a[1] < b[1] ? a : b, high = low === a ? b : a;
          edges.push({ low, high, slope: (high[0] - low[0]) / (high[1] - low[1]) });
        }
        a = b;
      }
    }
    const cuts = Array.from(levels).sort((a, b) => a - b);
    const xAt = (e, z) => e.low[0] + (z - e.low[1]) * e.slope;
    for (let i = 1; i < cuts.length; i++) {
      const z0 = cuts[i - 1], z1 = cuts[i], mid = (z0 + z1) / 2;
      if (z1 - z0 < 1e-7) continue;
      const on = edges.filter(e => e.low[1] <= mid && e.high[1] > mid).sort((a, b) => xAt(a, mid) - xAt(b, mid));
      for (let j = 0; j + 1 < on.length; j += 2) {
        const l = on[j], r = on[j + 1];
        const a = [xAt(l, z0), z0], b = [xAt(r, z0), z0], c = [xAt(r, z1), z1], d = [xAt(l, z1), z1];
        if (b[0] - a[0] > 1e-6) triangle(a, c, b);
        if (c[0] - d[0] > 1e-6) triangle(a, d, c);
      }
    }
  }

  function inside(x, z, points) {
    let yes = false, a = points[points.length - 1];
    for (const b of points) {
      if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) yes = !yes;
      a = b;
    }
    return yes;
  }

  function load() {
    if (cached) return cached;
    const land = [], buildings = [], roads = [], obstructions = [];
    // Clip the large mainland polygon before tessellation, including its outer
    // boundary even when no vertex lies in the viewport.
    for (const area of geo.LAND) {
      if (area.level !== "local") continue;
      const points = clipRing(area.points.map(metres), district);
      if (points.length < 3) continue;
      const loops = [ring([...points, points[0]], 1.2)];
      for (const hole of area.holes || []) {
        const clipped = clipRing(hole.map(metres), district);
        if (clipped.length >= 3) loops.push(ring([...clipped, clipped[0]], 1.2));
      }
      land.push(loops);
      const shore = loops.map(loop => clipRing(loop, waters)).filter(loop => loop.length >= 3);
      if (shore.length) obstructions.push(shore);
    }
    for (const b of geo.BUILDINGS) {
      const points = b.points.map(metres), box = bounds(points);
      if (!overlaps(box, district)) continue;
      const tolerance = box[3] < -430 ? 3.2 : 0.85;
      const loops = [ring(points, tolerance), ...(b.holes || []).map(h => ring(h.map(metres), tolerance))];
      buildings.push({ id: b.sourceFeatureId, name: b.en, rings: loops, box, base: b.baseHeightM, top: b.topHeightM, kind: b.kind });
      if (/pier/i.test(b.en) && overlaps(box, waters)) obstructions.push(loops);
    }
    for (const road of geo.ROADS) {
      if (road.kind === "Tunnel") continue;
      const points = road.points.map(metres);
      if (overlaps(bounds(points), district)) roads.push({ name: road.en, kind: road.kind, points: simplify(points, 1.5) });
    }
    // The moored ferry is an illustrated vessel alongside the surveyed pier.
    const c = Math.cos(ferry.heading), s = Math.sin(ferry.heading);
    obstructions.push([[[-4.3,-13],[0,-18.5],[4.3,-13],[4.3,13],[0,18.5],[-4.3,13]].map(([x,z]) =>
      [ferry.x + x*c - z*s, ferry.z + x*s + z*c])]);
    cached = { land, buildings, roads, obstructions, obstructionBounds: obstructions.map(loops => bounds(loops[0])) };
    return cached;
  }

  // A launch is a disc. Supplying a second endpoint sweeps that disc along
  // the ferry's keel so the bow, stern and broadside all meet the fenders.
  function navigable(world, x, z, clearance = 8, endX = x, endZ = z) {
    const west = Math.min(x,endX) - clearance, east = Math.max(x,endX) + clearance;
    const north = Math.min(z,endZ) - clearance, south = Math.max(z,endZ) + clearance;
    if (west < waters[0] || east > waters[2] || north < waters[1] || south > waters[3]) return false;
    const keel = x !== endX || z !== endZ;
    const start = keel && [x,z], end = keel && [endX,endZ], r2 = clearance * clearance;
    for (const [i, loops] of world.obstructions.entries()) {
      const box = world.obstructionBounds?.[i];
      if (box && (east < box[0] || west > box[2] || south < box[1] || north > box[3])) continue;
      if (inside(x, z, loops[0]) && !loops.slice(1).some(h => inside(x, z, h))) return false;
      for (const points of loops) {
        let a = points[points.length - 1];
        for (const b of points) {
          if (segmentDistance2(x,z,a,b) <= r2) return false;
          if (keel) {
            if (segmentDistance2(endX,endZ,a,b) <= r2 || segmentDistance2(a[0],a[1],start,end) <= r2) return false;
            const dx = b[0]-a[0], dz = b[1]-a[1];
            const sideA = (endX-x)*(a[1]-z) - (endZ-z)*(a[0]-x);
            const sideB = (endX-x)*(b[1]-z) - (endZ-z)*(b[0]-x);
            if (sideA*sideB < 0 && (dx*(z-a[1])-dz*(x-a[0]))*(dx*(endZ-a[1])-dz*(endX-a[0])) < 0) return false;
          }
          a = b;
        }
      }
    }
    return true;
  }

  const api = { place, metres, district, waters, quay, ferry, pierFace, simplify, tessellate, inside, load, navigable };
  if (common) module.exports = api;
  else (root.Isobar ||= {}).harbourWorld = api;
})(globalThis);

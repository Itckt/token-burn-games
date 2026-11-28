(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./math"), require("./noise"), require("./eastdam-data"));
  else root.FieldAtlas.eastdam = factory(root.FieldAtlas.math, root.FieldAtlas.noise, root.FieldAtlas.eastdamData);
})(globalThis, function (M, N, D) {
  "use strict";

  // Horizontal trail coordinates come from the complete AFCD/CSDI LineString.
  // Heights, shore outlines and structures are explicitly authored illustrations.
  // No photograph, map artwork, external model, DEM or runtime service is used.
  const HALF = 264, RESERVOIR = 60.96, SEA = 0;
  const GEOGRAPHY = N.seedNumber("High Island East Dam / AFCD 2026-11-26 / 1:1");
  const STYLE = {
    name: "萬宜水庫東壩", region: "香港西貢 · 真實路線", type: "萬宜地質步道", seedPrefix: "ED",
    lake: 1, relief: 1, snow: 1000, trees: 0.15, canopy: "broadleaf", mapTint: "#405b50",
    grass: [0.44, 0.52, 0.29], meadow: [0.65, 0.63, 0.37], bank: [0.73, 0.67, 0.51],
    rock: [0.58, 0.49, 0.37], stone: [0.78, 0.69, 0.53], snowColor: [0.90, 0.88, 0.77],
    pine: [0.24, 0.34, 0.20], needles: [0.42, 0.51, 0.27],
    deep: [0.08, 0.40, 0.42], shallow: [0.34, 0.67, 0.57],
    start: [235, 235, 261], focus: [25, 35, 35]
  };
  const clamp = M.clamp;
  const inBounds = (x, z) => Math.abs(x) <= HALF && Math.abs(z) <= HALF;
  const xz = p => [p[0], p[2]];

  function inside(polygon, x, z) {
    let result = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const a = polygon[j], b = polygon[i];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const cross = (x - a[0]) * dz - (z - a[1]) * dx;
      if (Math.abs(cross) < 1e-7 && x >= Math.min(a[0], b[0]) - 1e-8 && x <= Math.max(a[0], b[0]) + 1e-8
        && z >= Math.min(a[1], b[1]) - 1e-8 && z <= Math.max(a[1], b[1]) + 1e-8) return true;
      if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) result = !result;
    }
    return result;
  }

  // Nearest centreline point, with positive side on the right of travel in X/Z.
  function nearest(line, x, z) {
    let squared = Infinity, index = 0, fraction = 0;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], dx = b[0] - a[0], dz = b[2] - a[2], length2 = dx * dx + dz * dz;
      if (length2 < 1e-12) continue;
      const t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / length2, 0, 1);
      const ex = x - (a[0] + t * dx), ez = z - (a[2] + t * dz), d2 = ex * ex + ez * ez;
      if (d2 < squared) { squared = d2; index = i - 1; fraction = t; }
    }
    if (!Number.isFinite(squared)) return { distance: Infinity, point: line[0], side: 0, tangent: [1, 0], index, t: 0 };
    const a = line[index], b = line[index + 1], dx = b[0] - a[0], dz = b[2] - a[2];
    const length = Math.hypot(dx, dz), tangent = [dx / length, dz / length];
    const point = [M.lerp(a[0], b[0], fraction), M.lerp(a[1], b[1], fraction), M.lerp(a[2], b[2], fraction)];
    return { distance: Math.sqrt(squared), point, side: (z - point[2]) * tangent[0] - (x - point[0]) * tangent[1],
      tangent, index, t: fraction };
  }

  function resample(line, spacing = 3) {
    const points = [line[0].slice()];
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / spacing));
      for (let j = 1; j <= steps; j++) points.push(a.map((v, axis) => M.lerp(v, b[axis], j / steps)));
    }
    return points;
  }
  function offset(line, amount) {
    return line.map((p, i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[2] - a[2], length = Math.hypot(dx, dz) || 1;
      return [p[0] - dz / length * amount, p[2] + dx / length * amount];
    });
  }
  function clip(polygon) {
    let result = polygon;
    for (const [axis, direction] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
      const input = result; result = [];
      if (!input.length) break;
      for (let i = 0; i < input.length; i++) {
        const a = input[i], b = input[(i + 1) % input.length];
        const ai = a[axis] * direction <= HALF, bi = b[axis] * direction <= HALF;
        if (ai) result.push(a);
        if (ai !== bi) {
          const t = (HALF * direction - a[axis]) / (b[axis] - a[axis]);
          result.push([M.lerp(a[0], b[0], t), M.lerp(a[1], b[1], t)]);
        }
      }
    }
    return result.filter((p, i) => i === 0 || Math.hypot(p[0] - result[i - 1][0], p[1] - result[i - 1][1]) > 1e-6);
  }
  function cross2(a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
  // Ear clipping produces convex patches for the existing WebGL water renderer.
  // Disjoint sea/reservoir polygons can therefore never create two water levels at one point.
  function triangles(polygon) {
    const points = polygon.map(p => p.slice()), result = [];
    let area = 0;
    points.forEach((p, i) => { const q = points[(i + 1) % points.length]; area += p[0] * q[1] - p[1] * q[0]; });
    if (area < 0) points.reverse();
    while (points.length > 3) {
      let found = false;
      for (let i = 0; i < points.length; i++) {
        const a = points[(i + points.length - 1) % points.length], b = points[i], c = points[(i + 1) % points.length];
        if (cross2(a, b, c) <= 1e-7) continue;
        const contains = points.some(p => p !== a && p !== b && p !== c
          && cross2(a, b, p) >= -1e-7 && cross2(b, c, p) >= -1e-7 && cross2(c, a, p) >= -1e-7);
        if (contains) continue;
        result.push([a, b, c]); points.splice(i, 1); found = true; break;
      }
      if (!found) throw new Error("East Dam water outline is not a simple polygon");
    }
    if (points.length === 3 && Math.abs(cross2(...points)) > 1e-7) result.push(points);
    return result;
  }

  function createWorld(value = "ED-2026") {
    const seed = Array.from(String(value ?? "").trim()).slice(0, 48).join("").trimEnd() || "ED-2026";
    const number = GEOGRAPHY, noise = N.gradientNoise(GEOGRAPHY), foliageNumber = N.seedNumber("eastdam/" + seed);
    const trail = D.trail3D.map(p => p.slice());
    const section = name => { const [a, b] = D.segments[name]; return trail.slice(a, b + 1); };
    const crest = section("crest"), descent = section("descent"), columnFoot = section("columnFoot");
    const damToe = section("damToe"), boardwalk = section("boardwalk");
    const start = crest[0], end = crest[crest.length - 1], turn = descent[descent.length - 1];
    const last = boardwalk[boardwalk.length - 1], before = boardwalk[0];
    const caveDirection = M.normalize([last[0] - before[0], 0, last[2] - before[2]]);
    const cave = [last[0] + caveDirection[0] * 10, 1, last[2] + caveDirection[2] * 10];
    const caveAcross = [caveDirection[2], -caveDirection[0]];
    const caveShore = [cave[0] + caveAcross[0] * 7.5, cave[2] + caveAcross[1] * 7.5];
    // Approximate secondary outlines are authored against the official north-up
    // AFCD map and 2025 Geopark leaflet; they are not cadastral/GIS boundaries.
    const damPolygon = [...crest.map(xz), ...damToe.map(xz)];
    const cliffPolygon = [...descent.map(xz), ...columnFoot.slice(1).map(xz)];
    const northPolygon = [...descent.map(xz), [HALF, turn[2]], [HALF, -HALF], [end[0], -HALF]];
    const northBank = [xz(end), [end[0], -HALF], [end[0] - 24, -HALF], offset(crest, -12).slice(-1)[0]];
    const southPolygon = [xz(start), xz(before), xz(last), caveShore, [-55, HALF], [-HALF, HALF], [-HALF, start[2]]];
    const southShore = [before, last, [caveShore[0], 12, caveShore[1]], [-55, 12, HALF]];
    const reservoirOutline = clip([...offset(crest, -12), [end[0] - 24, -HALF], [-HALF, -HALF], [-HALF, start[2]]]);
    const seaOutline = clip([xz(last), ...damToe.slice().reverse().map(xz), ...columnFoot.slice().reverse().slice(1).map(xz),
      [HALF, turn[2]], [HALF, HALF], [-55, HALF], caveShore]);
    const seaDeep = [0.085, 0.31, 0.43], seaShallow = [0.38, 0.69, 0.68];
    const waterRegions = [
      ...triangles(reservoirOutline).map(polygon => ({ kind: "reservoir", level: RESERVOIR, polygon })),
      ...triangles(seaOutline).map(polygon => ({ kind: "sea", level: SEA, polygon, deep: seaDeep, shallow: seaShallow }))
    ];
    // Only the NE part of the cofferdam fits the 528 m crop. Its SW continuation
    // remains outside the playable square; Po Pin Chau is outside this scene too.
    const cofferdam = [[turn[0] - 1.8, 7.5, turn[2] + 8], [71, 7.5, 281]];
    const roads = [
      { name: "crest", points: crest, width: 9.2 }, { name: "descent", points: descent, width: 4.8 },
      { name: "columnFoot", points: columnFoot, width: 2.4 }, { name: "damToe", points: damToe, width: 2.8 },
      { name: "boardwalk", points: boardwalk, width: 2.2 }
    ];
    function heightAt(x, z) {
      const c = nearest(crest, x, z), toe = nearest(damToe, x, z), upper = nearest(descent, x, z), lower = nearest(columnFoot, x, z);
      const rough = noise(x * 0.055 + 17, z * 0.055 - 8) * 1.0 + noise(x * 0.14, z * 0.14) * 0.22;
      let h = -10 + rough * 0.4;
      if (inside(reservoirOutline, x, z)) h = Math.max(39 + rough * 0.8, 65 - Math.max(0, c.distance - 5) * 0.55);
      // The narrow high bank outside the water polygon joins the real road.
      if (c.side < 0 && c.distance < 16) h = Math.max(h, 65 - Math.max(0, c.distance - 5) * 0.55);
      if (inside(damPolygon, x, z)) {
        const fraction = toe.distance / Math.max(0.001, c.distance + toe.distance);
        h = M.lerp(toe.point[1], 65, fraction) + rough * Math.sin(fraction * Math.PI) * 0.65;
      }
      if (inside(cliffPolygon, x, z)) {
        const rise = 1 - Math.exp(-lower.distance / 4.5);
        h = Math.max(h, M.lerp(lower.point[1], upper.point[1], rise) + rough * 0.5);
      }
      if (inside(northPolygon, x, z)) h = Math.max(h, upper.point[1] + Math.min(77, upper.distance * 0.44) + rough * 1.8);
      if (inside(northBank, x, z)) h = Math.max(h, 65 + Math.max(0, end[2] - z) * 0.10 + rough * 0.4);
      if (inside(southPolygon, x, z)) {
        const coast = nearest(southShore, x, z);
        h = Math.max(h, coast.point[1] + Math.min(120, coast.distance * 0.80) + rough * 1.5);
        const back = Math.hypot(x - cave[0] + caveDirection[0] * 15, z - cave[2] + caveDirection[2] * 15);
        if (back < 25) h = Math.max(h, 20 * (1 - back / 40));
        const depth = (x - cave[0]) * caveDirection[0] + (z - cave[2]) * caveDirection[2];
        const across = (x - cave[0]) * caveAcross[0] + (z - cave[2]) * caveAcross[1];
        // An open entrance cut and backing slope support the original cave arch.
        // A height field cannot reproduce an overhang; the dark mouth remains a
        // decorative surface, with no claim to model the unmeasured cave interior.
        if (Math.abs(across) < 13 && depth > -26 && depth < 28) {
          // Include the full approach and at least one grid-cell diagonal around
          // the mouth. A narrow analytic notch still lets a 3.67 m grid triangle
          // connect the tall bank across the entrance and bury the boardwalk.
          const opening = (1 - M.smoothstep(8.5, 13, Math.abs(across))) * M.smoothstep(-26, -22, depth);
          const floor = 0.65 + M.smoothstep(5, 17, depth) * 23;
          h = M.lerp(h, floor, opening);
        }
      }
      const barrier = nearest(cofferdam, x, z);
      if (barrier.distance < 23 && inside(seaOutline, x, z)) h = Math.max(h, 7.5 - Math.max(0, barrier.distance - 4) * 0.85);
      // Each route is made part of the height field so existing ground collision
      // follows the road. Small railings/columns remain decorative simplifications.
      // Reuse the cross-sections already measured for the terrain above.
      const sections = [c, upper, lower, toe, nearest(boardwalk, x, z)];
      let closest = 0;
      for (let i = 1; i < sections.length; i++) if (sections[i].distance < sections[closest].distance) closest = i;
      const routePoint = sections[closest], radius = Math.max(3.3, roads[closest].width / 2 + 2.2);
      if (routePoint.distance < radius + 2.7) h = M.lerp(h, routePoint.point[1], 1 - M.smoothstep(radius, radius + 2.7, routePoint.distance));
      return h;
    }
    function waterAt(x, z) {
      if (!inBounds(x, z)) return -Infinity;
      const level = inside(reservoirOutline, x, z) ? RESERVOIR : inside(seaOutline, x, z) ? SEA : -Infinity;
      return Number.isFinite(level) && heightAt(x, z) < level - 0.02 ? level : -Infinity;
    }
    function excludesFoliage(x, z) {
      if (heightAt(x, z) < 15 || Number.isFinite(waterAt(x, z)) || inside(damPolygon, x, z)
        || inside(cliffPolygon, x, z)) return true;
      return roads.some(road => nearest(road.points, x, z).distance < road.width / 2 + 3.5);
    }
    const memorialBase = resample(crest, 15)[2];
    const mNear = nearest(crest, memorialBase[0], memorialBase[2]);
    const memorial = [memorialBase[0] - mNear.tangent[1] * 7, 65, memorialBase[2] + mNear.tangent[0] * 7];
    const rawColumns = D.landmarks.find(p => p.id === "s-columns"), mapped = D.project(rawColumns.lat, rawColumns.lon);
    const sColumns = [mapped.x, nearest(columnFoot, mapped.x, mapped.z).point[1], mapped.z];
    const monument = [end[0] + 4.5, 65, end[2] + 7.5];
    const landmarks = [
      { id: "east-dam", label: "東壩壩頂", labelEn: "East Dam", position: [crest[9][0], 68, crest[9][2]], source: "csdi-trail", positioning: "official-route / illustrative height" },
      { id: "blue-dolos", label: "藍色錨形紀念碑", labelEn: "Blue Dolos Memorial", position: [memorial[0], 71, memorial[2]], source: "geopark-guide", positioning: "approximate original model" },
      { id: "geopark-monument", label: "地質公園紀念碑", labelEn: "Geopark Monument", position: [monument[0], 71, monument[2]], source: "geopark-guide", positioning: "approximate original model" },
      { id: "s-columns", label: "S 形六角形岩柱", labelEn: "S-shaped Rock Columns", position: [sColumns[0], sColumns[1] + 18, sColumns[2]], source: "afcd-columns", positioning: "official-web-marker / illustrative height" },
      { id: "dolos-field", label: "錨形消波塊", labelEn: "Dolosse Breakwater", position: [166, 14, 139], source: "wsd-dam", positioning: "approximate original model" },
      { id: "sea-cave", label: "海蝕洞觀賞點", labelEn: "Sea Cave Viewpoint", position: [last[0], 13, last[2]], source: "csdi-trail", positioning: "official-route-endpoint / illustrative height" }
    ];
    const site = {
      id: "eastdam", real: true, latitude: D.origin.lat, longitude: D.origin.lon, date: "2026-11-26", utcOffset: 8,
      data: D, name: STYLE.name, trail3D: trail, crest, descent, columnFoot, damToe, boardwalk, roads,
      cofferdam, memorial, monument, sColumns, cave, caveDirection, landmarks, reservoirOutline, seaOutline,
      metadata: {
        horizontalScale: 1, horizontalUnits: "metres", area: [528, 528], trailVertexCount: D.sourceVertexCount,
        elevation: "illustrative; not a DEM or vertical survey", datum: "illustrative HKPD coordinate frame",
        reservoirLevel: RESERVOIR, seaLevel: SEA,
        waterNote: "60.96 m is the documented reservoir top-water level; 0 m is an illustrative HKPD sea plane, not a current tide or MSL conversion.",
        damLengthMetres: 485, damStructuralHeightMetres: 106,
        geometryNote: "Official horizontal trail; simplified land, shore, column, dam and structure models. 106 m is structural dam height, not its height above sea level.",
        extentNote: "528 m core crop. Biu Tsim Kok summit, Po Pin Chau and the SW end of the cofferdam are outside this crop.",
        sources: D.sources, attribution: D.attribution, accuracyNote: D.accuracyNote
      }
    };
    site.stops = [
      { name: "藍色錨形紀念碑", note: "紀念參與水庫工程而殉職嘅工人；停低欣賞，保持尊重。", position: landmarks[1].position.slice() },
      { name: "S 形六角形岩柱", note: "淡啡色流紋質凝灰岩，留意彎曲柱身同穿過岩壁嘅深色岩脈。", position: landmarks[3].position.slice() },
      { name: "海蝕洞觀賞點", note: "沿官方路線去到木棧道盡頭，喺洞外觀察海浪侵蝕留下嘅地形。", position: landmarks[5].position.slice() }
    ];
    return { id: "eastdam", seed, number, foliageNumber, style: STYLE, noise, riverCenter: () => 0,
      heightAt, waterAt, waterRegions, routePoints: trail.map(xz), site, excludesFoliage };
  }
  return { STYLE, HALF, RESERVOIR, SEA, GEOGRAPHY, createWorld, inside, nearest, resample, offset, clip, triangles };
});

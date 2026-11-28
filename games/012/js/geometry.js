(function (root) {
  "use strict";
  const common = typeof module === "object" && module.exports;
  const { TAU, randomGenerator } = common ? require("./math.js") : root.OrbitAtlas.math;
  const { pointOnOrbit, eccentricAnomaly, anomalyAt } = common ? require("./physics.js") : root.OrbitAtlas.physics;
  const { APSIDES, SWEEP_FRACTION } = common ? require("./observations.js") : root.OrbitAtlas.observations;
  const { SITES, LANDMARKS, localMetres } = common ? require("./hk-geography.js") : root.OrbitAtlas.hkGeography;

  function sphere(slices = 72, stacks = 36) {
    if (!Number.isInteger(slices) || !Number.isInteger(stacks) || slices < 3 || stacks < 2
      || (slices + 1) * (stacks + 1) > 65535) throw new RangeError("Unsupported sphere resolution");
    const vertices = [], indices = [];
    for (let j = 0; j <= stacks; j++) {
      const v = j / stacks, lat = (v - 0.5) * Math.PI;
      for (let i = 0; i <= slices; i++) {
        const u = i / slices, lon = (u - 0.5) * TAU;
        // For a unit sphere the position is also the normal.
        vertices.push(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon), u, v);
        if (i === slices || j === stacks) continue;
        const a = j * (slices + 1) + i, b = a + slices + 1;
        if (j > 0) indices.push(a, a + 1, b);
        if (j < stacks - 1) indices.push(a + 1, b + 1, b);
      }
    }
    return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices), stride: 5 };
  }

  function ring(inner = 1.27, outer = 2.28, segments = 144) {
    if (!(inner > 0 && outer > inner && Number.isFinite(outer) && Number.isInteger(segments) && segments >= 3 && segments < 32767)) {
      throw new RangeError("Unsupported ring dimensions");
    }
    const vertices = [], indices = [];
    for (let i = 0; i <= segments; i++) {
      const angle = TAU * i / segments;
      for (const [r, band] of [[inner, 0], [outer, 1]]) {
        vertices.push(r * Math.sin(angle), 0, r * Math.cos(angle), band, i / segments);
      }
      if (i < segments) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices), stride: 5 };
  }

  function orbitPath(orbit, axis = orbit.a, steps = 320) {
    if (!Number.isFinite(axis) || axis <= 0 || !Number.isInteger(steps) || steps < 3) throw new RangeError("Invalid orbit path dimensions");
    const vertices = new Float32Array(steps * 3);
    for (let i = 0; i < steps; i++) vertices.set(pointOnOrbit(orbit, TAU * i / steps, axis), i * 3);
    return vertices; // LINE_LOOP closes the path without a duplicate endpoint.
  }

  const TRAIL_MARKS = 6, TRAIL_STEPS = TRAIL_MARKS * 12;
  const TRAIL_FLOATS = (TRAIL_STEPS + 1 + TRAIL_MARKS) * 5;
  // A continuous arc followed by six points in the same buffer. Age runs
  // from the current position (0) to the start of the lookback window (1).
  function writeMotionTrail(vertices, orbit, axis, day, duration) {
    if (vertices.length !== TRAIL_FLOATS || !Number.isFinite(axis) || axis <= 0
      || !(duration > 0 && Number.isFinite(duration))) {
      throw new RangeError("Invalid motion trail");
    }
    for (let i = 0; i <= TRAIL_STEPS; i++) {
      const age = i / TRAIL_STEPS;
      const point = pointOnOrbit(orbit, anomalyAt(orbit, day - age * duration), axis);
      const offset = i * 5;
      vertices.set(point, offset);
      vertices[offset + 3] = age;
      vertices[offset + 4] = 0;
      if (i > 0 && i % (TRAIL_STEPS / TRAIL_MARKS) === 0) {
        const mark = (TRAIL_STEPS + i * TRAIL_MARKS / TRAIL_STEPS) * 5;
        vertices.set(point, mark);
        vertices[mark + 3] = age;
        vertices[mark + 4] = 1;
      }
    }
    return vertices;
  }

  // The first and last vertices are the focus. The arc samples equal steps
  // of mean anomaly, hence equal times, on either side of the chosen apsis.
  function apsisSector(orbit, axis, kind, steps = 48) {
    if (!Number.isFinite(axis) || axis <= 0 || !Object.hasOwn(APSIDES, kind) || !Number.isInteger(steps) || steps < 2) {
      throw new RangeError("Unsupported swept sector");
    }
    const vertices = new Float32Array(3 * (steps + 3));
    for (let i = 0; i <= steps; i++) {
      const mean = APSIDES[kind] + (i / steps - 0.5) * TAU * SWEEP_FRACTION;
      const point = pointOnOrbit(orbit, eccentricAnomaly(mean, orbit.e), axis);
      vertices.set(point, (i + 1) * 3);
    }
    return vertices;
  }

  function stars(count = 16500, seed = 824) {
    const random = randomGenerator(seed), data = new Float32Array(count * 5);
    for (let i = 0; i < count; i++) {
      const y = random() * 2 - 1, angle = random() * TAU, r = Math.sqrt(1 - y * y);
      data.set([r * Math.cos(angle), y, r * Math.sin(angle), Math.pow(random(), 2.4), random()], i * 5);
    }
    return data;
  }

  function asteroidBelt(count = 2100, seed = 521) {
    const random = randomGenerator(seed), data = new Float32Array(count * 5);
    for (let i = 0; i < count; i++) {
      const angle = random() * TAU, r = 13.65 + (random() + random()) * 0.96;
      data.set([Math.cos(angle) * r, (random() + random() - 1) * 0.5,
        Math.sin(angle) * r, random(), random()], i * 5);
    }
    return data;
  }

  // One interleaved mesh. The city is in T6 metres; ferry materials (8 and
  // above) have boat-local horizontal coordinates and share one moving pose.
  function harbourMesh() {
    const vertices = [];
    const rectangle = [[-1,-1],[-1,1],[1,1],[1,-1]];
    const polygon = sides => Array.from({ length: sides }, (_, i) =>
      [Math.sin(TAU * i / sides), Math.cos(TAU * i / sides)]);
    function building(center, outline, width, depth, height, rotation, levels, cap) {
      const sin = Math.sin(rotation), cos = Math.cos(rotation);
      const rings = levels.map(([y, fraction]) => outline.map(([u, v]) => [
        center[0] + (u * width * cos - v * depth * sin) * fraction,
        center[1] + y * height,
        center[2] + (u * width * sin + v * depth * cos) * fraction
      ]));
      for (let floor = 1; floor < rings.length; floor++) {
        const bottom = rings[floor - 1], top = rings[floor], material = levels[floor][2];
        for (let i = 0; i < outline.length; i++) {
          const j = (i + 1) % outline.length, a = bottom[i], b = bottom[j];
          const dx = b[0] - a[0], dz = b[2] - a[2], length = Math.hypot(dx, dz);
          const nx = -dz / length, nz = dx / length;
          for (const [point, u] of [[a,0],[b,length],[top[j],length],[a,0],[top[j],length],[top[i],0]]) {
            vertices.push(...point, nx, nz, u, material);
          }
        }
      }
      const roof = rings[rings.length - 1], roofMaterial = cap ?? (levels[levels.length - 1][2] >= 8 ? 10 : 6);
      for (let i = 1; i < roof.length - 1; i++) {
        for (const point of [roof[0],roof[i],roof[i+1]]) vertices.push(...point, 0, 0, 0, roofMaterial);
      }
    }
    for (const site of LANDMARKS) {
      const base = localMetres(SITES.harbour, site, site.baseElevationM);
      const top = localMetres(SITES.harbour, site, site.baseElevationM + site.heightM);
      const center = [base.east, base.up, -base.north], h = top.up - base.up;
      if (site.shape === "ifc") {
        building(center, polygon(16), 51, 40, h, .18,
          [[0,1],[.81,1,2],[.88,.89,2],[.92,.86,2],[.94,.70,6],[.98,.60,2],[1,.34,6]]);
      } else if (site.shape === "spire") {
        building(center, polygon(3), 53, 51, h, .38,
          [[0,1],[.79,1,4],[.86,.79,4],[.93,.19,6],[.94,.06,6],[1,.018,7]]);
      } else {
        building(center, rectangle, 35, 31, h, -.32, [[0,1],[.97,1,3],[.985,1.02,6],[1,.99,3]]);
      }
    }

    // These two layers provide depth behind the measured towers. Their
    // individual buildings, shore and ferry are illustrative scenery.
    const random = randomGenerator(221735), sea = -SITES.harbour.elevationM;
    for (let row = 0; row < 2; row++) {
      for (let az = 112; az <= 286; az += 2.2 + 2.5 * random()) {
        const angle = az * Math.PI / 180, distance = 2130 + row * 650 + 250 * random();
        const x = Math.sin(angle) * distance, z = -Math.cos(angle) * distance;
        const h = 21 + row * 22 + 112 * random() ** 1.6;
        const material = random() > .5 ? 1 : 0;
        building([x, sea - 2, z], rectangle, 17 + random() * 28, 18 + random() * 22,
          h, random() * 1.2, [[0,1],[.85,1,material],[.87,.78,6],[1,.78,material]]);
      }
    }
    const hull = [[-1,0],[-.86,.76],[-.61,1],[.61,1],[.86,.76],[1,0],[.86,-.76],[.61,-1],[-.61,-1],[-.86,-.76]];
    building([0,sea,0], hull, 16, 3.7, 2.35, 0, [[0,.83],[.75,1,8],[.90,1,13],[1,1,11]]);
    building([0,sea+2.35,0], rectangle, 12.8, 3.0, 2, 0, [[0,1],[1,1,9]]);
    building([0,sea+4.35,0], hull, 15.6, 3.6, .45, 0, [[0,1],[1,1,11]]);
    building([0,sea+4.8,0], rectangle, 11.9, 2.8, 1.85, 0, [[0,1],[1,1,9]]);
    building([0,sea+6.65,0], hull, 14.2, 3.5, .38, 0, [[0,1],[1,.97,10]]);
    building([0,sea+7,0], polygon(8), 1.1, .8, 2.2, 0, [[0,1],[.72,.94,11],[1,.92,13]], 13);
    for (const end of [-1,1]) {
      building([end*10.1,sea+7,0], rectangle, 1.65, 1.8, 1.35, 0, [[0,1],[1,.94,9]]);
      building([end*7.5,sea+7,0], rectangle, .12, .12, 3.2, 0, [[0,1],[1,.72,11]]);
      building([end*7.5,sea+10.2,0], rectangle, .18, .18, .27, 0, [[0,1],[1,1,12]], 12);
    }
    return new Float32Array(vertices);
  }

  const api = { sphere, ring, orbitPath, apsisSector, stars, asteroidBelt, harbourMesh,
    TRAIL_MARKS, TRAIL_STEPS, TRAIL_FLOATS, writeMotionTrail };
  if (common) module.exports = api;
  else (root.OrbitAtlas ||= {}).geometry = api;
})(globalThis);

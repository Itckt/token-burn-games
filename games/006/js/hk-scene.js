(function () {
  'use strict';

  const node = typeof module !== 'undefined' && module.exports;
  const M = node ? require('./math.js') : Nightline.math;
  const { Mesh, paint, STRIDE } = node ? require('./mesh.js') : Nightline.mesh;
  const SURFACE = Object.freeze({ GROUND: 0, WALL: 1, ROOF: 2, ROAD: 3, GRASS: 4,
    WATER: 5, LINE: 6, TREE: 7, SHADOW: 8, GLASS: 9, PATH: 10, TRACK: 11, METAL: 12, ROUTE: 13, BEACON: 14 });
  const BATCH_LIMIT = 60000;
  const FOV = 0.79;
  const clamp = M.clamp;
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  const validPair = p => Array.isArray(p) && p.length >= 2 && p.slice(0, 2).every(finite);
  const cross2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

  function hash(text) {
    let value = 2166136261;
    for (const char of String(text)) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
    return value >>> 0;
  }
  function ringArea(ring) {
    let sum = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      sum += a[0] * b[1] - b[0] * a[1];
    }
    return sum * 0.5;
  }
  // Only identical / numerically collinear points are removed. Source polygon
  // shapes, inner courtyards and small wings are retained, without box fitting.
  function cleanRing(input) {
    const ring = [];
    for (const p of input || []) if (validPair(p) && (!ring.length || dist2(p, ring[ring.length - 1]) > 1e-12)) ring.push([p[0], p[1]]);
    if (ring.length > 1 && dist2(ring[0], ring[ring.length - 1]) < 1e-12) ring.pop();
    let changed = true;
    while (changed && ring.length > 3) {
      changed = false;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[(i + ring.length - 1) % ring.length], b = ring[i], c = ring[(i + 1) % ring.length];
        if (Math.abs(cross2(a, b, c)) < 1e-8 && (b[0] - a[0]) * (b[0] - c[0]) + (b[1] - a[1]) * (b[1] - c[1]) <= 0) {
          ring.splice(i, 1); changed = true; break;
        }
      }
    }
    return ring;
  }
  function pointInRing(point, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if ((a[1] > point[1]) !== (b[1] > point[1]) &&
          point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
  }
  function boundsOf(ring) {
    const bounds = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of ring) { bounds[0] = Math.min(bounds[0], p[0]); bounds[1] = Math.min(bounds[1], p[1]);
      bounds[2] = Math.max(bounds[2], p[0]); bounds[3] = Math.max(bounds[3], p[1]); }
    return bounds;
  }
  function centroid(ring) {
    const area = ringArea(ring);
    if (Math.abs(area) < 1e-8) return ring[0] ? ring[0].slice() : [0, 0];
    let x = 0, z = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], weight = a[0] * b[1] - b[0] * a[1];
      x += (a[0] + b[0]) * weight; z += (a[1] + b[1]) * weight;
    }
    return [x / (6 * area), z / (6 * area)];
  }

  // Vertical trapezoid decomposition is an exact even-odd fill for holes and
  // awkward outlines. It is also the fallback when ear clipping meets a
  // touching boundary in a source polygon. No triangulation package is needed.
  function scanTriangles(rings) {
    const xs = [...new Set(rings.flat().map(p => p[0]))].sort((a, b) => a - b);
    const edges = [];
    for (const ring of rings) for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      if (Math.abs(a[0] - b[0]) > 1e-10) edges.push([a, b]);
    }
    const out = [];
    const zAt = (edge, x) => edge[0][1] + (x - edge[0][0]) / (edge[1][0] - edge[0][0]) * (edge[1][1] - edge[0][1]);
    for (let i = 1; i < xs.length; i++) {
      const left = xs[i - 1], right = xs[i], middle = (left + right) * 0.5;
      if (right - left < 1e-9) continue;
      const hits = edges.filter(e => middle > Math.min(e[0][0], e[1][0]) && middle < Math.max(e[0][0], e[1][0]));
      hits.sort((a, b) => zAt(a, middle) - zAt(b, middle));
      for (let j = 0; j + 1 < hits.length; j += 2) {
        const a = [left, zAt(hits[j], left)], b = [right, zAt(hits[j], right)];
        const c = [right, zAt(hits[j + 1], right)], d = [left, zAt(hits[j + 1], left)];
        if (Math.abs(cross2(a, b, c)) > 1e-8) out.push([a, b, c]);
        if (Math.abs(cross2(a, c, d)) > 1e-8) out.push([a, c, d]);
      }
    }
    return out;
  }
  function triangulate(input, inputHoles = []) {
    let ring = cleanRing(input);
    const holes = inputHoles.map(cleanRing).filter(h => h.length >= 3);
    if (ring.length < 3 || Math.abs(ringArea(ring)) < 1e-8) return [];
    if (holes.length) return scanTriangles([ring, ...holes]);
    if (ringArea(ring) < 0) ring = ring.slice().reverse();
    const indices = ring.map((_, i) => i), triangles = [];
    while (indices.length > 3) {
      let cut = false;
      for (let i = 0; i < indices.length; i++) {
        const ia = indices[(i + indices.length - 1) % indices.length], ib = indices[i], ic = indices[(i + 1) % indices.length];
        const a = ring[ia], b = ring[ib], c = ring[ic];
        if (cross2(a, b, c) <= 1e-9) continue;
        let occupied = false;
        for (const j of indices) {
          if (j === ia || j === ib || j === ic) continue;
          const p = ring[j];
          if (cross2(a, b, p) >= -1e-9 && cross2(b, c, p) >= -1e-9 && cross2(c, a, p) >= -1e-9) { occupied = true; break; }
        }
        if (!occupied) { triangles.push([a, b, c]); indices.splice(i, 1); cut = true; break; }
      }
      if (!cut) return scanTriangles([ring]);
    }
    if (indices.length === 3) triangles.push(indices.map(i => ring[i]));
    return triangles;
  }
  function triangle(mesh, a, b, c, material, uv) {
    let normal = M.cross(M.subtract(b, a), M.subtract(c, a));
    if (Math.hypot(...normal) < 1e-8) return;
    if (normal[1] < 0) { [b, c] = [c, b]; if (uv) [uv[1], uv[2]] = [uv[2], uv[1]]; normal = normal.map(v => -v); }
    normal = M.normalize(normal);
    const base = mesh.vertices.length / STRIDE;
    [a, b, c].forEach((p, i) => mesh.vertex(p, normal, uv ? uv[i] : [p[0] / 5, p[2] / 5], material));
    mesh.indices.push(base, base + 1, base + 2);
  }
  function groundTriangle(mesh, tri, heightAt, material, depth = 0) {
    if (heightAt.terrain) {
      drapedTriangle(mesh, tri.map(p => [p[0], p[1], p[0] / 5, p[1] / 5]), heightAt, material);
      return;
    }
    const lengths = [dist2(tri[0], tri[1]), dist2(tri[1], tri[2]), dist2(tri[2], tri[0])];
    const longest = Math.max(...lengths);
    if (longest > 55 * 55 && depth < 9) {
      const i = lengths.indexOf(longest), a = tri[i], b = tri[(i + 1) % 3], c = tri[(i + 2) % 3];
      const mid = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
      groundTriangle(mesh, [a, mid, c], heightAt, material, depth + 1);
      groundTriangle(mesh, [mid, b, c], heightAt, material, depth + 1);
    } else triangle(mesh, ...tri.map(p => [p[0], heightAt(p[0], p[1]), p[1]]), material);
  }
  function clipPolygon(polygon, signedDistance) {
    const out = [];
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i], b = polygon[(i + 1) % polygon.length], da = signedDistance(a), db = signedDistance(b);
      const insideA = da >= -1e-8, insideB = db >= -1e-8;
      if (insideA) out.push(a);
      if (insideA !== insideB) {
        const t = da / (da - db);
        out.push(a.map((v, k) => v + (b[k] - v) * t));
      }
    }
    return out;
  }
  // Clip overlays to the very same planar grid triangles as the terrain. A
  // merely sampled bilinear height is different from the GPU's triangles and
  // lets ground poke through a road or running track between its vertices.
  function drapedTriangle(mesh, input, heightAt, material) {
    const grid = heightAt.terrain, [x0, z0, x1, z1] = grid.bounds;
    const dx = (x1 - x0) / grid.cols, dz = (z1 - z0) / grid.rows;
    const b = boundsOf(input), firstX = clamp(Math.floor((b[0] - x0) / dx), 0, grid.cols - 1);
    const lastX = clamp(Math.floor((b[2] - x0) / dx), 0, grid.cols - 1);
    const firstZ = clamp(Math.floor((b[1] - z0) / dz), 0, grid.rows - 1);
    const lastZ = clamp(Math.floor((b[3] - z0) / dz), 0, grid.rows - 1);
    for (let j = firstZ; j <= lastZ; j++) for (let i = firstX; i <= lastX; i++) {
      const left = x0 + i * dx, top = z0 + j * dz;
      let polygon = clipPolygon(input, p => p[0] - left);
      polygon = clipPolygon(polygon, p => left + dx - p[0]);
      polygon = clipPolygon(polygon, p => p[1] - top);
      polygon = clipPolygon(polygon, p => top + dz - p[1]);
      if (polygon.length < 3) continue;
      for (const side of [-1, 1]) {
        const piece = clipPolygon(polygon, p => side * ((p[0] - left) / dx - (p[1] - top) / dz));
        for (let k = 1; k + 1 < piece.length; k++) {
          const tri = [piece[0], piece[k], piece[k + 1]];
          triangle(mesh, ...tri.map(p => [p[0], heightAt(p[0], p[1]), p[1]]), material, tri.map(p => [p[2], p[3]]));
        }
      }
    }
  }
  class Batches {
    constructor() { this.parts = new Map(); this.batches = []; }
    append(kind, mesh) {
      if (!mesh.indices.length) return;
      if (mesh.vertices.length / STRIDE > BATCH_LIMIT) {
        // The split is by complete triangles, so Uint16 indices never wrap even
        // if a future source polygon contains more detail than this extraction.
        let piece = new Mesh();
        for (let i = 0; i < mesh.indices.length; i += 3) {
          if (piece.vertices.length / STRIDE + 3 > BATCH_LIMIT) { this.append(kind, piece); piece = new Mesh(); }
          for (let j = 0; j < 3; j++) {
            const at = mesh.indices[i + j] * STRIDE;
            piece.indices.push(piece.vertices.length / STRIDE);
            for (let k = 0; k < STRIDE; k++) piece.vertices.push(mesh.vertices[at + k]);
          }
        }
        this.append(kind, piece); return;
      }
      let target = this.parts.get(kind);
      if (!target || (target.vertices.length + mesh.vertices.length) / STRIDE > BATCH_LIMIT) {
        if (target && target.indices.length) this.batches.push({ kind, ...target.finish() });
        target = new Mesh(); this.parts.set(kind, target);
      }
      const offset = target.vertices.length / STRIDE;
      for (const n of mesh.vertices) target.vertices.push(n);
      for (const n of mesh.indices) target.indices.push(n + offset);
    }
    finish() {
      for (const [kind, mesh] of this.parts) if (mesh.indices.length) this.batches.push({ kind, ...mesh.finish() });
      const order = { ground: 0, shadow: 1, solid: 2, detail: 3, annotation: 4, beacon: 5 };
      return this.batches.sort((a, b) => order[a.kind] - order[b.kind]);
    }
  }

  function gridSampler(bounds, cols, rows, heights) {
    const [x0,z0,x1,z1] = bounds;
    return function at(x,z) {
      const u = clamp((x-x0)/(x1-x0)*cols,0,cols-1e-6), v = clamp((z-z0)/(z1-z0)*rows,0,rows-1e-6);
      const i = Math.floor(u), j = Math.floor(v), a = u-i, b = v-j, p = j*(cols+1)+i;
      return a>=b ? heights[p]*(1-a)+heights[p+1]*(a-b)+heights[p+cols+2]*b :
        heights[p]*(1-b)+heights[p+cols+1]*(b-a)+heights[p+cols+2]*a;
    };
  }
  function sourceTerrain(input, project) {
    if (!input) return null;
    const { cols:width, rows:height, origin, step, heights:values } = input;
    if (!Number.isInteger(width) || !Number.isInteger(height) || width<2 || height<2 ||
        !validPair(origin) || !validPair(step) || step[0]<=0 || step[1]<=0 ||
        !Array.isArray(values) || values.length!==width*height || !values.every(finite)) {
      throw new RangeError('Hong Kong terrain grid needs finite sample-centre coordinates and heights');
    }
    const nw=project(origin), se=project([origin[0]+(width-1)*step[0],origin[1]-(height-1)*step[1]]);
    const bounds=[nw[0],nw[1],se[0],se[1]], cols=width-1, rows=height-1, heights=new Float32Array(values);
    return {bounds,cols,rows,heights,at:gridSampler(bounds,cols,rows,heights),kind:input.kind||'source-dtm',
      source:input.source,originalResolutionMetres:input.originalResolutionMetres,sampleSpacingMetres:input.sampleSpacingMetres};
  }
  function terrainGrid(bounds, samples, flatAreas = []) {
    const [x0, z0, x1, z1] = bounds, cols = Math.min(64, Math.max(4, Math.ceil((x1 - x0) / 55)));
    const rows = Math.min(64, Math.max(4, Math.ceil((z1 - z0) / 55))), heights = new Float32Array((cols + 1) * (rows + 1));
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const x = x0 + (x1 - x0) * i / cols, z = z0 + (z1 - z0) * j / rows, nearest = [];
      for (const sample of samples) {
        const distance = (x - sample[0]) ** 2 + (z - sample[1]) ** 2;
        if (nearest.length < 12 || distance < nearest[nearest.length - 1][0]) {
          let at = 0; while (at < nearest.length && nearest[at][0] < distance) at++;
          nearest.splice(at, 0, [distance, sample[2]]); if (nearest.length > 12) nearest.pop();
        }
      }
      // Base elevations of upper building blocks can be podium levels. Using
      // the lower six nearby values makes a restrained ground approximation;
      // this is deliberately labelled interpolation, never a surveyed DEM.
      nearest.sort((a, b) => a[1] - b[1]);
      let weight = 0, height = 0;
      for (const [distance, y] of nearest.slice(0, 6)) { const w = 1 / (distance + 225); weight += w; height += y * w; }
      heights[j * (cols + 1) + i] = weight ? height / weight : 20;
    }
    // Suppress interpolation spikes from small structures sitting on podiums.
    // The measured building base/top themselves are never smoothed or shifted.
    for (let pass = 0; pass < 3; pass++) {
      const before = heights.slice();
      for (let j = 1; j < rows; j++) for (let i = 1; i < cols; i++) {
        const p = j * (cols + 1) + i;
        heights[p] = (before[p] * 4 + before[p - 1] + before[p + 1] + before[p - cols - 1] + before[p + cols + 1]) / 8;
      }
    }
    // A building survey is not a terrain survey: cap inferred ground slopes
    // rather than turning an unrecognised elevated block into an invented cliff.
    const slopeX = (x1 - x0) / cols * 0.22, slopeZ = (z1 - z0) / rows * 0.22;
    for (let pass = 0; pass < 5; pass++) for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const p = j * (cols + 1) + i;
      heights[p] = Math.min(heights[p], i > 0 ? heights[p - 1] + slopeX : Infinity,
        i < cols ? heights[p + 1] + slopeX : Infinity, j > 0 ? heights[p - cols - 1] + slopeZ : Infinity,
        j < rows ? heights[p + cols + 1] + slopeZ : Infinity);
    }
    const at=gridSampler(bounds,cols,rows,heights);
    const cellX = (x1 - x0) / cols, cellZ = (z1 - z0) / rows;
    const plateaux = flatAreas.map(area => {
      const b = boundsOf(area.ring), center = centroid(area.ring);
      return { bounds: b, height: Math.min(at(...center), at(b[0],b[1]), at(b[2],b[3])) };
    });
    for (const area of plateaux) for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const x = x0 + cellX * i, z = z0 + cellZ * j, b = area.bounds;
      const outside = Math.max((b[0] - x) / cellX, (x - b[2]) / cellX, (b[1] - z) / cellZ, (z - b[3]) / cellZ, 0);
      const weight = 1 - clamp(outside - 1, 0, 1);
      if (weight > 0) { const p = j * (cols + 1) + i; heights[p] += (area.height - heights[p]) * weight; }
    }
    return { bounds, cols, rows, heights, at, kind: 'interpolated-building-base-elevations' };
  }

  function lineRibbon(mesh, points, width, heightAt, material, offset = 0) {
    if (points.length < 2 || !(width > 0)) return;
    const directions = points.slice(1).map((p, i) => {
      const dx = p[0] - points[i][0], dz = p[1] - points[i][1], length = Math.hypot(dx, dz) || 1;
      return [dx / length, dz / length];
    });
    const closed=dist2(points[0],points[points.length-1])<1e-10;
    const sides = points.map((p, i) => {
      const a = directions[i===0 && closed ? directions.length-1 : Math.max(0,i-1)];
      const b = directions[i===points.length-1 && closed ? 0 : Math.min(i,directions.length-1)];
      let nx = -(a[1] + b[1]), nz = a[0] + b[0], length = Math.hypot(nx, nz);
      if (length < 1e-5) { nx = -b[1]; nz = b[0]; length = 1; }
      nx /= length; nz /= length;
      const miter = 1 / Math.max(0.4, Math.abs(nx * -b[1] + nz * b[0]));
      return [nx * Math.min(miter, 2.5), nz * Math.min(miter, 2.5)];
    });
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], segment = Math.sqrt(dist2(a, b)), count = Math.max(1, Math.ceil(segment / 24));
      for (let step = 0; step < count; step++) {
        const corners = [];
        for (const [t, side] of [[step / count, -1], [(step + 1) / count, -1], [(step + 1) / count, 1], [step / count, 1]]) {
          const nx = sides[i - 1][0] * (1 - t) + sides[i][0] * t, nz = sides[i - 1][1] * (1 - t) + sides[i][1] * t;
          const x = a[0] * (1 - t) + b[0] * t + nx * (offset + side * width * 0.5);
          const z = a[1] * (1 - t) + b[1] * t + nz * (offset + side * width * 0.5);
          corners.push([x, heightAt(x, z), z]);
        }
        const base = mesh.vertices.length / STRIDE, normal = [0, 1, 0];
        const along0 = (length + segment * step / count) / 6, along1 = (length + segment * (step + 1) / count) / 6;
        const uv = [[-width / 2, along0], [-width / 2, along1], [width / 2, along1], [width / 2, along0]];
        if (heightAt.terrain) {
          const points = corners.map((p, k) => [p[0], p[2], ...uv[k]]);
          drapedTriangle(mesh, [points[0], points[1], points[2]], heightAt, material);
          drapedTriangle(mesh, [points[0], points[2], points[3]], heightAt, material);
        } else {
          corners.forEach((p, k) => mesh.vertex(p, normal, uv[k], material));
          mesh.indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
        }
      }
      length += segment;
    }
  }
  function circle(mesh, center, radius, width, material, heightAt, count = 40) {
    const points = Array.from({ length: count + 1 }, (_, i) => [center[0] + Math.cos(i / count * Math.PI * 2) * radius,
      center[1] + Math.sin(i / count * Math.PI * 2) * radius]);
    lineRibbon(mesh, points, width, heightAt, material);
  }
  function tree(mesh, x, y, z, radius, seed) {
    const random = M.seeded(seed), height = radius * (1.8 + random() * 0.5), sides = 6;
    mesh.tube([x, y, z], [x, y + height * 0.58, z], radius * 0.10, paint(0x75654e, SURFACE.METAL), 4);
    const colors = [0x3c745d, 0x4a8063, 0x497759, 0x62845b];
    const material = paint(colors[seed % colors.length], SURFACE.TREE);
    for (let i = 0; i < sides; i++) {
      const angle = i / sides * Math.PI * 2, next = (i + 1) / sides * Math.PI * 2;
      const a = [x + Math.cos(angle) * radius, y + height * 0.5, z + Math.sin(angle) * radius];
      const b = [x + Math.cos(next) * radius, y + height * 0.5, z + Math.sin(next) * radius];
      triangle(mesh, a, b, [x, y + height, z], material);
      triangle(mesh, a, [x, y + height * 0.25, z], b, material);
    }
  }

  function buildScene(geography) {
    if (!geography || !geography.data || typeof geography.project !== 'function') throw new TypeError('A local geography dataset is required');
    const data = geography.data, batches = new Batches();
    const project = p => { const q = geography.project(p); return [q[0], -q[1]]; };
    const polygon = feature => ({ ...feature, ring: cleanRing((feature.ring || []).map(project)),
      holes: (feature.holes || []).map(r => cleanRing(r.map(project))).filter(r => r.length > 2) });
    const buildings = (data.buildings || []).map(polygon).filter(b => b.ring.length >= 3);
    const parks = (data.parks || []).map(polygon).filter(p => p.ring.length >= 3);
    const roads = (data.roads || []).map(road => ({ ...road, points: (road.points || []).filter(validPair).map(project) })).filter(r => r.points.length >= 2);
    const geographicBounds = data.bounds || [data.origin[0] - 0.01, data.origin[1] - 0.01, data.origin[0] + 0.01, data.origin[1] + 0.01];
    const sw = project(geographicBounds.slice(0, 2)), ne = project(geographicBounds.slice(2));
    const bounds = [sw[0], ne[1], ne[0], sw[1]];
    const samples = [];
    for (const b of buildings) {
      b.center = centroid(b.ring); b.bounds = boundsOf(b.ring);
      bounds[0] = Math.min(bounds[0], b.bounds[0]); bounds[1] = Math.min(bounds[1], b.bounds[1]);
      bounds[2] = Math.max(bounds[2], b.bounds[2]); bounds[3] = Math.max(bounds[3], b.bounds[3]);
    }
    for (const b of buildings) if (finite(b.baseHeight)) {
      // Discard an upper building block's base as a ground observation whenever
      // its centroid is contained in a lower measured footprint / podium.
      const [x,z] = b.center;
      const elevated = buildings.some(lower => lower !== b && finite(lower.baseHeight) && lower.baseHeight < b.baseHeight - 2 &&
        x >= lower.bounds[0] && x <= lower.bounds[2] && z >= lower.bounds[1] && z <= lower.bounds[3] && pointInRing(b.center,lower.ring));
      if (!elevated) samples.push([...b.center,b.baseHeight]);
    }
    const fallbackBounds = [bounds[0] - 65, bounds[1] - 65, bounds[2] + 65, bounds[3] + 65];
    const flatAreas = parks.filter(p => p.kind === 'stadium' || p.kind === 'pitch' && Math.abs(ringArea(p.ring)) > 2000);
    const terrain = sourceTerrain(data.terrain,project) || terrainGrid(fallbackBounds,samples,flatAreas), heightAt = terrain.at;
    const groundBounds=terrain.bounds;
    const drape = offset => Object.assign((x, z) => heightAt(x, z) + offset, { terrain });
    const stats = { buildings: buildings.length, roads: roads.length, parks: parks.length,
      measuredHeights: 0, estimatedHeights: 0, trees: 0, windows: 'procedural', terrain: terrain.kind,
      sourceRingVertices: buildings.reduce((sum, b) => sum + b.ring.length + b.holes.reduce((n, h) => n + h.length, 0), 0),
      exactRoadWidths: roads.filter(r => finite(r.width)).length, estimatedRoadWidths: roads.filter(r => !finite(r.width)).length };

    const ground = new Mesh(), groundPaint = paint(0x98a38e, SURFACE.GROUND);
    for (let j = 0; j < terrain.rows; j++) for (let i = 0; i < terrain.cols; i++) {
      const [x0, z0, x1, z1] = groundBounds, x = x0 + (x1 - x0) * i / terrain.cols, z = z0 + (z1 - z0) * j / terrain.rows;
      const xn = x0 + (x1 - x0) * (i + 1) / terrain.cols, zn = z0 + (z1 - z0) * (j + 1) / terrain.rows;
      triangle(ground, [x, heightAt(x, z), z], [xn, heightAt(xn, z), z], [xn, heightAt(xn, zn), zn], groundPaint);
      triangle(ground, [x, heightAt(x, z), z], [xn, heightAt(xn, zn), zn], [x, heightAt(x, zn), zn], groundPaint);
    }
    batches.append('ground', ground);

    const byId = new Map();
    for (const b of buildings) {
      const materialSeed = hash(b.id), random = M.seeded(materialSeed);
      const measured = finite(b.baseHeight) && finite(b.topHeight) && b.topHeight > b.baseHeight;
      const base = finite(b.baseHeight) ? b.baseHeight : heightAt(...b.center);
      const height = measured ? b.topHeight - b.baseHeight : finite(b.height) && b.height > 0 ? b.height :
        finite(b.levels) && b.levels > 0 ? b.levels * 3.25 : b.type === 'Open-sided Structure' ? 3.8 : b.type === 'Podium' ? 9 : 11.5;
      const top = measured ? b.topHeight : base + clamp(height, 2.5, 240);
      b.modelBase = base; b.modelTop = top; b.measured = measured;
      if (measured) stats.measuredHeights++; else stats.estimatedHeights++;
      const campus = /UNIVERSITY|COLLEGE|LIBRARY|ACADEMIC|SCHOOL|SHAW|WOO|WU YEE|COMMUNICATION/i.test(b.name || '');
      const glass = /FESTIVAL WALK|YEE SUN|COMMUNICATION/i.test(b.name || '');
      const colors = campus ? [0xc7bfb0, 0xc8c5b8, 0xb9c4c4] : [0xc2c6c1, 0xc3bdae, 0xb4bfbc, 0xb8bec5, 0xd0c9b7];
      const facade = paint(colors[materialSeed % colors.length], glass ? SURFACE.GLASS : SURFACE.WALL, random());
      const roofPaint = paint(glass ? 0x88a6aa : 0x8b9390, SURFACE.ROOF);
      const body = new Mesh(), foundation = paint(0x8b8c80, SURFACE.METAL), roofTriangles = triangulate(b.ring, b.holes);
      const floorHeight = finite(b.levels) && b.levels > 0 ? (top - base) / b.levels : 3.25;
      for (const [ringIndex, input] of [b.ring, ...b.holes].entries()) {
        let ring = input;
        const outward = ringIndex === 0 ? 1 : -1;
        if (Math.sign(ringArea(ring)) !== outward) ring = ring.slice().reverse();
        let wallU = random() * 100;
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i], c = ring[(i + 1) % ring.length], length = Math.sqrt(dist2(a, c));
          if (length < 1e-5) continue;
          const normal = [(c[1] - a[1]) / length, 0, -(c[0] - a[0]) / length];
          const points = [[a[0], base, a[1]], [c[0], base, c[1]], [c[0], top, c[1]], [a[0], top, a[1]]];
          const uv = [[wallU, 0], [wallU + length / 3.0, 0], [wallU + length / 3.0, (top - base) / floorHeight], [wallU, (top - base) / floorHeight]];
          const at = body.vertices.length / STRIDE;
          points.forEach((p, k) => body.vertex(p, normal, uv[k], facade));
          body.indices.push(at, at + 1, at + 2, at, at + 2, at + 3);
          wallU += length / 3;
          // A dark skirt closes gaps against the approximate terrain; the
          // measured wall's base/top above remain the supplied mPD values.
          const floorA = Math.min(base, heightAt(...a) - 0.1), floorC = Math.min(base, heightAt(...c) - 0.1);
          if (base - Math.min(floorA, floorC) > 0.4) body.quad([a[0], floorA, a[1]], [c[0], floorC, c[1]],
            [c[0], base, c[1]], [a[0], base, a[1]], foundation);
        }
      }
      for (const tri of roofTriangles) triangle(body, ...tri.map(p => [p[0], top, p[1]]), roofPaint);
      // A thin roof-edge line improves readable silhouettes. The 2.5 cm
      // separation only prevents z fighting; it is not a surveyed parapet.
      if (Math.abs(ringArea(b.ring)) > 380 && b.ring.length < 100) {
        const edge = paint(0xb2b8ae, SURFACE.METAL);
        lineRibbon(body, [...b.ring, b.ring[0]], 0.35, () => top + 0.025, edge);
      }
      batches.append('solid', body); byId.set(b.id, b);
    }

    // Broad land cover first, then courts/track/water. Real sport tags prevent
    // the former generic 'park' treatment from putting trees on playing fields.
    const parkRank = p => ['wood','forest','scrub','grass','park','garden','recreation_ground'].includes(p.kind) ? 0 : p.kind === 'stadium' ? 1 : 2;
    parks.sort((a, b) => parkRank(a) - parkRank(b));
    for (const p of parks) {
      p.bounds = boundsOf(p.ring); p.center = centroid(p.ring); byId.set(p.id, p);
      const area = Math.abs(ringArea(p.ring)), surface = new Mesh();
      const coverLift = { wood:0.06, forest:0.06, scrub:0.05, grass:0.04, garden:0.03, recreation_ground:0.02 };
      const offset = 0.35 + parkRank(p) * 0.16 + (coverLift[p.kind] || 0);
      const at = drape(offset);
      if (p.kind === 'track') {
        const lanes = clamp(Number(p.lanes) || 2, 1, 10), width = lanes * 1.22;
        lineRibbon(surface, [...p.ring, p.ring[0]], width, at, paint(p.sport === 'cycling' ? 0x688b91 : 0xac6658, SURFACE.TRACK));
        const stripe = paint(0xf0dfbd, SURFACE.LINE);
        for (let lane = 0; lane <= lanes; lane++) lineRibbon(surface, [...p.ring, p.ring[0]], 0.09,
          drape(offset + 0.04), stripe, -width / 2 + lane * 1.22);
      } else {
        const hardCourt = p.kind === 'pitch' && !/soccer|rugby|cricket/i.test(p.sport || '');
        const color = p.kind === 'water' ? 0x509aa6 : p.kind === 'playground' ? 0xbd9576 :
          hardCourt ? /tennis/i.test(p.sport || '') ? 0x718e8b : 0x6c9c8b : p.kind === 'stadium' ? 0x76975a :
            ['wood','forest','scrub'].includes(p.kind) ? 0x5b805d : 0x769c6e;
        const kind = p.kind === 'water' ? SURFACE.WATER : p.kind === 'playground' ? SURFACE.TRACK : SURFACE.GRASS;
        for (const tri of triangulate(p.ring, p.holes)) groundTriangle(surface, tri, at, paint(color, kind));
        if (p.kind === 'pitch' && area > 70) {
          // Markings are decorative, fitted inside the actual playing polygon;
          // source geometry and sport type remain the authoritative footprint.
          const outline = paint(0xeadfbd, SURFACE.LINE), inner = p.ring.map(q => [p.center[0] + (q[0] - p.center[0]) * 0.94,
            p.center[1] + (q[1] - p.center[1]) * 0.94]);
          lineRibbon(surface, [...inner, inner[0]], 0.15, drape(offset + 0.06), outline);
          let longest = 0, axis = [1, 0];
          for (let i = 0; i < p.ring.length; i++) {
            const a = p.ring[i], b = p.ring[(i + 1) % p.ring.length], length = Math.sqrt(dist2(a, b));
            if (length > longest) { longest = length; axis = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]; }
          }
          const lateral = [-axis[1], axis[0]], widths = p.ring.map(q => (q[0] - p.center[0]) * lateral[0] + (q[1] - p.center[1]) * lateral[1]);
          const half = (Math.max(...widths) - Math.min(...widths)) * 0.45;
          if (half > 3) {
            const line = [-1, 1].map(side => [p.center[0] + lateral[0] * half * side, p.center[1] + lateral[1] * half * side]);
            if (line.every(q => pointInRing(q, p.ring))) lineRibbon(surface, line, 0.16, drape(offset + 0.07), outline);
            if (/soccer|basketball/i.test(p.sport || '')) circle(surface, p.center, Math.min(half * 0.3, /soccer/i.test(p.sport) ? 9.15 : 1.8), 0.14,
              outline, drape(offset + 0.08), 32);
          }
        }
      }
      batches.append('ground', surface);
    }

    const roadWidths = { trunk: 16, trunk_link: 6, primary: 13, primary_link: 6, secondary: 11, secondary_link: 5.5,
      tertiary: 9, tertiary_link: 5, residential: 6.5, unclassified: 6.5, service: 4, footway: 1.6,
      path: 1.5, steps: 1.8, pedestrian: 4.5, living_street: 5, elevator: 1 };
    const roadLabelsByName = new Map();
    for (const road of roads) {
      if (road.tunnel) continue;
      const mesh = new Mesh(), walking = ['footway','path','steps','pedestrian','elevator'].includes(road.kind);
      const width = finite(road.width) && road.width > 0 ? clamp(road.width, 0.5, 60) : roadWidths[road.kind] || 6;
      const lift = road.bridge ? walking ? 5 : 7 : 0;
      const at = drape(0.95 + lift + (walking ? 0.035 : 0));
      if (!walking) lineRibbon(mesh, road.points, width + 2.2, drape(0.88 + lift), paint(0xb7b7a8, SURFACE.PATH));
      lineRibbon(mesh, road.points, width, at, paint(walking ? road.kind === 'steps' ? 0xbdb59d : 0xb2b1a0 : 0x5d696e,
        walking ? SURFACE.PATH : SURFACE.ROAD, width > 6 && !walking ? 1 : 0));
      if (road.bridge && !walking) {
        const rail = paint(0xb9c3b9, SURFACE.METAL);
        lineRibbon(mesh, road.points, 0.24, drape(1.95 + lift), rail, -width / 2);
        lineRibbon(mesh, road.points, 0.24, drape(1.95 + lift), rail, width / 2);
      }
      batches.append('ground', mesh);
      if (road.name && !walking) {
        const length = road.points.slice(1).reduce((sum, p, i) => sum + Math.sqrt(dist2(p, road.points[i])), 0);
        if (length > 70 && (!roadLabelsByName.has(road.name) || roadLabelsByName.get(road.name).length < length)) {
          const p = road.points[Math.floor(road.points.length / 2)];
          roadLabelsByName.set(road.name, { id: road.id, name: road.name, chinese: road.chinese || '',
            position: [p[0], at(...p) + 4, p[1]], length, source: road.source });
        }
      }
    }

    // Canopies are art-directed decoration with a deterministic seed, not a
    // claim to individual surveyed tree positions. Exclude buildings, roads,
    // water and sports surfaces, with a fixed cap for small integrated GPUs.
    const occupied = parks.filter(p => ['pitch','track','water','playground','stadium'].includes(p.kind));
    const treeMesh = new Mesh();
    for (const p of parks.filter(p => ['park','garden','wood','forest','scrub'].includes(p.kind))) {
      if (stats.trees >= 400) break;
      const random = M.seeded(hash(p.id)), bounds = p.bounds, target = Math.min(55, Math.ceil(Math.abs(ringArea(p.ring)) / 600));
      for (let i = 0, placed = 0; i < target * 12 && placed < target && stats.trees < 400; i++) {
        const x = bounds[0] + random() * (bounds[2] - bounds[0]), z = bounds[1] + random() * (bounds[3] - bounds[1]), point = [x, z];
        if (!pointInRing(point, p.ring) || p.holes.some(h => pointInRing(point, h))) continue;
        const inBounds = b => x >= b[0] - 3 && x <= b[2] + 3 && z >= b[1] - 3 && z <= b[3] + 3;
        if (buildings.some(b => inBounds(b.bounds) && pointInRing(point, b.ring)) ||
            occupied.some(o => inBounds(o.bounds) && pointInRing(point, o.ring))) continue;
        let onRoad = false;
        for (const road of roads) {
          if (road.tunnel || road.bridge) continue;
          const clearance = (finite(road.width) ? road.width : roadWidths[road.kind] || 6) / 2 + 2;
          for (let k = 1; k < road.points.length; k++) {
            const a = road.points[k - 1], b = road.points[k], length = dist2(a, b);
            const t = length ? clamp(((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / length, 0, 1) : 0;
            if ((x - a[0] - (b[0] - a[0]) * t) ** 2 + (z - a[1] - (b[1] - a[1]) * t) ** 2 < clearance ** 2) { onRoad = true; break; }
          }
          if (onRoad) break;
        }
        if (onRoad) continue;
        tree(treeMesh, x, heightAt(x, z) + 0.45, z, 2.6 + random() * 2.8, hash(p.id) + i);
        placed++; stats.trees++;
      }
    }
    batches.append('detail', treeMesh);

    const pois = (data.pois || []).map(p => {
      const xy = project(p.position), feature = byId.get(p.featureId), groundY = heightAt(...xy);
      const top = feature && finite(feature.modelTop) ? feature.modelTop : groundY;
      const size = feature && feature.bounds ? Math.hypot(feature.bounds[2] - feature.bounds[0], feature.bounds[3] - feature.bounds[1]) : 150;
      return { ...p, coordinates: p.position.slice(), position: [xy[0], top + 5, xy[1]],
        groundPosition: [xy[0], groundY + 1.5, xy[1]], focusPosition: [xy[0], (top + groundY) / 2 + 8, xy[1]],
        focusDistance: clamp(size * 2.3, p.type === 'park' || p.type === 'sports_ground' ? 420 : 250, 850) };
    });
    let walkRoute = null;
    if (data.walkRoute && Array.isArray(data.walkRoute.points) && data.walkRoute.points.length > 1) {
      const points2D = data.walkRoute.points.map(project), route = new Mesh();
      // The gold line is an always-visible map annotation. In particular an
      // OSM level=3 passage does not become an invented measured 9 m bridge.
      lineRibbon(route, points2D, 4.0, (x, z) => heightAt(x, z) + 4, paint(0xf6c76f, SURFACE.ROUTE, 1, { alpha: 0.94 }));
      batches.append('annotation', route);
      walkRoute = { ...data.walkRoute, coordinates: data.walkRoute.points,
        points: points2D.map(p => [p[0], heightAt(...p) + 4, p[1]]), annotation: true };
    }
    const beacon = new Mesh(), beaconPaint = paint(0x5ee0c2, SURFACE.BEACON, 1, { alpha: 0.15 });
    beacon.tube([0, 1, 0], [0, 85, 0], 2.7, beaconPaint, 8);
    batches.append('beacon', beacon);
    const finalBatches = batches.finish(), x = (bounds[0] + bounds[2]) / 2, z = (bounds[1] + bounds[3]) / 2;
    stats.vertices = finalBatches.reduce((sum, batch) => sum + batch.vertices.length / STRIDE, 0);
    stats.triangles = finalBatches.reduce((sum, batch) => sum + batch.indices.length / 3, 0);
    stats.drawCalls = finalBatches.length; stats.maxBatchVertices = Math.max(0, ...finalBatches.map(b => b.vertices.length / STRIDE));
    return { batches: finalBatches, bounds, groundBounds, terrain, center: [x, heightAt(x, z) + 15, z],
      pois, walkRoute, roadLabels: [...roadLabelsByName.values()].sort((a, b) => b.length - a.length).slice(0, 24), stats,
      geography, buildings, parks, roads, modelNotes: [
        'Buildings use source footprints, courtyard holes, and supplied base/top elevations in metres above Hong Kong Principal Datum.',
        'Missing heights, facade windows, tree locations, untagged road widths and bridge clearance are visual estimates.',
        data.terrain ? 'Ground uses the supplied LandsD DTM sample heights, linearly interpolated on shared triangles; sample spacing and source are retained in scene.terrain.' :
          'Ground uses a smoothed, slope-limited interpolation of lower building bases, excluding overlapping upper blocks and levelling large sports grounds; it is not a surveyed terrain model.',
        'Court markings and running-lane widths are schematic decorations fitted to the supplied sports geometry.'
      ] };
  }

  function createCamera(scene) {
    if (!scene || !scene.center) throw new TypeError('A scene is required');
    const size = Math.max(scene.bounds[2] - scene.bounds[0], scene.bounds[3] - scene.bounds[1]);
    return { target: scene.center.slice(), yaw: -0.38, tilt: 0.92, distance: size * 1.37,
      minDistance: 105, maxDistance: Math.max(3600, size * 2.8), bounds: scene.bounds.slice() };
  }
  function reset(camera, scene) { Object.assign(camera, createCamera(scene)); return camera; }
  function orbit(camera, yaw, tilt = 0) {
    if (finite(yaw)) camera.yaw = M.mod(camera.yaw + yaw + Math.PI, Math.PI * 2) - Math.PI;
    if (finite(tilt)) camera.tilt = clamp(camera.tilt + tilt, 0.22, 1.48);
    return camera;
  }
  function zoom(camera, factor) {
    if (finite(factor) && factor > 0) camera.distance = clamp(camera.distance * factor, camera.minDistance, camera.maxDistance);
    return camera;
  }
  function pan(camera, dx, dz) {
    if (finite(dx)) camera.target[0] = clamp(camera.target[0] + dx, camera.bounds[0] - 80, camera.bounds[2] + 80);
    if (finite(dz)) camera.target[2] = clamp(camera.target[2] + dz, camera.bounds[1] - 80, camera.bounds[3] + 80);
    return camera;
  }
  function focus(camera, scene, id) {
    const poi = scene.pois.find(p => p.id === id);
    if (!poi) return false;
    camera.target = poi.focusPosition.slice(); camera.distance = poi.focusDistance;
    camera.tilt = poi.type === 'sports_ground' || poi.type === 'park' ? 0.99 : 0.65;
    return true;
  }
  function follow(camera, scene, metres) {
    if (!scene.walkRoute || !finite(metres) || typeof scene.geography.routeSample !== 'function') return null;
    const sample = scene.geography.routeSample(metres);
    if (!sample || !sample.position) return null;
    const xy = scene.geography.project(sample.position), y = scene.terrain.at(xy[0], -xy[1]);
    camera.target = [xy[0], y + 22, -xy[1]];
    camera.distance = 300; camera.tilt = 1.02;
    return { ...sample, worldPosition: [xy[0], y + 4, -xy[1]], annotation: true };
  }
  function matrices(camera, aspect = 1) {
    const c = Math.cos(camera.tilt), s = Math.sin(camera.tilt), t = camera.target;
    const eye = [t[0] + Math.sin(camera.yaw) * camera.distance * c, t[1] + camera.distance * s,
      t[2] + Math.cos(camera.yaw) * camera.distance * c];
    return { eye, viewProjection: M.multiply(M.perspective(FOV, Math.max(0.1, aspect), 1, Math.max(8000, camera.maxDistance * 2)), M.lookAt(eye, t, [0, 1, 0])) };
  }
  function projectPoint(camera, point, width, height, a = matrices(camera, width / height).viewProjection) {
    const [x, y, z] = point;
    const w = a[3] * x + a[7] * y + a[11] * z + a[15];
    const nx = (a[0] * x + a[4] * y + a[8] * z + a[12]) / w;
    const ny = (a[1] * x + a[5] * y + a[9] * z + a[13]) / w;
    const nz = (a[2] * x + a[6] * y + a[10] * z + a[14]) / w;
    return { x: (nx + 1) * width / 2, y: (1 - ny) * height / 2,
      visible: w > 0 && nx >= -1 && nx <= 1 && ny >= -1 && ny <= 1 && nz >= -1 && nz <= 1, depth: w };
  }

  const VARYINGS = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      #define SCENE_VARYING highp
    #else
      #define SCENE_VARYING mediump
    #endif
    varying SCENE_VARYING vec3 vPosition;
    varying SCENE_VARYING vec3 vNormal;
    varying SCENE_VARYING vec4 vColor;
    varying SCENE_VARYING vec2 vUV;
    varying SCENE_VARYING vec2 vSurface;
  `;
  const VERTEX = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    attribute vec4 aColor;
    attribute vec2 aUV;
    attribute vec2 aSurface;
    uniform mat4 uViewProjection;
    uniform vec4 uSelected;
    ${VARYINGS}
    void main() {
      vec3 p = aPosition;
      if (aSurface.x > 13.5) p += uSelected.xyz;
      vPosition = p; vNormal = aNormal; vColor = aColor;
      vUV = aUV; vSurface = aSurface;
      gl_Position = uViewProjection * vec4(p, 1.0);
      if (aSurface.x > 12.5 && aSurface.x < 13.5) gl_Position.z = -0.98 * gl_Position.w;
    }
  `;
  const FRAGMENT = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
    #else
      precision mediump float;
    #endif
    uniform vec3 uEye;
    uniform vec3 uSun;
    uniform vec3 uFog;
    uniform float uDaylight;
    uniform float uCloud;
    uniform float uRain;
    uniform float uTime;
    uniform vec4 uSelected;
    ${VARYINGS}
    float hash(vec2 p) { return fract(sin(dot(mod(p,97.0), vec2(12.9898,78.233))) * 43758.5453); }
    void main() {
      float kind = vSurface.x;
      vec3 normal = normalize(vNormal);
      vec3 color = vColor.rgb;
      float distance = length((vPosition - uEye) * 0.001) * 1000.0;
      float detail = 1.0 - smoothstep(500.0, 1800.0, distance);
      float light = max(0.0, dot(normal, normalize(uSun)));
      float ambient = mix(0.26, 0.80, uDaylight);
      vec3 lighting = vec3(ambient) + vec3(0.36,0.30,0.20) * light * uDaylight * (1.0-uCloud*0.45);
      lighting += vec3(0.035,0.06,0.075) * max(normal.y,0.0);
      vec3 emission = vec3(0.0);
      if ((kind > 0.5 && kind < 1.5) || (kind > 8.5 && kind < 9.5)) {
        vec2 cell = fract(vUV);
        float glass = step(8.5,kind);
        float pane = step(mix(0.18,0.06,glass),cell.x) * step(cell.x,mix(0.81,0.94,glass)) *
          step(mix(0.22,0.08,glass),cell.y) * step(cell.y,mix(0.81,0.92,glass));
        float occupied = step(0.42,hash(floor(vUV) + vec2(vSurface.y*30.0,2.0)));
        vec3 window = mix(vec3(0.23,0.39,0.43),vec3(0.50,0.66,0.68),max(normal.y,0.0)+light*0.45);
        float night = (1.0-smoothstep(0.05,0.66,uDaylight)) * occupied;
        window = mix(window,vec3(0.96,0.73,0.39),night);
        color = mix(color,window,pane*detail);
        emission += vec3(1.0,0.69,0.32) * pane * night * detail * 0.57;
        color *= 0.91 + 0.09 * smoothstep(0.0,0.10,cell.y);
      } else if (kind > 2.5 && kind < 3.5) {
        float centre = (1.0-smoothstep(0.07,0.14,abs(vUV.x))) * step(0.42,fract(vUV.y));
        color = mix(color,vec3(0.84,0.80,0.64),centre*vSurface.y*detail);
        vec3 halfVector = normalize(normalize(uEye-vPosition)+normalize(uSun));
        float shine = pow(max(dot(normal,halfVector),0.0),22.0);
        color *= 1.0 - uRain * 0.25;
        emission += vec3(0.42,0.53,0.56) * shine * uRain * uDaylight;
      } else if (kind > 3.5 && kind < 4.5) {
        color *= 0.96 + 0.04 * sin(vPosition.x*0.35+vPosition.z*0.14);
      } else if (kind > 4.5 && kind < 5.5) {
        color += vec3(0.08,0.12,0.13) * sin(vPosition.x*0.8+vPosition.z*0.4+uTime*0.5) * detail;
        lighting += vec3(0.1);
      } else if (kind > 12.5 && kind < 13.5) {
        gl_FragColor = vec4(vColor.rgb, vColor.a); return;
      } else if (kind > 13.5) {
        float fade = 1.0 - clamp((vPosition.y-uSelected.y)/85.0,0.0,1.0);
        gl_FragColor = vec4(vColor.rgb, vColor.a*fade); return;
      }
      color = color * lighting + emission;
      if (normal.y > 0.6 && uSelected.w > 0.0) {
        float radius = length(vPosition.xz-uSelected.xz);
        float ring = 1.0-smoothstep(0.7,1.5,abs(radius-uSelected.w));
        float inside = (1.0-smoothstep(0.0,uSelected.w,radius))*0.16;
        color = mix(color,vec3(0.29,0.88,0.73),max(ring*0.8,inside));
      }
      float fog = smoothstep(1500.0,5400.0-uRain*1100.0,distance) * (0.32+uCloud*0.19);
      color = mix(color,uFog,fog);
      gl_FragColor = vec4(color,vColor.a);
    }
  `;

  function createRenderer(canvas, geography, style = {}) {
    const gl = canvas.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL is unavailable for the Hong Kong scene');
    const compiled = [];
    let program;
    try {
      for (const [type, source] of [[gl.VERTEX_SHADER, style.vertex || VERTEX], [gl.FRAGMENT_SHADER, style.fragment || FRAGMENT]]) {
        const shader = gl.createShader(type); compiled.push(shader);
        gl.shaderSource(shader, source); gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'Scene shader compilation failed');
      }
      program = gl.createProgram(); for (const shader of compiled) gl.attachShader(program, shader);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'Scene shader linking failed');
    } catch (error) { if (program) gl.deleteProgram(program); throw error; }
    finally { for (const shader of compiled) gl.deleteShader(shader); }
    let scene;
    try { scene = (style.build || buildScene)(geography); }
    catch (error) { gl.deleteProgram(program); throw error; }
    const buffers = [];
    const attributes = [['aPosition',3,0],['aNormal',3,3],['aColor',4,6],['aUV',2,10],['aSurface',2,12]]
      .map(([name,size,offset]) => ({ location: gl.getAttribLocation(program,name), size, offset }));
    const uniforms = Object.fromEntries(['uViewProjection','uEye','uSun','uFog','uDaylight','uCloud','uRain','uTime','uSelected', ...(style.uniforms || [])]
      .map(name => [name, gl.getUniformLocation(program,name)]));
    for (const batch of scene.batches) {
      const vertex = gl.createBuffer(), index = gl.createBuffer(); buffers.push({ vertex, index, kind: batch.kind, count: batch.indices.length });
      gl.bindBuffer(gl.ARRAY_BUFFER,vertex); gl.bufferData(gl.ARRAY_BUFFER,batch.vertices,gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,batch.indices,gl.STATIC_DRAW);
    }
    let selected = null, disposed = false;
    const size = () => [Math.max(1,canvas.clientWidth || canvas.width || 1),Math.max(1,canvas.clientHeight || canvas.height || 1)];
    function render(camera, environment = {}) {
      if (disposed) return;
      const [width,height] = size(), ratio = Math.min(1.75,globalThis.devicePixelRatio || 1,Math.sqrt((style.pixelBudget || 1800000)/(width*height)));
      const pixelWidth = Math.max(1,Math.round(width*ratio)), pixelHeight = Math.max(1,Math.round(height*ratio));
      if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
      gl.viewport(0,0,pixelWidth,pixelHeight); gl.useProgram(program);
      const daylight = finite(environment.daylight) ? clamp(environment.daylight,0,1) : 1;
      const cloud = finite(environment.cloud) ? clamp(environment.cloud,0,1) : 0.5;
      const rain = environment.rain ? 1 : 0, twilight = finite(environment.twilight) ? environment.twilight : 0;
      const fog = style.sky ? style.sky(environment) :
        [0.055+daylight*0.61+twilight*0.12,0.105+daylight*0.61+twilight*0.045,0.14+daylight*0.60];
      const {eye,viewProjection} = matrices(camera,width/height);
      gl.clearColor(...fog,1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);
      gl.uniformMatrix4fv(uniforms.uViewProjection,false,viewProjection);
      gl.uniform3fv(uniforms.uEye,eye); gl.uniform3fv(uniforms.uSun,environment.sun || [-0.7,0.5,0.5]);
      gl.uniform3fv(uniforms.uFog,fog); gl.uniform1f(uniforms.uDaylight,daylight); gl.uniform1f(uniforms.uCloud,cloud);
      // Only a water ripple uses time*0.5. Reduce its exact phase before upload
      // so older mediump-only fragment units never receive a 67,200 s value.
      gl.uniform1f(uniforms.uRain,rain); gl.uniform1f(uniforms.uTime,finite(environment.time) ? environment.time % (4*Math.PI) : 0);
      gl.uniform4fv(uniforms.uSelected,selected ? [...selected.groundPosition,Math.max(14,Math.min(36,selected.focusDistance/14))] : [0,0,0,0]);
      if (style.prepare) style.prepare(gl, uniforms, environment);
      for (const buffer of buffers) {
        if (buffer.kind === 'beacon' && !selected) continue;
        if (buffer.kind === 'beacon' || buffer.kind === 'annotation') { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); }
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer.vertex); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffer.index);
        for (const attribute of attributes) {
          if (attribute.location < 0) continue;
          gl.enableVertexAttribArray(attribute.location); gl.vertexAttribPointer(attribute.location,attribute.size,gl.FLOAT,false,STRIDE*4,attribute.offset*4);
        }
        gl.drawElements(gl.TRIANGLES,buffer.count,gl.UNSIGNED_SHORT,0);
      }
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
    function project(camera, point) {
      if (typeof point === 'string') point = scene.pois.find(p => p.id === point)?.position;
      if (!Array.isArray(point) || point.length < 3 || !point.every(finite)) return {x:0,y:0,visible:false};
      return projectPoint(camera,point,...size());
    }
    function scale(camera, metres = 100) {
      if (!finite(metres) || metres <= 0) return 0;
      const a = project(camera,camera.target), b = project(camera,[camera.target[0]+Math.cos(camera.yaw)*metres,
        camera.target[1],camera.target[2]-Math.sin(camera.yaw)*metres]);
      return Math.hypot(b.x-a.x,b.y-a.y);
    }
    function setSelected(id) { selected = scene.pois.find(p => p.id === id) || null; return !!selected; }
    function dispose() {
      if (disposed) return; disposed = true;
      for (const buffer of buffers) { gl.deleteBuffer(buffer.vertex); gl.deleteBuffer(buffer.index); }
      gl.deleteProgram(program);
    }
    return {scene,render,project,scale,setSelected,dispose};
  }

  const api = { SURFACE, BATCH_LIMIT, FOV, VERTEX, FRAGMENT, cleanRing, ringArea, triangulate, pointInRing,
    Batches, triangle, sourceTerrain, lineRibbon, buildScene,createCamera,reset,orbit,zoom,pan,focus,follow,matrices,projectPoint,createRenderer };
  if (node) module.exports = api;
  else (globalThis.Nightline ||= {}).hkScene = api;
})();

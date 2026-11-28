(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./math"), require("./noise"), require("./eastdam"));
  else root.FieldAtlas.eastdamMeshes = factory(root.FieldAtlas.math, root.FieldAtlas.noise, root.FieldAtlas.eastdam);
})(globalThis, function (M, N, E) {
  "use strict";

  // Original low-poly structures, in the existing position/normal/RGB format.
  // Models convey documented shapes and relationships, not surveyed engineering
  // detail. Dolosse below are a representative subset of the roughly 7,000 units.
  const STRIDE = 9;
  const C = {
    road: [0.39, 0.40, 0.37], path: [0.69, 0.65, 0.52], line: [0.90, 0.82, 0.45],
    concrete: [0.66, 0.67, 0.62], concreteLight: [0.78, 0.79, 0.72], metal: [0.29, 0.35, 0.31],
    tuff: [0.70, 0.59, 0.43], tuffLight: [0.83, 0.72, 0.54], dyke: [0.28, 0.30, 0.28],
    blue: [0.12, 0.43, 0.65], board: [0.51, 0.36, 0.22], green: [0.15, 0.36, 0.28],
    ivory: [0.90, 0.88, 0.72], cave: [0.065, 0.075, 0.065]
  };
  const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const inBounds = (x, z, inset = 0) => Math.abs(x) <= E.HALF - inset && Math.abs(z) <= E.HALF - inset;
  function writer() {
    const data = [];
    function face(a, b, c, color) {
      const raw = M.cross(M.subtract(b, a), M.subtract(c, a)), length = Math.hypot(...raw);
      if (length < 1e-9) return;
      const n = raw.map(v => v / length);
      for (const p of [a, b, c]) data.push(...p, ...n, ...color);
    }
    function quad(a, b, c, d, color) { face(a, b, c, color); face(a, c, d, color); }
    function box(center, half, basis, color) {
      const vertices = [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]]
        .map(sign => center.map((v, axis) => v + sign.reduce((total, s, i) => total + s * half[i] * basis[i][axis], 0)));
      for (const f of [[0,3,2,1],[4,5,6,7],[0,1,5,4],[3,7,6,2],[0,4,7,3],[1,2,6,5]])
        quad(vertices[f[0]], vertices[f[1]], vertices[f[2]], vertices[f[3]], color);
    }
    function beam(a, b, width, depth, color) {
      const delta = M.subtract(b, a), length = Math.hypot(...delta);
      if (length < 1e-8) return;
      const along = delta.map(v => v / length), reference = Math.abs(along[1]) > 0.96 ? [0,0,1] : [0,1,0];
      const right = M.normalize(M.cross(along, reference)), up = M.cross(right, along);
      box(a.map((v, i) => (v + b[i]) / 2), [width / 2, length / 2, depth / 2], [right, along, up], color);
    }
    return { face, quad, box, beam, finish: () => new Float32Array(data) };
  }
  function rotate(x, y, z) {
    const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
    function transform(v) {
      const p = [v[0], v[1] * cx - v[2] * sx, v[1] * sx + v[2] * cx];
      const q = [p[0] * cy + p[2] * sy, p[1], -p[0] * sy + p[2] * cy];
      return [q[0] * cz - q[1] * sz, q[0] * sz + q[1] * cz, q[2]];
    }
    return axes.map(transform);
  }
  function local(center, basis, p) {
    return center.map((v, axis) => v + p.reduce((sum, value, i) => sum + value * basis[i][axis], 0));
  }
  function dolos(out, center, scale, rotation, color, closeUp = false) {
    const orient = rotate(...rotation), point = p => local(center, orient, p.map(v => v * scale));
    // Two crossbars perpendicular to one another, connected by a central shank.
    if (closeUp) {
      // Chamfers catch the changing side light on the painted memorial. The
      // hundreds of smaller offshore bars keep their inexpensive box geometry.
      function bar(axis, middleY, length, width) {
        const cut = width * 0.74;
        const outline = [[-cut,-width],[cut,-width],[width,-cut],[width,cut],[cut,width],[-cut,width],[-width,cut],[-width,-cut]];
        const ends = [-length, length].map(along => outline.map(([u, v]) => {
          const p = [0, middleY, 0];
          p[axis] += along; p[(axis + 1) % 3] += u; p[(axis + 2) % 3] += v;
          return point(p);
        }));
        const [a, b] = ends;
        for (let i = 0; i < a.length; i++) {
          const j = (i + 1) % a.length;
          out.quad(a[i], a[j], b[j], b[i], color);
        }
        for (let i = 1; i < a.length - 1; i++) {
          out.face(a[0], a[i + 1], a[i], color);
          out.face(b[0], b[i], b[i + 1], color);
        }
      }
      bar(1, 0, 1.85, 0.52); bar(0, 1.62, 2.05, 0.55); bar(2, -1.62, 2.05, 0.55);
      return;
    }
    out.box(center, [0.52 * scale, 1.85 * scale, 0.52 * scale], orient, color);
    out.box(point([0, 1.62, 0]), [2.05 * scale, 0.55 * scale, 0.55 * scale], orient, color);
    out.box(point([0, -1.62, 0]), [0.55 * scale, 0.55 * scale, 2.05 * scale], orient, color);
  }
  function tangent(points, index) {
    const a = points[Math.max(0, index - 1)], b = points[Math.min(points.length - 1, index + 1)];
    const dx = b[0] - a[0], dz = b[2] - a[2], length = Math.hypot(dx, dz) || 1;
    return [dx / length, dz / length];
  }
  function atSide(p, direction, distance) { return [p[0] - direction[1] * distance, p[1], p[2] + direction[0] * distance]; }

  function roads(out, world, grid) {
    const raise = (x, z, amount = 0.18) => grid.surfaceAt(M.clamp(x, -E.HALF, E.HALF), M.clamp(z, -E.HALF, E.HALF)) + amount;
    for (const road of world.site.roads) {
      if (road.name === "boardwalk") continue;
      const points = E.resample(road.points, 1.6), half = road.width / 2 - 0.1;
      let previous;
      for (let i = 0; i < points.length; i++) {
        const p = points[i], d = tangent(points, i);
        const row = [-half, 0, half].map(side => {
          const q = atSide(p, d, side);
          q[0] = M.clamp(q[0], -E.HALF, E.HALF); q[2] = M.clamp(q[2], -E.HALF, E.HALF);
          q[1] = raise(q[0], q[2]); return q;
        });
        if (previous) for (let j = 0; j < 2; j++) out.quad(previous[j], previous[j + 1], row[j + 1], row[j], road.name === "crest" ? C.road : C.path);
        if (road.name === "crest" && i % 7 < 4 && previous) {
          const a = previous[1], b = row[1], ad = atSide(a, d, -0.065), bd = atSide(b, d, -0.065);
          const ac = atSide(a, d, 0.065), bc = atSide(b, d, 0.065);
          for (const v of [ad, bd, ac, bc]) v[1] += 0.045;
          out.quad(ad, ac, bc, bd, C.line);
        }
        previous = row;
      }
    }
    // The reservoir-side parapet and evenly spaced posts make the crest legible.
    const crest = E.resample(world.site.crest, 4.5);
    let previous;
    for (let i = 0; i < crest.length; i++) {
      const p = atSide(crest[i], tangent(crest, i), -5.25);
      if (!inBounds(p[0], p[2], 0.7)) { previous = null; continue; }
      p[1] = raise(p[0], p[2], 0.66);
      out.box(p, [0.34, 0.72, 0.34], axes, C.concreteLight);
      if (previous) {
        out.beam([previous[0], previous[1] + 0.49, previous[2]], [p[0], p[1] + 0.49, p[2]], 0.28, 0.30, C.concrete);
        out.beam([previous[0], previous[1] - 0.05, previous[2]], [p[0], p[1] - 0.05, p[2]], 0.20, 0.25, C.concrete);
      }
      previous = p;
    }
  }

  function hexColumn(out, center, radius, height, phase, bend, tint) {
    const rings = [], levels = bend ? [0,0.14,0.31,0.52,0.73,0.88,1] : [0,1];
    for (const t of levels) {
      const curve = bend ? Math.sin(t * M.TAU - 0.7) * 1.8 - Math.sin(-0.7) * 1.8 : 0;
      const lean = height * 0.11 * t;
      rings.push(Array.from({ length: 6 }, (_, i) => {
        const angle = phase + i * M.TAU / 6;
        return [center[0] + radius * Math.cos(angle) + lean + curve, center[1] + height * t,
          center[2] + radius * Math.sin(angle) - height * 0.027 * t];
      }));
    }
    for (let layer = 0; layer < rings.length - 1; layer++) {
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6;
        const color = M.mixColor(C.tuff, C.tuffLight, M.clamp(tint + layer * 0.022, 0, 1));
        out.quad(rings[layer][i], rings[layer + 1][i], rings[layer + 1][j], rings[layer][j], color);
      }
    }
    const top = rings[rings.length - 1], bottom = rings[0];
    for (let i = 1; i < 5; i++) {
      out.face(top[0], top[i + 1], top[i], C.tuffLight);
      out.face(bottom[0], bottom[i], bottom[i + 1], C.tuff);
    }
  }
  function columns(out, world) {
    const rng = N.random(E.GEOGRAPHY ^ 0x52a89d), foot = E.resample(world.site.columnFoot.slice().reverse(), 1.9);
    for (let i = 0; i < foot.length; i++) {
      const p = foot[i];
      if (p[0] < -10 || p[0] > 237) continue;
      const d = tangent(foot, i), center = atSide(p, d, -2.65);
      const upper = E.nearest(world.site.descent, center[0], center[2]);
      const height = M.clamp(upper.point[1] - p[1] - 0.4, 3.5, 30) * (0.93 + rng() * 0.07);
      const radius = 0.65 + rng() * 0.47; // diameter 1.3–2.24 m; within published local range.
      center[1] = p[1] - 0.25;
      const bend = Math.abs(center[0] - world.site.sColumns[0]) < 25;
      hexColumn(out, center, radius, height, 0.1 + rng() * 0.12, bend, rng() * 0.65);
      // Broken lower pillars show recognisable hexagonal caps at path level.
      if (i % 8 === 3) {
        const fragment = atSide(p, d, -1.9); fragment[1] = p[1] + 0.12;
        hexColumn(out, fragment, radius * 0.78, 1.0 + rng() * 1.6, 0.1, false, 0.5);
      }
    }
    const s = world.site.sColumns;
    // A dark, oblique intrusive dyke through the S-shaped tuff display.
    out.beam([s[0] - 9, s[1] + 1, s[2] - 2.0], [s[0] + 5, s[1] + 26, s[2] - 3.4], 0.85, 0.38, C.dyke);
    out.beam([s[0] + 5, s[1] + 26, s[2] - 3.4], [s[0] + 10, s[1] + 30, s[2] - 3.6], 0.75, 0.38, C.dyke);
  }

  function breakwater(out, world) {
    const line = E.resample(world.site.cofferdam, 5.5), rng = N.random(E.GEOGRAPHY ^ 0x21d7ef);
    let previous;
    for (let i = 0; i < line.length; i++) {
      const p = line[i], d = tangent(line, i);
      if (!inBounds(p[0], p[2], 2.2)) { previous = null; continue; }
      const y = world.heightAt(p[0], p[2]);
      const post = [p[0], y + 1.0, p[2]];
      out.box(post, [0.85, 1.0, 0.85], rotate(0, Math.atan2(d[0], d[1]), 0), C.concreteLight);
      if (previous) out.beam(previous, [p[0], y + 0.35, p[2]], 2.1, 0.72, C.concrete);
      previous = [p[0], y + 0.35, p[2]];
      // Seaward is the left side of this NE-to-SW cofferdam centreline.
      for (let row = 0; row < 4; row++) {
        const q = atSide(p, d, -(6.3 + row * 4.0 + (rng() - 0.5) * 1.5));
        q[0] += d[0] * (rng() - 0.5) * 3.0; q[2] += d[1] * (rng() - 0.5) * 3.0;
        if (!inBounds(q[0], q[2], 3.5)) continue;
        q[1] = Math.max(0.1, world.heightAt(q[0], q[2])) + 1.3 + rng() * 0.8;
        const color = C.concrete.map(v => v * (0.87 + rng() * 0.22));
        dolos(out, q, 0.86 + rng() * 0.19, [0.55 + rng() * 1.1, rng() * M.TAU, rng() * 0.7], color);
      }
    }
  }
  function monuments(out, world, grid) {
    const p = world.site.memorial, y = grid.surfaceAt(p[0], p[2]);
    out.box([p[0], y + 0.25, p[2]], [3.5, 0.28, 3.5], axes, C.concrete);
    dolos(out, [p[0], y + 3.0, p[2]], 1.22, [0, 0.48, 0], C.blue, true);
    // The dark plaque remains a plain geometry panel; accessible bilingual names
    // are rendered by the host page rather than baked as tiny unreadable lettering.
    out.box([p[0], y + 0.85, p[2] + 3.3], [1.0, 0.53, 0.12], axes, C.dyke);
    const q = world.site.monument, gy = grid.surfaceAt(q[0], q[2]);
    out.box([q[0], gy + 0.2, q[2]], [3.7, 0.25, 2.6], axes, C.concrete);
    for (let i = 0; i < 3; i++) hexColumn(out, [q[0] - 1.65 + i * 1.65, gy + 0.4, q[2]], 0.95, [3.2, 4.7, 3.9][i], 0.2, false, 0.6);
    out.box([q[0], gy + 1.25, q[2] + 1.45], [2.7, 0.65, 0.12], axes, C.dyke);
  }
  function signs(out, world, grid) {
    const points = [world.site.crest[3], world.site.descent[7], world.site.columnFoot[12], world.site.damToe[2]];
    for (const p of points) {
      const q = [p[0] + 2.0, 0, p[2] + 1.5]; q[1] = grid.surfaceAt(q[0], q[2]);
      for (const dx of [-0.66, 0.66]) out.box([q[0] + dx, q[1] + 1.1, q[2]], [0.065, 1.1, 0.065], axes, C.metal);
      out.box([q[0], q[1] + 1.9, q[2]], [1.0, 0.54, 0.09], axes, C.green);
      out.box([q[0], q[1] + 1.9, q[2] + 0.10], [0.85, 0.38, 0.02], axes, C.ivory);
      // A simple bilingual sign hierarchy: two ruled rows; actual text is the overlay.
      out.box([q[0] - 0.04, q[1] + 2.04, q[2] + 0.13], [0.67, 0.035, 0.015], axes, C.green);
      out.box([q[0] - 0.19, q[1] + 1.83, q[2] + 0.13], [0.52, 0.023, 0.015], axes, C.green);
    }
  }
  function caveAndBoardwalk(out, world, grid) {
    const points = E.resample(world.site.boardwalk, 0.75);
    let left, right;
    for (let i = 0; i < points.length; i++) {
      const p = points[i], d = tangent(points, i), a = atSide(p, d, -1.12), b = atSide(p, d, 1.12);
      const deck = Math.max(p[1] + 0.28, grid.surfaceAt(a[0], a[2]) + 0.22,
        grid.surfaceAt(b[0], b[2]) + 0.22, grid.surfaceAt(p[0], p[2]) + 0.22);
      a[1] = deck; b[1] = deck;
      out.beam(a, b, 0.63, 0.17, i % 3 ? C.board : C.board.map(v => v * 1.13));
      if (i % 4 === 0 || i === points.length - 1) {
        const al = [a[0], a[1] + 1.08, a[2]], br = [b[0], b[1] + 1.08, b[2]];
        out.beam(a, al, 0.07, 0.07, C.metal); out.beam(b, br, 0.07, 0.07, C.metal);
        if (left) { out.beam(left, al, 0.075, 0.075, C.metal); out.beam(right, br, 0.075, 0.075, C.metal); }
        left = al; right = br;
      }
    }
    const center = world.site.cave, forward = world.site.caveDirection;
    const across = [forward[2], 0, -forward[0]], point = (x, y, depth = 0) =>
      [center[0] + across[0] * x + forward[0] * depth, center[1] + y, center[2] + across[2] * x + forward[2] * depth];
    // An uneven fracture outline reads as an eroded natural opening, rather
    // than a circular built arch or a row of alternating masonry keystones.
    const innerOutline = [[-3.9,0],[-3.7,3.0],[-3.1,5.3],[-2.8,7.0],[-2.2,8.1],[-1.1,8.8],
      [0.2,9.6],[1.4,9.0],[2.3,8.3],[3.0,6.9],[3.4,4.1],[3.9,0]];
    const outerOutline = [[-5.7,-0.3],[-6.1,3.7],[-5.5,6.2],[-4.6,9.4],[-3.4,10.7],[-1.9,11.8],
      [0.4,12.6],[2.6,12.1],[4.1,10.3],[5.5,8.1],[5.8,4.9],[5.7,-0.3]];
    const inner = innerOutline.map(p => point(p[0], p[1]));
    const outer = outerOutline.map((p, i) => point(p[0], p[1], 0.30 + Math.sin(i * 1.8) * 0.24));
    // A short dark recess gives the illustrated mouth a shaded rock lip.
    const recess = innerOutline.map(([x,y], i) => point(x * 0.78, 0.3 + y * 0.81, 2.2 + 0.35 * Math.sin(i)));
    const darkCenter = point(0, 4.4, 2.7);
    for (let i = 0; i < inner.length; i++) {
      const j = (i + 1) % inner.length;
      out.face(darkCenter, recess[j], recess[i], C.cave);
      out.face(darkCenter, recess[i], recess[j], C.cave);
      const innerRock = M.mixColor(C.cave, C.tuff, 0.20 + 0.09 * Math.cos(i * 0.73));
      out.quad(inner[i], inner[j], recess[j], recess[i], innerRock);
      out.quad(recess[i], recess[j], inner[j], inner[i], innerRock);
      if (j) {
        const color = C.tuff.map(v => v * (0.98 + Math.sin(i * 1.17) * 0.035));
        out.quad(inner[i], outer[i], outer[j], inner[j], color);
        out.quad(inner[j], outer[j], outer[i], inner[i], color);
        const behindA = outer[i].map((v, axis) => v + forward[axis] * 10);
        const behindB = outer[j].map((v, axis) => v + forward[axis] * 10);
        out.quad(outer[i], behindA, behindB, outer[j], C.tuff);
        out.quad(outer[j], behindB, behindA, outer[i], C.tuff);
      }
    }
  }

  function build(world, grid) {
    if (!world || world.id !== "eastdam" || !world.site) return new Float32Array(0);
    const out = writer();
    roads(out, world, grid); columns(out, world); breakwater(out, world); monuments(out, world, grid);
    signs(out, world, grid); caveAndBoardwalk(out, world, grid);
    return out.finish();
  }
  return { STRIDE, build };
});

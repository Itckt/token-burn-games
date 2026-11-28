(function (root) {
  "use strict";
  const common = typeof module === "object" && module.exports;
  const world = common ? require("./harbour-world.js") : root.Isobar.harbourWorld;
  const math = common ? require("./math.js") : root.Isobar.math;
  const sand = [.87, .78, .64], ivory = [.96, .91, .76], dark = [.12, .21, .24];
  const jade = [.13, .43, .38], orange = [.98, .47, .18], glass = [.18, .36, .42];
  const palette = [sand, [.63,.73,.75], [.77,.67,.62], [.69,.74,.68], [.59,.69,.74], [.83,.79,.68], [.53,.65,.68]];
  const up = [0, 1, 0];
  const stride = 10; // position, face normal, albedo, material

  class Mesh {
    constructor() { this.data = []; }
    tri(a, b, c, color, material = 0, normal) {
      const n = normal || math.normalize(math.cross(b.map((v, i) => v - a[i]), c.map((v, i) => v - a[i])));
      for (const p of [a, b, c]) this.data.push(...p, ...n, ...color, material);
    }
    quad(a, b, c, d, color, mat = 0, n) {
      this.tri(a, b, c, color, mat, n); this.tri(a, c, d, color, mat, n);
    }
    solid(loops, bottom, top, color, mat = 0, cuts = []) {
      const height = typeof top === "number" ? () => top : top;
      const cap = (p, y) => [p[0], y, p[1]];
      for (const [index, loop] of loops.entries()) {
        const signed = loop.reduce((sum, p, i) => {
          const q = loop[(i + 1) % loop.length];
          return sum + p[0] * q[1] - q[0] * p[1];
        }, 0);
        const sign = (index === 0 ? 1 : -1) * Math.sign(signed);
        if (typeof top === "number" && top <= bottom) continue;
        let a = loop[loop.length - 1];
        for (const b of loop) {
          const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
          if (length > 1e-6) {
            const normal = [sign * dz / length, 0, -sign * dx / length];
            const ts = cuts.filter(z => z > Math.min(a[1], b[1]) && z < Math.max(a[1], b[1])).map(z => (z - a[1]) / dz).sort((i, j) => i - j);
            let from = a;
            for (const t of [...ts, 1]) {
              const to = [a[0] + t * dx, a[1] + t * dz];
              this.quad(cap(from, bottom), cap(from, height(from)), cap(to, height(to)), cap(to, bottom), color, mat, normal);
              from = to;
            }
          }
          a = b;
        }
      }
      world.tessellate(loops, (a, b, c) => this.tri(cap(a, height(a)), cap(b, height(b)), cap(c, height(c)), color, 0,
        typeof top === "number" ? up : undefined), cuts);
    }
    block(x, z, width, length, base, top, color, material = 0) {
      this.solid([[[x-width/2,z-length/2],[x+width/2,z-length/2],[x+width/2,z+length/2],[x-width/2,z+length/2]]],
        base, top, color, material);
    }
    ribbon(a, b, width, y, color) {
      const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
      if (length < .05) return;
      const x = dz * width / (2 * length), z = -dx * width / (2 * length);
      this.quad([a[0]+x,y,a[1]+z], [a[0]-x,y,a[1]-z], [b[0]-x,y,b[1]-z], [b[0]+x,y,b[1]+z], color, 0, up);
    }
    finish() { return new Float32Array(this.data); }
  }

  function dome(mesh, loop, box, eaves, top) {
    const cx = (box[0] + box[2]) / 2, cz = (box[1] + box[3]) / 2;
    let lower = loop.map(p => [p[0], eaves, p[1]]);
    for (let band = 1; band <= 7; band++) {
      const angle = band / 7 * Math.PI / 2;
      const upper = loop.map(p => [cx + (p[0] - cx) * Math.cos(angle), eaves + (top - eaves) * Math.sin(angle), cz + (p[1] - cz) * Math.cos(angle)]);
      for (let i = 0; i < loop.length; i++) {
        const j = (i + 1) % loop.length;
        const outward = math.normalize([(lower[i][0] + lower[j][0] - cx * 2) / (box[2] - box[0]), Math.sin(angle), (lower[i][2] + lower[j][2] - cz * 2) / (box[3] - box[1])]);
        mesh.quad(lower[i], upper[i], upper[j], lower[j], ivory, 0, outward);
      }
      lower = upper;
    }
  }

  function city(data) {
    const mesh = new Mesh();
    for (const loops of data.land) mesh.solid(loops, -.8, world.quay, [.42,.51,.45]);
    function addBuilding(b) {
      const { base, top, rings, box } = b;
      if (!Number.isFinite(base) || !Number.isFinite(top) || top <= base) {
        mesh.solid(rings, 3.02, 3.02, [.63,.66,.59]); return;
      }
      if (b.id === 250731) {
        mesh.solid(rings, base, top - 5.8, [.75,.38,.29], 4);
        mesh.solid(rings, top - 6.2, top - 5.2, ivory);
        dome(mesh, rings[0], box, top - 5.2, top - .9);
        mesh.block(0, 0, .28, .28, top - 1.1, top, ivory);
      } else if (b.id === 211257) {
        const span = box[3] - box[1];
        const roof = p => base + (top-base) * (.43 + .57 * ((p[1] - box[1]) / span * 2 - 1) ** 2);
        mesh.solid(rings, base, roof, [.94,.73,.62], 0, [1,2,3,4,5].map(i => box[1] + span*i/6));
      } else if (b.id === 251461) {
        mesh.solid(rings, base, base + 2, ivory); dome(mesh, rings[0], box, base + 2, top);
      } else {
        const pier = b.id === 209595;
        const color = pier ? [.62,.74,.62] : b.id === 193159 ? [.60,.70,.72] : palette[b.id % palette.length];
        mesh.solid(rings, base, top, color, top - base >= 7 && !pier ? 1 : 0);
      }
    }
    // Only the first few rows of the waterfront are visible in the water.
    // Their reflections share the city VBO and use a shorter draw range.
    const waterfront = b => b.box[3] > -320 && b.box[2] > -480 && b.box[0] < 770;
    for (const b of data.buildings) if (waterfront(b)) addBuilding(b);
    const reflectionCount = mesh.data.length / stride;
    for (const b of data.buildings) if (!waterfront(b)) addBuilding(b);
    for (const road of data.roads) {
      const major = road.kind === "Main Road";
      const width = major ? 8.8 : 5.2;
      for (let i = 1; i < road.points.length; i++) {
        const a = road.points[i-1], b = road.points[i];
        mesh.ribbon(a, b, width, world.quay + .22, [.27,.34,.34]);
        if (major) mesh.ribbon(a, b, .52, world.quay + .32, [.84,.72,.49]);
      }
    }
    return { vertices: mesh.finish(), reflectionCount };
  }

  // The two vessels share a tapered hull profile. The survey launch has an
  // orange wheelhouse. The moored passenger ferry has two cream decks.
  function vessel(ferry) {
    const m = new Mesh(), w = ferry ? 4.3 : 2.55, l = ferry ? 18.5 : 7.9;
    const rim = [[0,-l],[w*.67,-l*.82],[w,-l*.53],[w,l*.62],[w*.73,l*.93],[0,l],[-w*.73,l*.93],[-w,l*.62],[-w,-l*.53],[-w*.67,-l*.82]];
    const deck = ferry ? 2.8 : 1.45;
    m.solid([rim], -.5, deck, ferry ? jade : [.14,.29,.34]);
    m.solid([rim], deck - .3, deck - .13, ferry ? ivory : orange);
    m.block(0, .4, w*1.86, l*1.29, deck, deck+.22, [.74,.56,.38]);
    if (ferry) {
      m.block(0,.4,w*1.68,l*1.46,deck+.22,deck+1.1,ivory);
      m.block(0,.4,w*1.61,l*1.43,deck+1.1,deck+2.45,glass);
      m.block(0,.4,w*1.91,l*1.51,deck+2.45,deck+3.0,jade);
      m.block(0,.4,w*1.66,l*1.39,deck+3,deck+4.6,glass);
      for (let z = -11; z <= 12; z += 2.3) for (const x of [-3.56,3.56]) m.block(x,z,.18,.18,deck+.4,deck+4.65,ivory);
      m.block(0,.4,w*1.83,l*1.47,deck+4.6,deck+5.05,ivory);
      m.block(0,2,1.85,2.65,deck+5.05,deck+7.3,jade);
      m.block(0,2,1.88,2.68,deck+7.3,deck+7.65,dark);
    } else {
      m.block(0,-.65,3.68,5.55,deck+.22,2.6,orange);
      m.block(0,-.58,3.44,5.02,2.6,3.92,glass);
      for (const z of [-3,-.8,1.86]) m.block(0,z,3.51,.15,2.58,3.97,ivory);
      m.block(0,-.55,4.0,5.64,3.92,4.23,ivory);
      m.block(0,-.6,.19,.2,4.22,6.15,dark);
      m.block(0,-.6,1.85,.14,5.66,5.8,ivory);
      m.block(0,-.6,.32,.3,5.95,6.29,orange);
      for (const x of [-1.9,1.9]) {
        m.block(x,3.7,.15,4.8,2.36,2.48,ivory);
        for (const z of [2.4,4.0,5.65]) m.block(x,z,.12,.12,deck+.18,2.4,ivory);
      }
      m.block(0,3.9,2.05,1.2,deck+.21,2.15,orange);
    }
    return m.finish();
  }

  function buoy() {
    const m = new Mesh(), circle = r => Array.from({length: 12}, (_,i) => [r*Math.cos(i*Math.PI/6),r*Math.sin(i*Math.PI/6)]);
    m.solid([circle(1.9)], -.3, .85, orange, 5);
    m.solid([circle(1.06)], .85, 1.5, dark);
    m.solid([circle(.38)], 1.5, 3.15, ivory);
    m.solid([circle(.39)], 2.15, 2.76, orange, 5);
    m.solid([circle(.27)], 3.15, 5.1, dark);
    m.tri([0,5.12,0],[0,3.95,0],[2.35,4.8,.26],orange,5,[0,0,1]);
    return m.finish();
  }

  function water() {
    const m = new Mesh();
    m.quad([-4500,0,-3200],[4500,0,-3200],[4500,0,3200],[-4500,0,3200],jade,2,up);
    return m.finish();
  }
  const api = { city, vessel, buoy, water, stride };
  if (common) module.exports = api;
  else (root.Isobar ||= {}).harbourMesh = api;
})(globalThis);

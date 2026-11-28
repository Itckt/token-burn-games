(function (root, factory) {
  const common = typeof module === 'object' && module.exports;
  const api = factory(common ? require('./place') : root.Rift.place, common ? require('./environment') : root.Rift.environment);
  if (common) module.exports = api;
  else root.Rift.districtLight = api;
})(globalThis, function (Place, Environment) {
  'use strict';

  // One texel covers about 2.4 m in the district. Each colour channel holds
  // the union of the ground shadows for one of the three offline sky presets.
  const SIZE = 256, box = Place.bounds;
  const uv = [1/(box.maxX-box.minX), 1/(box.maxZ-box.minZ)];
  uv.push(-box.minX*uv[0], -box.minZ*uv[1]);
  function fill(mask, polygon, channel) {
    const rows = polygon.map(p => p[1]);
    const y0 = Math.max(0, Math.ceil(Math.min(...rows)-.5));
    const y1 = Math.min(SIZE, Math.ceil(Math.max(...rows)-.5));
    for (let y = y0; y < y1; y++) {
      const scan = y+.5, cuts = [];
      for (let i = 0; i < polygon.length; i++) {
        const a = polygon[i], b = polygon[(i+1)%polygon.length];
        if ((a[1] > scan) !== (b[1] > scan)) cuts.push(a[0] + (scan-a[1])*(b[0]-a[0])/(b[1]-a[1]));
      }
      cuts.sort((a,b) => a-b);
      for (let i = 1; i < cuts.length; i += 2) {
        const start = Math.max(0, Math.ceil(cuts[i-1]-.5)), end = Math.min(SIZE, Math.ceil(cuts[i]-.5));
        for (let x = start; x < end; x++) mask[(y*SIZE+x)*4+channel] = 255;
      }
    }
  }
  function bake(buildings = Place.BUILDINGS) {
    const pixels = new Uint8Array(SIZE*SIZE*4);
    Environment.PRESETS.forEach((preset, channel) => {
      const {sun} = Environment.visual(preset.id);
      if (sun[1] <= 0) return;
      for (const {outline, height} of buildings) {
        const dx = -sun[0]/sun[1]*height*SIZE*uv[0], dz = -sun[2]/sun[1]*height*SIZE*uv[1];
        const base = outline.map(([x,z]) => [(x*uv[0]+uv[2])*SIZE, (z*uv[1]+uv[3])*SIZE]);
        const roof = base.map(([x,z]) => [x+dx,z+dz]);
        fill(pixels, roof, channel);
        for (let i=0; i<base.length; i++) {
          const j = (i+1)%base.length;
          fill(pixels, [base[i],base[j],roof[j],roof[i]], channel);
        }
      }
    });
    return pixels;
  }
  return {SIZE, uv, bake};
});

(function (root, factory) {
  const common = typeof module === 'object' && module.exports;
  const api = factory(common ? require('./place') : root.Rift.place, common ? require('./math') : root.Rift.math);
  if (common) module.exports = api;
  else root.Rift.route = api;
})(globalThis, function (Place, M) {
  'use strict';

  // Parts are projected OSM polylines in travel order. Their shared endpoints
  // count once, so a distance always refers to a point on the mapped line.
  function measure(parts) {
    const path = [];
    for (const points of parts) {
      if (path.length && Place.distanceMeters(path.at(-1), points[0]) > .02) throw new Error('Disconnected route');
      for (const [x, z] of points) {
        const previous = path.at(-1);
        const length = previous ? Place.distanceMeters(previous, [x, z]) : 0;
        if (!previous || length > .01) path.push({x, z, meters:(previous?.meters || 0) + length});
      }
    }
    if (path.length < 2) throw new Error('Route needs two distinct points');
    return path;
  }
  function nearestMeters(path, point) {
    let nearest = Infinity, meters = 0;
    for (let i = 1; i < path.length; i++) {
      const a = path[i-1], b = path[i], dx = b.x-a.x, dz = b.z-a.z;
      const t = M.clamp(((point.x-a.x)*dx + (point.z-a.z)*dz) / (dx*dx + dz*dz), 0, 1);
      const gap = Math.hypot(point.x-a.x-t*dx, point.z-a.z-t*dz);
      if (gap < nearest) { nearest = gap; meters = M.lerp(a.meters, b.meters, t); }
    }
    return meters;
  }
  function at(path, distance) {
    const meters = M.clamp(distance, 0, path.at(-1).meters);
    const i = Math.max(1, path.findIndex(point => point.meters >= meters));
    const a = path[i-1], b = path[i], t = (meters-a.meters) / (b.meters-a.meters);
    return {x:M.lerp(a.x, b.x, t), z:M.lerp(a.z, b.z, t)};
  }
  return {measure, nearestMeters, at};
});

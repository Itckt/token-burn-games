(function () {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const data = node ? require('./hk-geodata.js') : Nightline.geodata;
  const DEG = Math.PI / 180;
  // WGS84 ellipsoid. For this small area, linearised meridional and prime-
  // vertical radii preserve local east/north scale without a runtime GIS library.
  const a = 6378137, f = 1 / 298.257223563, e2 = f * (2 - f);
  const latitude = data.origin[1] * DEG;
  const denominator = 1 - e2 * Math.sin(latitude) ** 2;
  const eastScale = DEG * a * Math.cos(latitude) / Math.sqrt(denominator);
  const northScale = DEG * a * (1 - e2) / Math.pow(denominator, 1.5);

  function pair(value, label) {
    if (!Array.isArray(value) || value.length < 2 || !Number.isFinite(value[0]) || !Number.isFinite(value[1])) {
      throw new TypeError(label + ' needs two finite coordinates.');
    }
  }
  function project(point) {
    pair(point, 'project');
    return [(point[0] - data.origin[0]) * eastScale, (point[1] - data.origin[1]) * northScale];
  }
  function unproject(point) {
    pair(point, 'unproject');
    return [data.origin[0] + point[0] / eastScale, data.origin[1] + point[1] / northScale];
  }
  function distance(first, second) {
    const a = project(first), b = project(second);
    return Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  function bearing(first, second) {
    const a = project(first), b = project(second);
    return (Math.atan2(b[0] - a[0], b[1] - a[1]) / DEG + 360) % 360;
  }
  function direction(first, second) {
    return ['北', '東北', '東', '東南', '南', '西南', '西', '西北'][Math.round(bearing(first, second) / 45) % 8];
  }
  function insideBounds(point) {
    pair(point, 'insideBounds');
    const [west, south, east, north] = data.bounds;
    return point[0] >= west && point[0] <= east && point[1] >= south && point[1] <= north;
  }
  function lineLength(points) {
    let total = 0;
    for (let i = 1; i < points.length; i++) total += distance(points[i - 1], points[i]);
    return total;
  }
  function routeSample(metres = 0) {
    const route = data.walkRoute;
    const at = Number.isFinite(metres) ? Math.max(0, Math.min(route.lengthMetres, metres)) : 0;
    const cumulative = route.cumulativeMetres;
    let low = 0, high = cumulative.length - 1;
    while (low + 1 < high) {
      const middle = (low + high) >> 1;
      if (cumulative[middle] <= at) low = middle;
      else high = middle;
    }
    const a = route.points[low], b = route.points[high];
    const span = cumulative[high] - cumulative[low];
    const t = span > 0 ? (at - cumulative[low]) / span : 0;
    const position = at === route.lengthMetres ? route.points.at(-1).slice() :
      [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const segment = route.segments.find(part => at >= part.startMetres && at < part.endMetres) || route.segments.at(-1);
    return { position, metres: at, progress: at / route.lengthMetres, segment };
  }
  const pois = new Map(data.pois.map(poi => [poi.id, poi]));
  const api = { data, project, unproject, distance, bearing, direction, insideBounds, lineLength, routeSample,
    getPOI: id => pois.get(id) || null,
    ROAD_SOURCES: Object.freeze(data.metadata.sources.osm.urls.slice()) };
  if (node) module.exports = api;
  else Nightline.geography = api;
})();

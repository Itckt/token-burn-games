(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./math"));
  else root.FieldAtlas.photo = factory(root.FieldAtlas.math);
})(globalThis, function (M) {
  "use strict";

  const MIN_LENS = 24, MAX_LENS = 105;
  const LEVELS = {
    walk: { exposures: Infinity, aimTolerance: 0.15, sizeTolerance: 0.32 },
    assignment: { exposures: 5, aimTolerance: 0.075, sizeTolerance: 0.15 }
  };

  // A 36 × 24 mm negative inside the WebGL view. The same rectangle drives
  // the projection, the viewfinder and the pixels copied to the contact sheet.
  function filmFrame(width, height, lens) {
    const scale = 0.78 * Math.min(width / 36, height / 24);
    const w = 36 * scale, h = 24 * scale;
    return { x: (width - w) / 2, y: (height - h) / 2, w, h,
      fov: 2 * Math.atan(height / (2 * scale * lens)) };
  }

  function buildStations(site, grid) {
    const { trail3D, data, memorial, sColumns, cave } = site;
    const { crest, damToe, boardwalk } = data.segments;
    const stops = [
      { id: "memorial", name: "藍錨紀念碑", english: "Blue Dolos Memorial",
        vertex: crest[0], fraction: 0, minute: 9 * 60 + 10,
        target: [memorial[0], grid.surfaceAt(memorial[0], memorial[2]) + 3, memorial[2]],
        height: 5.3, fill: 0.54, anchor: 0.5, startLens: 24, pan: -0.22,
        note: "壩頂嘅藍色錨形紀念碑，紀念興建萬宜水庫期間殉職嘅工人。" },
      { id: "columns", name: "S 形六角岩柱", english: "S-shaped Rock Columns",
        vertex: damToe[0] + 2, fraction: 0, minute: 14 * 60 + 35,
        target: [sColumns[0] + 1, sColumns[1] + 15, sColumns[2] - 2.8],
        height: 28, fill: 0.57, anchor: 1 / 3, startLens: 40, pan: 0.19,
        note: "約一億四千萬年前，火山物質冷卻收縮，形成東壩岩壁上嘅柱狀節理。" },
      { id: "cave", name: "木棧道海蝕洞", english: "Sea Cave",
        vertex: boardwalk[0], fraction: 0.65, minute: 16 * 60 + 35,
        target: [cave[0], cave[1] + 4.8, cave[2]],
        height: 9.6, fill: 0.62, anchor: 2 / 3, startLens: 62, pan: -0.17,
        note: "萬宜地質步道單程約 1.4 公里。木棧道盡頭可以由岸上望入海蝕洞口。" }
    ];
    return stops.map(stop => {
      const { vertex, fraction } = stop;
      const a = trail3D[vertex], b = trail3D[vertex + 1];
      const x = M.lerp(a[0], b[0], fraction), z = M.lerp(a[2], b[2], fraction);
      const eye = [x, grid.surfaceAt(x, z) + 2.4, z];
      const [dx, dy, dz] = M.subtract(stop.target, eye);
      return { ...stop, eye, metres: M.lerp(data.chainage[vertex], data.chainage[vertex + 1], fraction),
        yaw: Math.atan2(dx, -dz) + stop.pan, pitch: Math.atan2(dy, Math.hypot(dx, dz)) + 0.055 };
    });
  }

  function start(stations, level = "walk") {
    return { stations, level, index: 0, used: 0, total: 0, photos: [], phase: "aim" };
  }

  // Film coordinates run from (0,0) at the top left to (1,1) at the bottom right.
  // Project both ends of the subject so tilting the lens changes its apparent size.
  function measure(run, camera) {
    const station = run.stations[run.index], rules = LEVELS[run.level];
    const delta = M.subtract(station.target, camera.position);
    const { forward, right, up } = M.basis(M.direction(camera.yaw, camera.pitch));
    const depth = M.dot(delta, forward), half = station.height / 2;
    const side = M.dot(delta, right), vertical = M.dot(delta, up);
    const behind = depth - Math.abs(forward[1] * half) <= 0.35;
    if (behind) return { behind, u: side < 0 ? 0 : 1, v: 0.5, height: 0,
      centered: false, sized: false, ready: false, points: 0 };
    const u = 0.5 + camera.lens * side / (36 * depth);
    const v = 0.5 - camera.lens * vertical / (24 * depth);
    const projectedY = offset => (vertical + up[1] * offset) / (depth + forward[1] * offset);
    const height = (projectedY(half) - projectedY(-half)) * camera.lens / 24;
    const aimError = Math.hypot(1.5 * (u - station.anchor), v - 0.5);
    const sizeError = Math.abs(height / station.fill - 1);
    const centered = aimError <= rules.aimTolerance, sized = sizeError <= rules.sizeTolerance;
    // A closely aligned shot can earn full marks using whole-mm lens stops.
    const composition = M.clamp(1 - (aimError - 0.009) / 0.35, 0, 1);
    const scale = M.clamp(1 - (sizeError - 0.025) / 0.72, 0, 1);
    const points = Math.round(60 * composition + 40 * scale);
    return { behind, u, v, height, centered, sized, ready: centered && sized, points };
  }

  function expose(run, camera, minute) {
    if (run.phase !== "aim") return null;
    const reading = measure(run, camera), station = run.stations[run.index];
    run.used++;
    if (reading.ready) {
      run.photos.push({ id: station.id, points: reading.points, lens: Math.round(camera.lens), minute });
      run.total += reading.points;
      run.phase = run.photos.length === run.stations.length ? "complete" : "review";
    } else if (run.used >= LEVELS[run.level].exposures) {
      run.phase = "empty";
    }
    return reading;
  }

  function next(run) {
    if (run.phase !== "review") return false;
    run.index++;
    run.phase = "aim";
    return true;
  }

  return { MIN_LENS, MAX_LENS, LEVELS, filmFrame, buildStations, start, measure, expose, next };
});

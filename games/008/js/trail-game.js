(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./math"), require("./eastdam-data"), require("./eastdam"), require("./hk-sun"));
  else root.FieldAtlas.trailGame = factory(root.FieldAtlas.math, root.FieldAtlas.eastdamData, root.FieldAtlas.eastdam, root.FieldAtlas.hkSun);
})(globalThis, function (M, D, E, Sun) {
  "use strict";

  const LENGTH = D.modelHorizontalLengthMetres;
  const LEVELS = { guided: { target: 35, hintCost: 0 }, surveyor: { target: 15, hintCost: 15 } };
  const PLACES = {
    crest: { name: "東壩壩頂 · Dam crest", note: "壩頂一邊係萬宜水庫，另一邊望落消波堤。水庫滿庫參考水位係 +60.96 mHKPD。" },
    descent: { name: "折返斜路 · Switchback", note: "步道由壩頂沿岩壁落斜，喺東端折返。地圖上好近嘅上下兩段路，沿路行可以相隔幾百米。" },
    columnFoot: { name: "岩柱腳 · Column trail", note: "呢段步道沿岩壁而行。大約一億四千萬年前嘅火山物質冷卻收縮，留下成排柱狀節理。" },
    damToe: { name: "東壩壩腳 · Dam foot", note: "向海一側係消波堤。水務署記載東壩外側約有 7,000 件錨形消波塊，每件約重 25 公噸。" },
    boardwalk: { name: "木棧道 · Cave boardwalk", note: "棧道盡頭可以望向海蝕洞。由官方路線起點行到呢度，單程約 1.402 公里。" }
  };

  // All game distances are horizontal metres measured along the original line.
  function atMetres(metres) {
    const distance = M.clamp(metres, 0, LENGTH);
    let index = 1;
    while (D.chainage[index] < distance && index < D.chainage.length - 1) index++;
    const t = (distance - D.chainage[index - 1]) / (D.chainage[index] - D.chainage[index - 1]);
    return D.trail3D[index - 1].map((v, axis) => M.lerp(v, D.trail3D[index][axis], t));
  }
  function snap(x, z) {
    const { index, t } = E.nearest(D.trail3D, x, z);
    return M.lerp(D.chainage[index], D.chainage[index + 1], t);
  }
  function between(a, b) {
    const low = Math.min(a, b), high = Math.max(a, b);
    return [atMetres(low), ...D.trail3D.filter((p, i) => D.chainage[i] > low && D.chainage[i] < high), atMetres(high)];
  }
  const letters = ["A", "B", "C"];
  const names = ["步道起點", "S 形岩柱", "棧道盡頭"];
  const anchors = D.landmarks.map((p, i) => {
    const { x, z } = D.project(p.lat, p.lon);
    return { letter: letters[i], name: names[i], x, z };
  });
  function fieldBearing(x, z) {
    const range = p => Math.hypot(p.x - x, p.z - z);
    // Take a back bearing from a mapped feature with enough separation for a fix.
    const origin = anchors.filter(p => range(p) >= 55).sort((a, b) => range(a) - range(b))[0];
    const degrees = Math.atan2(x - origin.x, origin.z - z) * 180 / Math.PI;
    return { origin, degrees: M.wrap(Math.round(degrees / 15) * 15, 360) };
  }

  function start(site, grid, level, random = Math.random) {
    level = Object.hasOwn(LEVELS, level) ? level : "guided";
    const events = Sun.solarEvents(site);
    const minutes = [events.sunriseMinutes + 50, events.noonMinutes, events.sunsetMinutes - 42].map(Math.round);
    let sections = ["crest", "columnFoot", "boardwalk"];
    if (level === "surveyor") {
      const pool = Object.keys(PLACES);
      sections = minutes.map(() => pool.splice(Math.floor(random() * pool.length), 1)[0]);
    }
    const stations = sections.map((section, i) => {
      const [first, last] = D.segments[section], start = D.chainage[first], end = D.chainage[last];
      const metres = M.lerp(start, end, 0.14 + 0.72 * random());
      const [x, modelY, z] = atMetres(metres);
      const eye = [x, Math.max(modelY, grid.surfaceAt(x, z)) + 2.25, z];
      const ahead = atMetres(M.clamp(metres + (end - metres > 20 ? 45 : -45), start, end));
      ahead[1] = grid.surfaceAt(ahead[0], ahead[2]) + 1.1;
      let target = ahead;
      if (section === "boardwalk") target = [site.cave[0], site.cave[1] + 4.8, site.cave[2]];
      const [dx, dy, dz] = M.subtract(target, eye);
      return { ...PLACES[section], section, metres, eye, minute: minutes[i], bearing: fieldBearing(x, z),
        yaw: Math.atan2(dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
    });
    return { level, stations, index: 0, guess: null, hint: level === "guided", phase: "search", results: [], total: 0 };
  }
  function place(run, metres) {
    if (run.phase !== "search" || !Number.isFinite(metres)) return false;
    run.guess = M.clamp(metres, 0, LENGTH);
    return true;
  }
  function lock(run) {
    if (run.phase !== "search" || run.guess === null) return null;
    const station = run.stations[run.index], rules = LEVELS[run.level];
    const error = Math.abs(run.guess - station.metres);
    const penalty = run.hint ? rules.hintCost : 0;
    const points = Math.max(0, 100 - Math.ceil(Math.max(0, error - 5) / 2) - penalty);
    const p = atMetres(run.guess);
    const result = { error, points, hit: error <= rules.target, guess: run.guess, penalty,
      straight: Math.hypot(p[0] - station.eye[0], p[2] - station.eye[2]) };
    run.results.push(result);
    run.total += points;
    run.phase = run.index + 1 === run.stations.length ? "complete" : "review";
    return result;
  }
  function next(run) {
    if (run.phase !== "review") return false;
    run.index++;
    run.guess = null;
    run.hint = run.level === "guided";
    run.phase = "search";
    return true;
  }
  return { LENGTH, LEVELS, anchors, atMetres, snap, between, start, place, lock, next };
});

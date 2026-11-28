(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./math"), require("./terrain"), require("./survey"), require("./relay"));
  else root.FieldAtlas.expedition = factory(root.FieldAtlas.math, root.FieldAtlas.terrain, root.FieldAtlas.survey, root.FieldAtlas.relay);
})(globalThis, function (M, T, Q, R) {
  "use strict";

  const HOLD_SECONDS = 1, STAMP_RADIUS = 12, MAX_STAMP_SPEED = 3;
  const STORAGE_KEY = "field-atlas.hk-passport.v1";
  const STOPS = [
    { name: "水塘起步", note: "第一站到！放慢少少，山水先會入眼。" },
    { name: "山海回望", note: "第二枚到手。帶走自己嘅垃圾，留返風景畀下一位。" },
    { name: "獅嶺郵站", note: "三站完成！今日嘅山海，已經記低。" }
  ];

  function buildCourse(world, grid, level = T.WATER, weathering = "fresh") {
    const route = Q.buildRoute(grid, Q.inletPath(world), level);
    const relay = R.buildCourse(grid, route);
    const indices = [0, Math.floor((relay.gates.length - 1) / 2), relay.gates.length - 1];
    let gates = indices.map((index, i) => {
      const gate = relay.gates[index];
      return { ...gate, center: gate.center.slice(), normal: gate.normal.slice(), ...STOPS[i] };
    });
    if (world.site?.real && world.site.stops?.length === 3) {
      gates = world.site.stops.map(stop => {
        const [x, y, z] = stop.position;
        const wet = grid.waterAt?.(x, z) ?? level;
        return { center: [x, Math.max(y, grid.surfaceAt(x, z), wet) + 20, z], normal: [0, -1],
          radius: 8, rimRadius: 9.76, name: stop.name, note: stop.note };
      });
    }
    const key = JSON.stringify(["stamp-1", world.id, world.site?.real ? "official-route-v1" : world.seed, weathering, level]);
    return { key, gates, launch: relay.launch, seed: world.seed, preset: world.id, name: world.style.name };
  }
  function start(course) {
    return { course, collected: 0, hold: 0, elapsed: 0, started: false, finished: false };
  }
  function advance(run, position, speed, seconds) {
    if (!run || run.finished || !Number.isFinite(seconds) || seconds <= 0) return false;
    if (!Array.isArray(position) || position.length !== 3 || !position.every(Number.isFinite) || !Number.isFinite(speed)) return false;
    const distance = Math.hypot(...M.subtract(run.course.gates[run.collected].center, position));
    if (speed > 0.05 || distance <= STAMP_RADIUS) run.started = true;
    if (run.started) run.elapsed += seconds;
    if (distance > STAMP_RADIUS || Math.abs(speed) > MAX_STAMP_SPEED) {
      run.hold = 0;
      return false;
    }
    run.hold += seconds;
    if (run.hold + 1e-9 < HOLD_SECONDS) return false;
    const overrun = Math.max(0, run.hold - HOLD_SECONDS);
    run.hold = 0;
    run.collected++;
    run.finished = run.collected === run.course.gates.length;
    if (run.finished) run.elapsed -= overrun;
    return true;
  }
  function readRecords(storage) {
    try {
      const data = JSON.parse(storage?.getItem(STORAGE_KEY) || "[]");
      if (!Array.isArray(data)) return [];
      return data.filter(v => v && typeof v.key === "string" && v.key.length < 600 &&
        Number.isFinite(v.best) && v.best >= 0 && Number.isInteger(v.completions) && v.completions > 0).slice(-24);
    } catch { return []; }
  }
  function saveRecord(storage, records, run) {
    if (!run?.finished) return { records, saved: false };
    const old = records.find(v => v.key === run.course.key);
    const entry = { key: run.course.key, best: Math.min(old?.best ?? Infinity, run.elapsed),
      completions: Math.min(999999, (old?.completions || 0) + 1) };
    const next = [...records.filter(v => v.key !== entry.key), entry].slice(-24);
    try {
      if (!storage) return { records: next, saved: false };
      storage.setItem(STORAGE_KEY, JSON.stringify(next));
      return { records: next, saved: true };
    } catch { return { records: next, saved: false }; }
  }
  function markerPosition(camera, point, aspect) {
    const delta = M.subtract(point, camera.position), axes = M.basis(M.direction(camera.yaw, camera.pitch));
    const depth = M.dot(delta, axes.forward), tangent = Math.tan(26 * Math.PI / 180);
    const horizontal = M.dot(delta, axes.right), vertical = M.dot(delta, axes.up);
    if (depth <= 0.1) return { x: horizontal < 0 ? 7 : 93, y: 50, behind: true, edge: true };
    const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
    const x = 50 + horizontal / (depth * Math.max(0.1, safeAspect) * tangent) * 50;
    const y = 50 - vertical / (depth * tangent) * 50;
    return { x: M.clamp(x, 7, 93), y: M.clamp(y, 17, 82), behind: false,
      edge: x < 7 || x > 93 || y < 17 || y > 82 };
  }

  function bind(byId, { launch, stopMotion }) {
    const hud = byId("expedition-hud"), marker = byId("expedition-marker"), viewer = byId("viewer");
    let scene = null, run = null, enabled = false, requested = false, notice = "", noticeUntil = 0;
    let storage = null;
    try { storage = globalThis.localStorage; } catch { /* File/private mode may deny storage. */ }
    let records = readRecords(storage);
    function sync() {
      hud.hidden = !enabled || !run;
      marker.hidden = hud.hidden || run.finished;
      viewer.dataset.expedition = String(!hud.hidden);
      byId("expedition-retry").hidden = !run?.finished;
      byId("quick-expedition").disabled = !enabled || !scene;
      byId("expedition-end").textContent = run?.finished ? "繼續漫遊" : "結束集章";
      for (let i = 0; i < 3; i++) {
        const stamp = byId("stamp-" + i), collected = !!run && i < run.collected;
        stamp.dataset.collected = String(collected);
        stamp.textContent = collected ? "✓" : String(i + 1);
        const name = run?.course.gates[i].name || STOPS[i].name;
        stamp.setAttribute("aria-label", name + (collected ? "：已蓋印" : "：未到達"));
        stamp.setAttribute("title", name);
      }
    }
    function stop() {
      requested = false;
      run = null;
      notice = "";
      sync();
    }
    function configure(world, grid, level, weathering) {
      if (scene && (scene.world !== world || scene.grid !== grid || scene.level !== level)) {
        if (run && !run.finished) byId("announcement").textContent = "地形或水位已改變，請重新出發集章。";
        stop();
      }
      scene = { world, grid, level, weathering };
      sync();
    }
    function begin() {
      if (!scene || !enabled) return;
      const course = buildCourse(scene.world, scene.grid, scene.level, scene.weathering);
      launch(course.launch);
      run = start(course);
      const previous = records.find(v => v.key === course.key);
      notice = previous ? "呢條路線已完成 " + previous.completions + " 次 · 最快 " + R.formatTime(previous.best) : "";
      noticeUntil = 2.8;
      byId("expedition-result").textContent = "";
      byId("expedition-result").hidden = true;
      byId("announcement").textContent = "山海集章開始。跟住金色路標飛，近站按 X 煞停，停穩一秒蓋印。";
      sync();
      refresh({ ...course.launch, velocity: [0, 0, 0] });
    }
    function requestStart() { if (enabled && scene) requested = true; }
    byId("quick-expedition").addEventListener("click", requestStart);
    byId("expedition-retry").addEventListener("click", requestStart);
    byId("expedition-end").addEventListener("click", () => {
      stop();
      stopMotion();
      byId("world").focus({ preventScroll: true });
    });
    function step(camera, seconds) {
      if (!run || !enabled || camera.mode !== "fly") return;
      const speed = Math.hypot(...camera.velocity);
      if (!advance(run, camera.position, speed, seconds)) return;
      notice = run.course.gates[run.collected - 1].note;
      noticeUntil = run.elapsed + 2.8;
      byId("announcement").textContent = notice;
      if (run.finished) {
        stopMotion();
        const result = saveRecord(storage, records, run);
        records = result.records;
        const best = records.find(v => v.key === run.course.key);
        byId("expedition-result").textContent = "山海通行證完成 · " + R.formatTime(run.elapsed) +
          " ／ 最快 " + R.formatTime(best.best) + " · " + (result.saved ? "紀錄已儲存喺呢個瀏覽器" : "今次紀錄保留至關閉頁面");
        byId("expedition-result").hidden = false;
      }
      sync();
      refresh(camera);
    }
    function refresh(camera) {
      if (!run || hud.hidden) return;
      byId("expedition-hold").value = run.hold / HOLD_SECONDS;
      byId("expedition-hold").setAttribute("aria-valuetext", Math.round(run.hold / HOLD_SECONDS * 100) + "% 蓋印");
      if (run.finished) {
        byId("expedition-title").textContent = "三枚齊集，收工飲杯茶！";
        byId("expedition-distance").textContent = "3 / 3";
        byId("expedition-guidance").textContent = run.course.preset === "eastdam" ?
          "東壩三站完成。可以轉動時間睇日照，或者開 Tour 沿官方步道再行一轉。" : "再玩一次刷新時間，或者換個 seed 探索另一片山海。";
        return;
      }
      const gate = run.course.gates[run.collected];
      const [dx, dy, dz] = M.subtract(gate.center, camera.position);
      const distance = Math.hypot(dx, dy, dz), speed = Math.hypot(...camera.velocity);
      const angle = M.wrap(Math.atan2(dx, -dz) - camera.yaw + Math.PI, M.TAU) - Math.PI;
      const turn = Math.abs(angle) < 0.20 ? "前面 ↑" : Math.abs(angle) > 2.55 ? "後面，轉身 ↶" : angle < 0 ? "向左 ←" : "向右 →";
      const rise = Math.abs(dy) < 4 ? "高度啱啱好" : (dy > 0 ? "按 E 上升 " : "按 Q 下降 ") + Math.round(Math.abs(dy)) + " m";
      byId("expedition-title").textContent = (run.collected + 1) + " / 3 · " + gate.name;
      byId("expedition-distance").textContent = Math.round(distance) + " m";
      byId("expedition-guidance").textContent = notice && run.elapsed < noticeUntil ? notice :
        distance <= STAMP_RADIUS ? (speed > MAX_STAMP_SPEED ? "到站喇！按住 X 或「煞停」，停穩一秒蓋印。" : "停穩蓋印中…") :
        turn + " · " + rise + " · 近站按 X 煞停";
    }
    function placeMarker(camera) {
      if (!run || marker.hidden) return;
      const rect = byId("world").getBoundingClientRect();
      const point = markerPosition(camera, run.course.gates[run.collected].center, rect.width / Math.max(1, rect.height));
      marker.style.left = point.x + "%";
      marker.style.top = point.y + "%";
      marker.dataset.edge = String(point.edge);
      byId("expedition-marker-number").textContent = point.behind ? "↶" : String(run.collected + 1);
    }
    sync();
    return { configure, begin, stop, step, refresh, placeMarker,
      takeRequest() { const value = requested; requested = false; return value; },
      setEnabled(value) { enabled = value; sync(); },
      get run() { return run; }, get active() { return !!run && !run.finished; },
      get gates() { return run && !run.finished ? run.course.gates : null; },
      get next() { return run?.collected ?? 0; } };
  }
  return { HOLD_SECONDS, STAMP_RADIUS, MAX_STAMP_SPEED, STORAGE_KEY, STOPS,
    buildCourse, start, advance, readRecords, saveRecord, markerPosition, bind };
});

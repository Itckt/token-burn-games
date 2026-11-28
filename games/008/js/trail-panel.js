(function (A) {
  "use strict";
  const G = A.trailGame, D = A.eastdamData;
  const xy = (x, z) => x.toFixed(1) + " " + z.toFixed(1);
  const line = points => points.map(([x, z], i) => (i ? "L" : "M") + xy(x, z)).join("");
  const plan = points => line(points.map(p => [p[0], p[2]]));
  const km = metres => (metres / 1000).toFixed(3) + " km";

  function printMap(byId) {
    const model = A.eastdam.createWorld(), site = model.site;
    byId("sheet-trail").setAttribute("d", plan(D.trail3D));
    byId("sheet-reservoir").setAttribute("d", line(site.reservoirOutline) + "Z");
    byId("sheet-bay").setAttribute("d", line(site.seaOutline) + "Z");
    byId("sheet-embankment").setAttribute("d", plan([...site.crest, ...site.damToe]) + "Z");
    for (const p of G.anchors) {
      byId("sheet-" + p.letter.toLowerCase()).setAttribute("transform", "translate(" + xy(p.x, p.z) + ")");
    }
    // The printed relief uses a coarse sample of the illustrative terrain. Both
    // sizes of the paper map share this single, static vector drawing.
    const side = 25, step = 2 * D.half / (side - 1);
    const heights = Array.from({ length: side * side }, (_, i) =>
      model.heightAt((i % side) * step - D.half, Math.floor(i / side) * step - D.half));
    const contours = [];
    for (let h = 15; h <= Math.max(...heights); h += 15) {
      for (const ends of A.art.contourSegments(heights, side, side, h)) {
        contours.push(line(ends.map(([x, z]) => [x * step - D.half, z * step - D.half])));
      }
    }
    byId("sheet-contours").setAttribute("d", contours.join(""));
  }

  function bind(byId, { start, visit, leave, canPlay }) {
    const map = byId("trail-map"), slider = byId("trail-distance"), action = byId("trail-lock");
    const level = byId("trail-level"), hint = byId("trail-hint"), desk = byId("trail-desk");
    const viewBox = map.getAttribute("viewBox").split(" ").map(Number);
    const logs = [0, 1, 2].map(i => byId("trail-log-" + i));
    let run = null, enabled = false, dragging = null, deal = 0;
    const best = { guided: 0, surveyor: 0 };
    const live = () => enabled && !!run && canPlay();
    printMap(byId);

    function selectFeature(trail) {
      byId("trail-feature").hidden = !trail;
      byId("photo-feature").hidden = trail;
      byId("choose-trail").setAttribute("aria-pressed", String(trail));
      byId("choose-film").setAttribute("aria-pressed", String(!trail));
    }
    byId("choose-trail").addEventListener("click", () => selectFeature(true));
    byId("choose-film").addEventListener("click", () => selectFeature(false));
    byId("trail-start").addEventListener("click", () => { if (enabled) start(level.value); });
    byId("trail-exit").addEventListener("click", () => { if (enabled && run) leave(); });

    function updateControls() {
      const canAct = live(), searching = run?.phase === "search";
      slider.disabled = hint.disabled = !canAct || !searching;
      action.disabled = !canAct || (searching && run.guess === null);
      if (!canAct) dragging = null;
    }
    function mark(id, point) {
      const el = byId(id);
      el.setAttribute("visibility", point ? "visible" : "hidden");
      if (point) el.setAttribute("transform", "translate(" + xy(point[0], point[2]) + ")");
    }
    function showPin() {
      const placed = run.guess !== null;
      mark("trail-pin", placed ? G.atMetres(run.guess) : null);
      slider.value = String(Math.round(placed ? run.guess : G.LENGTH / 2));
      const label = placed ? km(run.guess) : "待落釘 · Place a pin";
      byId("trail-readout").textContent = label;
      slider.setAttribute("aria-valuetext", label);
      updateControls();
    }
    function showBearing(station) {
      const { origin, degrees } = station.bearing;
      const ray = angle => {
        const theta = angle * Math.PI / 180;
        return [origin.x + 800 * Math.sin(theta), origin.z - 800 * Math.cos(theta)];
      };
      const visible = run.phase === "search" && run.hint;
      byId("trail-sector").setAttribute("d", visible ? line([[origin.x, origin.z], ray(degrees - 7.5), ray(degrees + 7.5)]) + "Z" : "");
      const label = byId("trail-bearing");
      label.hidden = !visible;
      if (visible) label.textContent = "由 " + origin.letter + " " + origin.name + " 望向你 · From " + origin.letter + "　" + degrees + "° ±7.5°";
      hint.hidden = run.phase !== "search" || run.hint;
    }
    function sync() {
      const visible = enabled && !!run;
      for (const el of [desk, byId("trail-view-tag"), byId("trail-instrument")]) el.hidden = !visible;
      byId("trail-start").disabled = level.disabled = !enabled;
      if (!visible) { dragging = null; return; }
      const station = run.stations[run.index], searching = run.phase === "search";
      const name = "視點 " + (run.index + 1) + " / 3";
      byId("trail-view-round").textContent = name;
      byId("trail-task").textContent = searching ? "目標 · ±" + G.LEVELS[run.level].target + " m 步程" : station.name;
      byId("trail-score").textContent = run.total + " / 300";
      byId("trail-feedback").hidden = searching;
      byId("trail-help").hidden = !searching;
      action.textContent = searching ? "落實位置 · Lock pin" : run.phase === "complete" ? "新一局 · Play again" : "下一站 · Next →";
      mark("trail-answer", searching ? null : station.eye);
      byId("trail-gap").setAttribute("d", searching ? "" : plan(G.between(station.metres, run.guess)));
      logs.forEach((log, i) => {
        const result = run.results[i];
        log.textContent = result ? Math.round(result.error) + " m" : "—";
        log.dataset.state = result ? (result.hit ? "hit" : "miss") : (i === run.index ? "current" : "waiting");
        log.setAttribute("aria-label", "第 " + (i + 1) + " 站 · " + (result ? log.textContent : "待定位"));
      });
      showBearing(station);
      showPin();
    }
    function visitStation() {
      dragging = null;
      visit(run.stations[run.index]);
      sync();
      byId("announcement").textContent = byId("trail-view-round").textContent + "。環視四周，再喺地圖落釘。";
    }
    function begin(site, grid, difficulty, seed) {
      const random = A.noise.random(A.noise.seedNumber(seed + "/trail-fix/" + (++deal)));
      run = G.start(site, grid, difficulty, random);
      selectFeature(true);
      visitStation();
    }
    function place(metres) {
      if (live() && G.place(run, metres)) showPin();
    }
    slider.max = String(Math.ceil(G.LENGTH));
    slider.addEventListener("input", () => place(Number(slider.value)));
    function pick(event) {
      const rect = map.getBoundingClientRect(), [left, top, width, height] = viewBox;
      const unit = Math.min(rect.width / width, rect.height / height);
      if (!unit) return;
      const x = (event.clientX - rect.left - (rect.width - width * unit) / 2) / unit;
      const z = (event.clientY - rect.top - (rect.height - height * unit) / 2) / unit;
      if (x >= 0 && z >= 0 && x <= width && z <= height) place(G.snap(x + left, z + top));
    }
    map.addEventListener("pointerdown", event => {
      if (!live() || run.phase !== "search" || event.button !== 0 || dragging !== null) return;
      event.preventDefault();
      dragging = event.pointerId;
      map.setPointerCapture(dragging);
      pick(event);
    });
    map.addEventListener("pointermove", event => { if (event.pointerId === dragging) pick(event); });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) map.addEventListener(type, event => {
      if (event.pointerId === dragging) dragging = null;
    });
    hint.addEventListener("click", () => {
      if (!live() || run.phase !== "search" || run.hint) return;
      run.hint = true;
      showBearing(run.stations[run.index]);
      byId("announcement").textContent = byId("trail-bearing").textContent;
      slider.focus({ preventScroll: true });
    });
    function recordBest() {
      const key = "field-atlas.pin-the-trail.v1." + run.level;
      let score = Math.max(run.total, best[run.level]);
      try {
        const old = Number(globalThis.localStorage?.getItem(key));
        if (Number.isInteger(old) && old <= 300) score = Math.max(score, old);
        globalThis.localStorage?.setItem(key, String(score));
      } catch { /* File storage may be disabled. Keep the best for this session. */ }
      best[run.level] = score;
      return score;
    }
    action.addEventListener("click", () => {
      if (!live()) return;
      if (run.phase === "complete") { start(run.level); return; }
      if (G.next(run)) { visitStation(); return; }
      const result = G.lock(run);
      if (!result) return;
      dragging = null;
      const station = run.stations[run.index], hits = run.results.filter(r => r.hit).length;
      const verdict = (result.hit ? "命中 · On target" : "沿徑相差 · Trail error") + "　" + Math.round(result.error) + " m";
      byId("trail-verdict").textContent = run.phase === "complete" ? "完成 · " + hits + " / 3 命中　" + run.total + " 分" : verdict;
      byId("trail-detail").textContent = "本釘 " + result.points + " 分" + (result.penalty ? "（方位 −15）" : "") +
        " · 步程差 " + Math.round(result.error) + " m · 直線 " + Math.round(result.straight) + " m" +
        (run.phase === "complete" ? " · 同級最高 " + recordBest() : "");
      byId("trail-note").textContent = "✚ " + km(station.metres) + "　" + station.note;
      sync();
      action.focus({ preventScroll: true });
    });
    sync();
    return { begin, stop() { if (run) { run = null; sync(); } }, setEnabled(value) { enabled = value; sync(); },
      refresh(bearing, time) {
        if (!run || !enabled) return;
        byId("trail-heading").textContent = String(bearing.degrees).padStart(3, "0") + "° " + bearing.cardinal;
        byId("trail-light").textContent = time + " HKT · 26 NOV 2026";
        updateControls();
      } };
  }
  A.trailPanel = { bind };
})(globalThis.FieldAtlas);

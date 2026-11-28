(function (A) {
  "use strict";
  const P = A.photo, M = A.math;
  function bind(byId, { start, visit, leave, camera, canPlay, clearInput }) {
    const world = byId("world"), frame = byId("film-frame"), bracket = byId("film-bracket");
    const dot = byId("film-dot"), cue = byId("photo-cue"), lens = byId("photo-lens");
    const level = byId("photo-level"), action = byId("photo-action"), feedback = byId("photo-feedback");
    const prints = [0, 1, 2].map(i => ({ figure: byId("print-" + i), canvas: byId("negative-" + i),
      caption: byId("exposure-" + i) }));
    let enabled = false, run = null, shutter = false, lastPose = null;
    const best = { walk: 0, assignment: 0 };
    const clock = minutes => A.sim.formatHour(minutes / 60);

    function hint(r, station) {
      if (r.behind) return r.u ? "向右轉身，搵返地標 →" : "← 向左轉身，搵返地標";
      if (r.ready) return "可以影相 · Ready ✓";
      const horizontal = (r.u - station.anchor) * 1.5, vertical = r.v - 0.5;
      const pan = Math.abs(horizontal) >= Math.abs(vertical) ? (horizontal > 0 ? "向右轉 →" : "← 向左轉") :
        (vertical > 0 ? "壓低鏡頭 ↓" : "抬高鏡頭 ↑");
      return (r.centered ? "位置 ✓" : pan) + "  ·  " +
        (r.sized ? "大細 ✓" : r.height < station.fill ? "拉近鏡頭 ＋" : "拉遠鏡頭 −");
    }

    function sync() {
      const visible = !!run && enabled;
      for (const el of [frame, cue, byId("photo-desk"), byId("photo-slate")]) el.hidden = !visible;
      byId("photo-start").disabled = level.disabled = !enabled;
      if (!visible) return;
      const station = run.stations[run.index], aiming = run.phase === "aim";
      frame.dataset.aim = String(aiming);
      byId("photo-station").textContent = "機位 " + (run.index + 1) + " / 3　·　" + station.english;
      byId("photo-subject").textContent = station.name;
      const limit = P.LEVELS[run.level].exposures;
      const stock = Number.isFinite(limit) ? "底片餘 " + (limit - run.used) + " / " + limit + " 格" : "練習卷 · 已拍 " + run.used + " 張";
      byId("photo-roll").textContent = run.photos.length + " / 3 景　·　" + stock;
      byId("photo-action-label").textContent = aiming ? "影相 · Shoot" : run.phase === "review" ? "下一站 · Next →" : "重新裝卷 · Replay";
      bracket.style.left = station.anchor * 100 + "%";
      bracket.style.height = station.fill * 100 + "%";
      lastPose = null;
    }
    function begin(site, grid, difficulty) {
      run = P.start(P.buildStations(site, grid), difficulty);
      shutter = false;
      byId("film-flash").dataset.exposure = "";
      for (const print of prints) {
        print.figure.dataset.filled = "false";
        print.canvas.getContext("2d")?.clearRect(0, 0, print.canvas.width, print.canvas.height);
        print.caption.textContent = "待拍攝";
      }
      setupStation();
    }
    function setupStation() {
      const station = run.stations[run.index];
      sync();
      visit(station);
      feedback.textContent = "將金色圓點對準十字，較到地標同角框一樣高。 Centre the dot on the cross and match the subject’s height to the brackets.";
      byId("announcement").textContent = station.name + "。" + feedback.textContent;
    }
    function stop() {
      if (!run) return;
      run = null;
      shutter = false;
      sync();
    }
    function press() {
      if (!enabled || !run || !canPlay()) return;
      if (run.phase === "aim") shutter = true;
      else if (P.next(run)) setupStation();
      else start(run.level);
    }
    byId("photo-start").addEventListener("click", () => {
      if (enabled) start(level.value === "assignment" ? "assignment" : "walk");
    });
    action.addEventListener("click", press);
    byId("photo-exit").addEventListener("click", () => { if (enabled && run) leave(); });
    lens.addEventListener("input", () => {
      if (enabled && run?.phase === "aim" && canPlay()) camera().lens = M.clamp(Number(lens.value), P.MIN_LENS, P.MAX_LENS);
    });

    function recordBest() {
      const key = "field-atlas.east-dam-film.v1." + run.level;
      best[run.level] = Math.max(best[run.level], run.total);
      try {
        const old = Number(globalThis.localStorage?.getItem(key));
        if (Number.isInteger(old) && old >= 0 && old <= 300) best[run.level] = Math.max(old, best[run.level]);
        globalThis.localStorage?.setItem(key, String(best[run.level]));
      } catch { /* The in-session best is available with file storage disabled. */ }
      return best[run.level];
    }
    function takeShot(cam, crop, minute) {
      const r = P.expose(run, cam, minute), station = run.stations[run.index];
      if (r.ready) {
        const print = prints[run.index], ink = print.canvas.getContext("2d");
        // WebGL uses a discardable back buffer. Copy inside the rendering frame.
        if (ink) ink.drawImage(world, crop.x, crop.y, crop.w, crop.h, 0, 0, print.canvas.width, print.canvas.height);
        print.figure.dataset.filled = "true";
        print.figure.dataset.image = String(!!ink);
        const shot = run.photos[run.index];
        print.caption.textContent = clock(shot.minute) + " HKT · " + shot.lens + " mm · " + shot.points + " 分";
        feedback.textContent = r.points + " 分 · " + station.note;
        if (run.phase === "complete") {
          feedback.textContent = "三景入冊！" + run.total + " / 300 分　·　同級最高 " + recordBest() + " 分。 " + station.note;
        }
      } else if (run.phase === "empty") {
        feedback.textContent = "底片用完，收錄咗 " + run.photos.length + " / 3 景。最後一格要" +
          (r.centered ? "再調焦距。" : "再對準角框。") + "重新裝卷可以再挑戰。";
      } else {
        feedback.textContent = "第 " + run.used + " 格未收錄。 " + hint(r, station);
      }
      byId("film-flash").dataset.exposure = String(run.used % 2);
      if (run.phase !== "aim") { clearInput(); action.focus({ preventScroll: true }); }
      sync();
    }
    function afterRender(cam, minute) {
      if (!enabled || !run) return;
      const live = canPlay();
      const pose = [cam.yaw, cam.pitch, cam.lens, world.width, world.height, minute, live];
      if (!shutter && lastPose && pose.every((value, i) => value === lastPose[i])) return;
      const crop = P.filmFrame(world.width, world.height, cam.lens);
      frame.style.width = crop.w / world.width * 100 + "%";
      frame.style.height = crop.h / world.height * 100 + "%";
      if (shutter && live && run.phase === "aim") takeShot(cam, crop, minute);
      shutter = false;
      lastPose = pose;
      action.disabled = !live;
      lens.disabled = !live || run.phase !== "aim";
      lens.value = String(Math.round(cam.lens));
      byId("lens-reading").textContent = lens.value + " mm";
      const station = run.stations[run.index];
      byId("photo-coordinates").textContent = clock(minute) + " HKT　/　" + (station.metres / 1000).toFixed(3) + " km";
      const r = P.measure(run, cam);
      dot.style.left = M.clamp(r.u, 0.02, 0.98) * 100 + "%";
      dot.style.top = M.clamp(r.v, 0.03, 0.97) * 100 + "%";
      dot.dataset.edge = String(r.behind || r.u < 0 || r.u > 1 || r.v < 0 || r.v > 1);
      frame.dataset.ready = cue.dataset.ready = String(live && r.ready);
      cue.textContent = !live ? "拍攝已暫停" : run.phase === "aim" ? hint(r, station) :
        run.phase === "empty" ? "底片用完 · 可重新裝卷" : run.phase === "complete" ?
          "三景入冊　" + run.total + " / 300" : station.name + " 已收錄 · " + run.photos[run.index].points + " 分";
    }
    sync();
    return { begin, stop, press, afterRender, cancel() { shutter = false; },
      setEnabled(value) { enabled = value; shutter = false; sync(); },
      get aiming() { return run?.phase === "aim"; } };
  }
  A.photoPanel = { bind };
})(globalThis.FieldAtlas);

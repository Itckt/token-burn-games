"use strict";

function bindTwistRoll(byId, options) {
  const game = TwistStreetRoll, post = TwistSunset;
  const dialog = byId("roll-dialog"), boardEl = byId("roll-board");
  const starText = stars => "★".repeat(stars) + "☆".repeat(3 - stars);
  const pad = n => String(n).padStart(2, "0");
  const duration = seconds => Math.floor(seconds / 60) + ":" + pad(seconds % 60);
  const clock = seconds => pad(Math.floor(seconds / 3600)) + ":" + pad(Math.floor(seconds / 60) % 60);
  const sealLetter = i => String.fromCharCode(65 + i);
  let memoryOnly = !options.storage;

  function readStamp(book, i) {
    try {
      const saved = options.storage?.getItem(book.keys[i]);
      if (/^[1-3]$/.test(saved)) book.best[i] = Math.max(book.best[i], Number(saved));
    } catch { memoryOnly = true; }
  }
  function catalogue(jobs, Run, prefix) {
    const book = { jobs, Run, best: jobs.map(() => 0), runs: [],
      keys: jobs.map(job => prefix + (job.id || job.landmark)), index: 0 };
    jobs.forEach((_, i) => readStamp(book, i));
    book.index = Math.max(0, book.best.findIndex(stars => !stars));
    return book;
  }
  const classic = catalogue(game.DELIVERIES, game.Run, "twistlab.kowloonroll.v1.");
  const sunset = catalogue(post.SHIFTS, post.Run, "twistlab.sunsetpost.v1.");
  let book = classic, tickets = [], opener, run, travel = null, frame = null, hinted = null, active = false;
  let sceneSky = { daylight: 1, warmth: 0, cloud: 0, weather: "clear", phase: "day", label: "日光", time: "" };
  let boardSky = sceneSky;
  const view = TwistStreetView.bind(byId, move, repaint);

  function record() {
    const i = book.index;
    readStamp(book, i);
    book.best[i] = Math.max(book.best[i], run.stars);
    try { options.storage?.setItem(book.keys[i], String(book.best[i])); }
    catch { memoryOnly = true; }
  }
  function faceTile(el, face) {
    el.textContent = face;
    el.style.setProperty("--face", TwistCube.FACE[face].color);
  }
  function message(text, kind = "") {
    const status = byId("roll-status");
    status.textContent = text;
    status.setAttribute("data-kind", kind);
  }
  function ticketStrip() {
    tickets.forEach(({ button, score }, i) => {
      const stars = book.best[i], job = book.jobs[i];
      button.setAttribute("aria-pressed", String(i === book.index));
      button.setAttribute("aria-label", (job.level || "派件單") + "，" + job.title + (stars ? "，最佳 " + stars + " 星" : "，未簽收"));
      score.textContent = starText(stars);
    });
    byId("roll-stamps").textContent = "郵戳 " + book.best.filter(Boolean).length + " / " + book.jobs.length;
  }
  function missingStops() {
    return run.delivery.stops.filter((_, i) => !(run.stamps & (1 << i))).map(stop => stop.place.zh).join("、");
  }
  function progressNote() {
    const job = run.delivery, place = run.board.scene.landmarks.find(item => item.id === job.landmark);
    const last = run.trail.at(-1);
    if (run.won) {
      const distance = Math.round(TwistGeography.distance(run.node.point, place.point));
      const receipt = book === sunset ? "提早 " + duration(run.remaining) + " 送到。" : "";
      message(starText(run.stars) + "　簽收！" + receipt + "街口距" + place.zh + "中心約 " + distance + " 米。" +
        (memoryOnly ? "郵戳留喺今次開啟。" : "最佳郵戳已儲存。"), "won");
    } else if (run.finished) {
      message("日落收班。" + (run.remaining < 0 ? "遲咗 " + duration(-run.remaining) + "。" : "交件條件未齊。") +
        "可以回帶，揀條短啲嘅街再試。", "late");
    } else if (hinted) {
      const edge = run.node.exits[hinted];
      const why = book === sunset ? "呢一步通往最快集印交件路線。" : "亮起嘅街口係最少步數路線嘅下一站。";
      message("沿" + edge.road.zh + "向" + game.DIRECTIONS[hinted].zh + "翻。" + why, "hint");
    } else if (book === sunset && last && last.stamps !== run.stamps) {
      const gained = job.stops.find(stop => stop.node === run.here);
      const next = missingStops();
      message("✓ " + gained.place.zh + "已蓋印。" + (next ? "再去" + next + "蓋印。" : "印齊喇！將 " + job.face + " 翻上頂，送去金旗街口。"), "stamp");
    } else if (run.here === job.goal && book === sunset && run.stamps !== job.allStamps) {
      message("到咗收件街口，仲欠" + missingStops() + "嘅印。去綠色郵戳街口，再返嚟交件。", "miss");
    } else if (run.here === job.goal) {
      message("街口啱咗！而家頂面係 " + run.faces[0] + "，收件要 " + job.face + "。繞一圈換面，或者回帶試另一條路。", "miss");
    } else if (last) {
      message("沿" + last.edge.road.zh + "翻咗 " + Math.round(last.edge.metres) + " 米。" +
        (book === sunset ? "用咗 " + post.secondsFor(last.edge) + " 秒。" : "") + "頂面係 " + run.faces[0] + "。");
    } else if (book === sunset) {
      message(book.index === 0 ? "第一班向南到 A 蓋文化中心印，再向西將 R 翻上頂交件。" :
        "先到綠色字母街口集印，再到金旗交件。行最短時間得三星，準時得兩星，用提示得一星。");
    } else {
      message(book.index === 0 ? "第一件向西翻一次。睇住紅色 R 由右邊翻上頂，到雙圈街口簽收。" :
        "金旗雙圈係收件處。望吓各方向嘅下一個頂面，再決定第一步。");
    }
  }
  function setBoardLight(elapsed) {
    boardSky = sceneSky;
    if (book === sunset) {
      const job = run.delivery, minutes = (job.startTime + elapsed) / 60;
      boardSky = { ...sceneSky, ...TwistEnvironment.sceneLight(Math.floor(minutes/60), Math.floor(minutes)%60, job.solar),
        sun: TwistEnvironment.sunDirection(minutes, job.solar) };
    }
    const weather = { clear: "晴", cloud: "陰", rain: "雨" }[boardSky.weather];
    byId("roll-sky").textContent = (book === classic ? sceneSky.time + " HKT · " : "") + boardSky.label + " · " + weather;
    boardEl.setAttribute("data-phase", boardSky.phase);
    boardEl.style.setProperty("--paper-light", (0.69 + 0.31*boardSky.daylight).toFixed(3));
  }
  function paintPost(elapsed, stamps, signed) {
    const job = run.delivery, seconds = job.startTime + elapsed, left = job.budget - elapsed;
    byId("post-time").textContent = clock(seconds) + ":" + pad(seconds % 60);
    byId("post-remaining").textContent = left >= 0 ? "餘下 " + duration(left) + "　·　諗路時停鐘" : "超時 " + duration(-left);
    byId("post-daylight").style.setProperty("width", Math.max(0, 100 * left / job.budget) + "%");
    byId("post-schedule").setAttribute("data-low", String(left <= 90 && !signed));
    job.stops.forEach((stop, i) => {
      const row = byId("post-stops").children[i], marked = !!(stamps & (1 << i));
      row.setAttribute("data-stamped", String(marked));
      row.lastElementChild.textContent = marked ? "✓ 已蓋" : "待蓋";
    });
    byId("post-receipt").hidden = !signed;
    if (signed) {
      const place = run.board.scene.landmarks.find(item => item.id === job.landmark);
      byId("post-signed").textContent = place.zh + " · 已蓋郵戳";
      byId("post-fact").textContent = place.facts[job.id === "gallery" ? 1 : 0];
    }
  }
  function paintControls() {
    const job = run.delivery, last = travel ? run.trail.at(-1) : null;
    const node = last ? run.board.nodes.get(last.edge.from) : run.node;
    const faces = last ? last.faces : run.faces, moving = !!travel, signed = !moving && run.won;
    byId("roll-here").textContent = node.zh;
    byId("roll-here-en").textContent = node.roads.map(road => road.en).join(" × ");
    faceTile(byId("roll-up"), faces[0]);
    const steps = run.trail.length - Number(moving), timed = book === sunset;
    byId("roll-metres").textContent = Math.round(last ? last.metres : run.metres) + " m";
    byId("roll-steps").textContent = steps + " 步　/　" + (timed ? "最快 " + duration(run.fastestTime) : "最少 " + run.par + " 步");
    if (timed) paintPost(last ? last.elapsed : run.elapsed, last ? last.stamps : run.stamps, signed);
    setBoardLight(last ? last.elapsed : run.elapsed);
    for (const [dir, spec] of Object.entries(game.DIRECTIONS)) {
      const button = byId("roll-" + dir), edge = node.exits[dir], next = game.roll(faces, dir)[0];
      button.disabled = !edge || moving || run.finished;
      button.setAttribute("data-hint", String(!moving && dir === hinted));
      button.children[0].textContent = spec.arrow + " " + spec.zh;
      const cost = button.children[1];
      cost.hidden = !timed;
      cost.textContent = edge && timed ? post.secondsFor(edge) + "s" : "—";
      const tile = button.lastElementChild;
      tile.textContent = edge ? next : "—";
      tile.style.setProperty("--face", edge ? TwistCube.FACE[next].color : "#394b48");
      button.setAttribute("aria-label", edge ? "向" + spec.zh + "，經" + edge.road.zh + "去" + run.board.nodes.get(edge.to).zh +
        "，" + next + " 面朝上" + (timed ? "，用 " + post.secondsFor(edge) + " 秒" : "") : "向" + spec.zh + "冇路");
    }
    byId("roll-undo").disabled = !steps || moving || run.won;
    byId("roll-hint").disabled = moving || run.finished;
    byId("roll-next").hidden = !signed;
    byId("roll-next").textContent = book.index === book.jobs.length - 1 ? "返回扭計骰" : timed ? "開下一班 →" : "送下一件 →";
    dialog.setAttribute("data-delivered", String(signed));
    view.markRun(run, hinted, moving);
  }
  function repaint() {
    if (!active || document.hidden) return;
    const t = travel ? Math.min(1, Math.max(0, (performance.now() - travel.start) / travel.duration)) : 0;
    view.draw(run, travel, t * t * (3 - 2 * t), boardSky);
  }
  function stopFrame() {
    if (frame !== null) window.cancelAnimationFrame(frame);
    frame = null;
  }
  function land() {
    stopFrame();
    if (!travel) return;
    travel = null;
    if (run.won) { record(); options.chime(); ticketStrip(); }
    else if (book === sunset && !run.finished && run.trail.at(-1).stamps !== run.stamps) options.stamp();
    paintControls(); progressNote(); repaint();
  }
  function animate(now) {
    frame = null;
    if (!travel) return;
    if (now >= travel.start + travel.duration) { land(); return; }
    repaint(); frame = window.requestAnimationFrame(animate);
  }
  function move(dir) {
    if (!active || document.hidden || travel || run.finished) return;
    const faces = run.faces, edge = run.move(dir);
    if (!edge) { message("呢個方向冇相連街口。揀一個亮點，或者用有字母嘅方向掣。", "miss"); return; }
    hinted = null; options.turn();
    travel = { faces, edge, start: performance.now(), duration: 320 };
    boardEl.focus({ preventScroll: true });
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { land(); return; }
    message("沿" + edge.road.zh + "向" + game.DIRECTIONS[dir].zh + "翻緊…");
    paintControls(); repaint(); frame = window.requestAnimationFrame(animate);
  }
  function select(i, restart = false) {
    land(); book.index = i;
    const job = book.jobs[i], timed = book === sunset;
    if (restart || !book.runs[i]) book.runs[i] = new book.Run(job);
    run = book.runs[i]; hinted = null;
    byId("roll-number").textContent = (timed ? job.level + "郵班　" : "派件單　") + pad(i + 1) + " / " + pad(book.jobs.length);
    byId("roll-job").textContent = job.title; byId("roll-job-en").textContent = job.en;
    byId("roll-goal").textContent = run.board.nodes.get(job.goal).zh;
    byId("roll-district").textContent = run.board.scene.zh;
    byId("roll-district-en").textContent = run.board.scene.en.toUpperCase();
    byId("roll-relief").textContent = job.scene === "tst" ? "鐘樓塔身 44 米，避雷針 7 米，其餘樓高示意。" : "建築樓高示意。";
    byId("post-schedule").hidden = byId("post-stops").hidden = !timed;
    byId("post-receipt").hidden = true;
    byId("roll-help").textContent = timed ? "方向鍵、方向掣或地圖亮點翻骰。到字母街口蓋印，齊印先去金旗。掣上係下一頂面同用時。" :
      "用方向鍵、方向掣或地圖亮點。每過一個街口翻 90°，方向掣上嘅字母係下一個頂面。";
    if (timed) {
      byId("post-date").textContent = "2026." + pad(job.month) + "." + pad(job.day) + " · 天文台";
      byId("post-sunset").textContent = "日落 " + clock(job.solar.set * 60);
      byId("post-print").setAttribute("href", "#post-" + job.id);
      byId("post-stops").replaceChildren(...job.stops.map((stop, index) => {
        const row = document.createElement("li"), seal = document.createElement("b"), status = document.createElement("small");
        seal.textContent = sealLetter(index); row.append(seal, stop.place.zh, status);
        return row;
      }));
    }
    faceTile(byId("roll-target-face"), job.face);
    view.setBoard(run.board);
    paintControls(); progressNote(); ticketStrip(); repaint();
    boardEl.focus({ preventScroll: true });
  }
  function switchBook(next) {
    land(); book = next;
    const timed = book === sunset;
    dialog.setAttribute("data-post", String(timed));
    byId("roll-title").textContent = timed ? "日落郵班" : "街角翻骰";
    byId("roll-brand-en").textContent = timed ? "SUNSET POST" : "KOWLOON ROLL";
    byId("roll-sunset").setAttribute("aria-pressed", String(timed));
    byId("roll-classic").setAttribute("aria-pressed", String(!timed));
    const nav = byId("roll-jobs");
    nav.setAttribute("aria-label", timed ? "三班日落郵班" : "四份送件任務");
    tickets = book.jobs.map((job, i) => {
      const button = document.createElement("button"), number = document.createElement("b");
      const title = document.createElement("span"), score = document.createElement("small");
      number.textContent = pad(i+1); title.textContent = job.title;
      button.append(number, title, score); button.addEventListener("click", () => select(i));
      return { button, score };
    });
    nav.replaceChildren(...tickets.map(item => item.button));
    select(book.index);
  }
  for (const dir of Object.keys(game.DIRECTIONS)) {
    const button = byId("roll-" + dir);
    button.append(document.createElement("span"), document.createElement("small"), document.createElement("b"));
    button.addEventListener("click", () => move(dir));
  }
  const first = classic.jobs[0];
  TwistStreetView.preview(byId("roll-preview"), game.getBoard(first.scene), first.start, first.goal);
  function closed() {
    if (!active || dialog.open) return;
    active = false; land(); stopFrame(); options.onClose(); opener.focus({ preventScroll: true });
  }
  function close() { dialog.close(); closed(); }
  for (const [id, target] of [["roll-open", classic], ["sunset-open", sunset]]) {
    byId(id).addEventListener("click", () => {
      if (active || options.trialActive()) return;
      opener = byId(id); dialog.showModal(); active = true; options.onOpen(); switchBook(target);
    });
  }
  byId("roll-classic").addEventListener("click", () => { if (book !== classic) switchBook(classic); });
  byId("roll-sunset").addEventListener("click", () => { if (book !== sunset) switchBook(sunset); });
  byId("roll-close").addEventListener("click", close);
  dialog.addEventListener("cancel", e => { e.preventDefault(); close(); });
  dialog.addEventListener("close", closed);
  byId("roll-retry").addEventListener("click", () => select(book.index, true));
  byId("roll-undo").addEventListener("click", () => {
    if (travel || !run.undo()) return;
    hinted = null; paintControls(); repaint();
    message(book === sunset ? "已回帶一個街口。郵班時間、頂面同郵印都返到上一步。" : "已回帶一個街口，頂面同里數都返到上一步。");
  });
  byId("roll-hint").addEventListener("click", () => {
    if (travel || run.finished) return;
    hinted = run.hint(); paintControls();
    if (!hinted) message("由呢度出發已經趕唔切。回帶一兩個街口再試，今次查詢唔扣星。", "miss");
    else progressNote();
  });
  byId("roll-next").addEventListener("click", () => {
    if (travel || !run.won) return;
    if (book.index === book.jobs.length - 1) close(); else select(book.index + 1);
  });
  document.addEventListener("keydown", e => {
    if (!active || e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
    const dir = Object.keys(game.DIRECTIONS).find(d => game.DIRECTIONS[d].key === e.key);
    if (dir) { e.preventDefault(); if (!e.repeat) move(dir); }
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) land(); else repaint(); });
  window.addEventListener("pagehide", land); window.addEventListener("pageshow", repaint);
  window.addEventListener("resize", repaint);
  window.addEventListener("storage", e => {
    for (const list of [classic, sunset]) list.keys.forEach((key, i) => { if (e.key === null || e.key === key) readStamp(list, i); });
    if (active) ticketStrip();
  });
  return {
    refresh() { byId("roll-open").disabled = byId("sunset-open").disabled = options.trialActive(); },
    setSky(next) {
      const previous = sceneSky; sceneSky = next;
      if (!active || (book === sunset && previous.weather === next.weather)) return;
      setBoardLight(travel ? run.trail.at(-1).elapsed : run.elapsed);
      const sunChanged = next.sun?.some((value, i) => value !== previous.sun?.[i]) || (!!next.sun !== !!previous.sun);
      if (sunChanged || previous.daylight !== next.daylight || previous.warmth !== next.warmth || previous.cloud !== next.cloud) repaint();
    }
  };
}

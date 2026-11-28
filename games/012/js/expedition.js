(function (root) {
  "use strict";
  const common = typeof module === "object" && module.exports;
  const dep = name => common ? require("./" + name + ".js") : root.OrbitAtlas[name];
  const { planets, byId } = dep("catalog");
  const { clamp } = dep("math");
  const { parseUTCMinute, inCalendar } = dep("time");
  const { sites, targets, observerAt, observe, degrees, localDate } = dep("sky");
  const { lookupByDate } = common ? require("./hk-reference.js") : root.OrbitAtlas.hkReference;

  const STORAGE_KEY = "orbit-atlas.expedition.v1";
  const HK_SITE = sites.find(site => site.id === "kowloon");
  const NAMES = Object.freeze({ sun: "太陽", mercury: "水星", venus: "金星", earth: "地球",
    mars: "火星", jupiter: "木星", saturn: "土星", uranus: "天王星", neptune: "海王星", moon: "月亮" });
  const PLANET_IDS = Object.freeze(planets.map(body => body.id));
  const COURIER_IDS = Object.freeze(PLANET_IDS.filter(id => id !== "earth"));
  const SKY_IDS = new Set(targets.map(body => body.id));
  const CLUES = Object.freeze({
    mercury: "由太陽數起第一站，個頭最細、繞太陽跑得最快。今次件貨要急送！",
    venus: "厚厚雲層包住嘅岩石世界，自轉方向仲同大部分行星相反。地址喺地球內側。",
    mars: "鐵鏽紅色嘅岩石世界。由地球向外行，下一個行星站就係佢。",
    jupiter: "太陽系最大隻嘅行星，橫紋雲帶好似件條紋衫。份包裹都要特大號！",
    saturn: "收件地址係戴住一大圈光亮冰環嘅氣體巨人。搵個最搶眼嘅圓環。",
    uranus: "淡青色嘅冰巨人，斜到差唔多打側身自轉。佢喺土星外面、最尾一站之前。",
    neptune: "八大行星最尾一站：深藍色、風速好勁嘅冰巨人。呢程真係長途車。"
  });
  const FACTS = Object.freeze({
    mercury: "水星繞太陽一圈約 88 個地球日；時間加快時特別容易睇到佢跑一圈。",
    venus: "金星自轉好慢，方向亦同大部分行星相反；厚雲遮住咗佢嘅表面。",
    mars: "火星表面富含鐵嘅塵土，令佢睇落帶鐵鏽紅色。",
    jupiter: "木星係太陽系最大嘅行星，快速流動嘅大氣形成一條條雲帶。",
    saturn: "土星嘅光環由大量冰粒組成，唔係一塊實心碟。",
    uranus: "天王星自轉軸傾斜約 98°，幾乎打側身繞太陽行。",
    neptune: "海王星離太陽最遠；同一個時間速度下，佢移動得比內側行星慢好多。"
  });

  // These dates were checked minute by minute with the atlas's own sky model.
  // The final Venus job has a broad dawn window, rather than a one-minute coincidence.
  const NIGHT_JOBS = Object.freeze([
    { id: "moon-night", title: "第一晚 · 月亮開檔", target: "moon", date: "2026-01-01", startMinute: 18 * 60,
      hint: "先拖時間線試吓入夜。亦可以揀「中天／Transit」，再留意兩盞條件燈。" },
    { id: "jupiter-night", title: "第二晚 · 木星夜班車", target: "jupiter", date: "2026-01-15", startMinute: 18 * 60,
      hint: "木星今晚會升得好高。試吓時間線兩端，或者揀中天事件，再檢查夜色。" },
    { id: "venus-dawn", title: "第三晚 · 金星早班車", target: "venus", date: "2026-12-26", startMinute: 4 * 60,
      hint: "夜更可以接早班：試吓日出之前。要兼顧金星升得夠高，同天空仍然夠暗。" }
  ].map(job => Object.freeze({ ...job,
    day: parseUTCMinute(job.date + "T00:00") + (job.startMinute - HK_SITE.hours * 60) / 1440
  })));

  function buildRoute(random = Math.random) {
    const route = [...COURIER_IDS];
    for (let i = route.length - 1; i > 0; i--) {
      const value = random();
      const j = Math.floor(clamp(Number.isFinite(value) ? value : 0, 0, 1 - Number.EPSILON) * (i + 1));
      [route[i], route[j]] = [route[j], route[i]];
    }
    return route.slice(0, 5);
  }
  const validRoute = route => Array.isArray(route) && route.length === 5 && new Set(route).size === 5
    && route.every(id => COURIER_IDS.includes(id));

  class CourierRun {
    constructor(route = buildRoute()) {
      if (!validRoute(route)) throw new RangeError("A delivery route needs five distinct destinations");
      this.route = [...route];
      this.index = 0;
      this.score = 0;
      this.firstTry = true;
      this.resolved = false;
    }
    get target() { return this.route[this.index]; }
    get completed() { return this.index + Number(this.resolved); }
    get done() { return this.resolved && this.index === this.route.length - 1; }
    submit(snapshot) {
      if (this.resolved) return { ok: false, kind: "resolved" };
      if (!snapshot?.available) return { ok: false, kind: "offline" };
      if (!Object.hasOwn(byId, snapshot.selected)) return { ok: false, kind: "choose" };
      if (snapshot.following !== snapshot.selected) return { ok: false, kind: "follow" };
      if (snapshot.selected !== this.target) {
        this.firstTry = false;
        return { ok: false, kind: "wrong", selected: snapshot.selected };
      }
      const points = this.firstTry ? 150 : 100;
      this.score += points;
      this.resolved = true;
      return { ok: true, kind: "correct", target: this.target, points, firstTry: this.firstTry, done: this.done };
    }
    next() {
      if (!this.resolved || this.done) return false;
      this.index++;
      this.firstTry = true;
      this.resolved = false;
      return true;
    }
    toJSON() {
      return { route: [...this.route], index: this.index, score: this.score, firstTry: this.firstTry, resolved: this.resolved };
    }
    static restore(raw) {
      if (!raw || typeof raw !== "object" || !validRoute(raw.route)
        || !Number.isInteger(raw.index) || raw.index < 0 || raw.index > 4
        || typeof raw.firstTry !== "boolean" || typeof raw.resolved !== "boolean"
        || !Number.isInteger(raw.score) || raw.score % 50 !== 0) return null;
      const previousScore = raw.score - (raw.resolved ? (raw.firstTry ? 150 : 100) : 0);
      if (previousScore < raw.index * 100 || previousScore > raw.index * 150) return null;
      const run = new CourierRun(raw.route);
      for (const key of ["index", "score", "firstTry", "resolved"]) run[key] = raw[key];
      return run;
    }
  }

  const localDay = day => inCalendar(day) ? localDate(day, HK_SITE).toISOString().slice(0, 10) : null;
  function verifyNight(jobOrId, snapshot) {
    const id = typeof jobOrId === "string" ? jobOrId : jobOrId?.id;
    const job = NIGHT_JOBS.find(item => item.id === id);
    if (!job) throw new RangeError("Unknown night mission");
    const result = { okay: false, siteMatch: false, targetMatch: false, dateMatch: false,
      nightOkay: false, heightOkay: false, altitude: null, sunAltitude: null, score: 0, kind: "open" };
    if (!snapshot || !inCalendar(snapshot.day)) return result;
    result.siteMatch = snapshot.siteId === HK_SITE.id;
    result.targetMatch = snapshot.target === job.target;
    result.dateMatch = localDay(snapshot.day) === job.date;
    const site = sites.find(item => item.id === snapshot.siteId);
    if (site && SKY_IDS.has(snapshot.target)) {
      const observer = observerAt(snapshot.day, site);
      result.altitude = degrees(observe(snapshot.target, observer).altitude);
      result.sunAltitude = degrees(observe("sun", observer).altitude);
      result.heightOkay = result.altitude >= 25;
      result.nightOkay = result.sunAltitude <= -6;
    }
    result.okay = result.siteMatch && result.targetMatch && result.dateMatch && result.heightOkay && result.nightOkay;
    result.kind = !result.siteMatch ? "site" : !result.targetMatch ? "target" : !result.dateMatch ? "date"
      : !result.nightOkay ? "daylight" : !result.heightOkay ? "low" : "complete";
    if (result.okay) {
      const elevation = Math.round(clamp((result.altitude - 25) / 65, 0, 1) * 70);
      const darkness = Math.round(clamp((-result.sunAltitude - 6) / 12, 0, 1) * 30);
      result.score = 100 + elevation + darkness;
    }
    return result;
  }

  function cleanProgress(raw) {
    const state = { version: 1, stamps: [], bestCourier: 0, courier: null, nightScores: {}, nightIndex: 0 };
    if (!raw || raw.version !== 1) return state;
    if (Array.isArray(raw.stamps)) state.stamps = PLANET_IDS.filter(id => raw.stamps.includes(id));
    if (Number.isInteger(raw.bestCourier) && (raw.bestCourier === 0
      || raw.bestCourier >= 500 && raw.bestCourier <= 750 && raw.bestCourier % 50 === 0)) state.bestCourier = raw.bestCourier;
    const run = CourierRun.restore(raw.courier);
    if (run) {
      state.courier = run.toJSON();
      if (run.done) state.bestCourier = Math.max(state.bestCourier, run.score);
    }
    if (raw.nightScores && typeof raw.nightScores === "object") {
      for (const job of NIGHT_JOBS) {
        const score = Object.hasOwn(raw.nightScores, job.id) ? raw.nightScores[job.id] : null;
        if (Number.isInteger(score) && score >= 100 && score <= 200) state.nightScores[job.id] = score;
      }
    }
    state.nightIndex = Number.isInteger(raw.nightIndex) && raw.nightIndex >= 0 && raw.nightIndex < NIGHT_JOBS.length
      ? raw.nightIndex : Math.max(0, NIGHT_JOBS.findIndex(job => !state.nightScores[job.id]));
    return state;
  }
  function readProgress(value) {
    try { return cleanProgress(typeof value === "string" ? JSON.parse(value) : null); }
    catch { return cleanProgress(null); }
  }

  class ExpeditionLog {
    constructor(storage = null) {
      this.storage = storage;
      this.state = cleanProgress(null);
      try { if (storage) this.state = readProgress(storage.getItem(STORAGE_KEY)); }
      catch { this.storage = null; }
    }
    save() {
      if (!this.storage) return;
      try {
        // Keep collections and best scores from another open copy. The active
        // route is deliberately local to this tab, so a remote write cannot move it.
        const other = readProgress(this.storage.getItem(STORAGE_KEY));
        this.state.stamps = PLANET_IDS.filter(id => this.state.stamps.includes(id) || other.stamps.includes(id));
        this.state.bestCourier = Math.max(this.state.bestCourier, other.bestCourier);
        for (const job of NIGHT_JOBS) {
          const best = Math.max(this.state.nightScores[job.id] || 0, other.nightScores[job.id] || 0);
          if (best) this.state.nightScores[job.id] = best;
        }
        this.storage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch { this.storage = null; }
    }
    stamp(id) {
      if (!PLANET_IDS.includes(id) || this.state.stamps.includes(id)) return false;
      this.state.stamps = PLANET_IDS.filter(body => body === id || this.state.stamps.includes(body));
      this.save();
      return true;
    }
    collect(snapshot) {
      if (!snapshot?.available) return { ok: false, kind: "offline" };
      if (!PLANET_IDS.includes(snapshot.selected)) return { ok: false, kind: "choose" };
      if (snapshot.following !== snapshot.selected) return { ok: false, kind: "follow" };
      if (!snapshot.paused) return { ok: false, kind: "pause" };
      const added = this.stamp(snapshot.selected);
      return { ok: added, kind: added ? "stamp" : "duplicate", id: snapshot.selected };
    }
    rememberRun(run) {
      if (!(run instanceof CourierRun)) throw new RangeError("Invalid courier run");
      this.state.courier = run.toJSON();
      if (run.done) this.state.bestCourier = Math.max(this.state.bestCourier, run.score);
      this.save();
    }
    rememberNight(job, snapshot) {
      const result = verifyNight(job, snapshot);
      if (result.okay) {
        const id = typeof job === "string" ? job : job.id;
        this.state.nightScores[id] = Math.max(this.state.nightScores[id] || 0, result.score);
        this.save();
      }
      return result;
    }
    setNightIndex(index) {
      if (!Number.isInteger(index) || index < 0 || index >= NIGHT_JOBS.length) return false;
      this.state.nightIndex = index;
      this.save();
      return true;
    }
  }

  function mountExpedition(doc, win, api) {
    const host = doc.getElementById("expedition-host"), skyHost = doc.getElementById("sky-mission-host");
    if (!host || !skyHost) return { update() {} };
    let storage;
    try { storage = win.localStorage; } catch { /* File URLs can deny local storage. */ }
    const log = new ExpeditionLog(storage);
    let run = CourierRun.restore(log.state.courier), mode = null, nightActive = false;
    let nightCacheKey = "", nightAssessment = null, courierNotice = "", courierNoticeKey = "";
    const el = (tag, className, text) => {
      const node = doc.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const write = (node, text) => { if (node.textContent !== text) node.textContent = text; };
    const button = (text, action, extra = "") => {
      const node = el("button", "exp-button " + extra, text);
      node.type = "button";
      node.addEventListener("click", action);
      return node;
    };
    const status = () => { const node = el("p", "exp-feedback"); node.setAttribute("role", "status"); return node; };
    const bodyName = id => NAMES[id] || "未選擇";
    const dateLabel = job => job.date.replace(/-/g, " / ");
    const snapshot = () => api.snapshot() || {};
    const getJob = () => NIGHT_JOBS[log.state.nightIndex];
    const hasNight = job => Boolean(log.state.nightScores[job.id]);

    host.classList.add("exp-panel");
    host.setAttribute("aria-labelledby", "expedition-title");
    const bar = el("div", "exp-bar"), identity = el("div", "exp-identity");
    const eyebrow = el("span", "exp-eyebrow", "HK / AFTER CLASS EXPLORERS");
    const title = el("h2", "", "放學觀星小隊"); title.id = "expedition-title";
    const summary = el("p", "exp-summary");
    identity.append(eyebrow, title, summary);
    const menu = el("div", "exp-menu"); menu.setAttribute("aria-label", "揀一個探索玩法");
    const courierToggle = button("星際速遞", () => chooseMode("courier"));
    const nightToggle = button("九龍塘夜更", () => chooseMode("night"));
    const passportToggle = button("星球護照", () => chooseMode("passport"), "exp-button-quiet");
    for (const [node, id] of [[courierToggle, "courier"], [nightToggle, "night"], [passportToggle, "passport"]]) {
      node.setAttribute("aria-expanded", "false"); node.setAttribute("aria-controls", "exp-mode-" + id);
    }
    menu.append(courierToggle, nightToggle, passportToggle);
    bar.append(identity, menu);
    const details = el("div", "exp-details"); details.hidden = true;
    const storageStatus = el("p", "exp-storage");

    const courier = el("section", "exp-mode"), courierTitle = el("h3", "exp-mode-title");
    courier.id = "exp-mode-courier";
    courierTitle.tabIndex = -1;
    const courierMeta = el("p", "exp-meta"), clue = el("p", "exp-clue");
    const route = el("ol", "exp-route"); route.setAttribute("aria-label", "速遞五站進度");
    const stops = Array.from({ length: 5 }, () => { const node = el("li", "exp-route-stop"); route.append(node); return node; });
    const selectedStatus = el("p", "exp-current");
    const courierActions = el("div", "exp-actions");
    const courierFollow = button("跟住已選星球", () => { api.followSelected(); update(); });
    const deliver = button("交件", () => submitDelivery(), "exp-button-primary");
    const next = button("下一站 →", () => nextDelivery(), "exp-button-primary");
    const replay = button("再開一條路線", () => {
      run = new CourierRun(); log.rememberRun(run);
      write(courierMessage, "新一輪五站已出發。今次五個目的地都唔同，滿分 750。");
      update(); courierTitle.focus({ preventScroll: true });
    });
    courierActions.append(courierFollow, deliver, next, replay, button("返星圖揀星", () => api.focusMap(), "exp-button-quiet"));
    const courierMessage = status();
    const courierHelp = el("p", "exp-help", "睇線索 → 喺星圖或索引揀星 → 跟隨 → 交件。每站 100 分，第一次送啱加 50；唔計時，唔使急。");
    courier.append(courierMeta, courierTitle, clue, route, selectedStatus, courierActions, courierMessage, courierHelp);

    const night = el("section", "exp-mode"), nightTitle = el("h3", "exp-mode-title");
    night.id = "exp-mode-night";
    nightTitle.tabIndex = -1;
    const nightMeta = el("p", "exp-meta"), nightSetup = el("p", "exp-clue"), nightHint = el("p", "exp-help");
    const nightRoute = el("ol", "exp-route"); nightRoute.setAttribute("aria-label", "三晚觀測進度");
    const nightStops = NIGHT_JOBS.map(() => { const node = el("li", "exp-route-stop"); nightRoute.append(node); return node; });
    const nightActions = el("div", "exp-actions");
    const launchNight = button("去觀測台開始", openNight, "exp-button-primary");
    const mainNextNight = button("下一晚 →", nextNight);
    nightActions.append(launchNight, mainNextNight);
    const nightExplanation = el("p", "exp-help", "揀一個太陽低過 −6°、目標高過 25° 嘅時段，再提交觀測。每題 100–200 分，較高目標同較深夜色可加分；重玩只保留最佳紀錄。");
    night.append(nightMeta, nightTitle, nightSetup, nightRoute, nightHint, nightActions, nightExplanation);

    const passport = el("section", "exp-mode"), passportTitle = el("h3", "exp-mode-title", "八個世界，一本護照");
    passport.id = "exp-mode-passport";
    passportTitle.tabIndex = -1;
    const passportHelp = el("p", "exp-help", "自由探索都可以儲印章：揀一粒行星、跟住佢，再暫停定格，就可以蓋章。速遞送啱亦會自動蓋章。");
    const stampGrid = el("div", "exp-stamps"), stampRefs = new Map();
    for (const body of planets) {
      const tile = el("div", "exp-stamp"), globe = el("span", "exp-globe");
      globe.setAttribute("aria-hidden", "true"); globe.style.setProperty("--exp-tint", body.tint);
      const name = el("strong", "", NAMES[body.id]), english = el("small", "", body.name), mark = el("span", "exp-stamp-mark");
      tile.append(globe, name, english, mark); stampGrid.append(tile); stampRefs.set(body.id, { tile, mark });
    }
    const stampState = el("p", "exp-current"), stampActions = el("div", "exp-actions");
    const stampFollow = button("跟住已選星球", () => { api.followSelected(); update(); });
    const stampPause = button("暫停定格", () => { api.pause(); update(); });
    const stampButton = button("蓋今站印章", () => {
      const result = log.collect(snapshot());
      const messages = { offline: "3D 畫面恢復後就可以繼續蓋章。", choose: "先喺星圖或索引揀一粒行星。",
        follow: "先跟住已選行星，再暫停定格。", pause: "按「暫停定格」先可以蓋章。",
        duplicate: bodyName(result.id) + "已經蓋過章，下一站再見！",
        stamp: bodyName(result.id) + "到埗！護照已蓋章。" };
      write(stampMessage, messages[result.kind]); update();
    }, "exp-button-primary");
    stampActions.append(stampFollow, stampPause, stampButton, button("返星圖揀星", () => api.focusMap(), "exp-button-quiet"));
    const stampMessage = status();
    passport.append(passportTitle, passportHelp, stampGrid, stampState, stampActions, stampMessage);
    details.append(courier, night, passport, storageStatus);
    host.append(bar, details);

    // On a phone the planet index sits below the map. Keep the active clue and
    // handoff within reach there, without scrolling back past the whole scene.
    const dock = el("section", "exp-dock"); dock.hidden = true;
    dock.setAttribute("aria-label", "速遞隨身提示");
    const dockCopy = el("div", "exp-dock-copy"), dockClue = el("p", "exp-dock-clue"), dockState = el("p", "exp-dock-state");
    dockCopy.append(dockClue, dockState);
    const dockAction = button("交件", () => {
      if (!run) return;
      if (run.resolved) nextDelivery(true);
      else if (snapshot().following !== snapshot().selected) { api.followSelected(); update(); }
      else submitDelivery(true);
    }, "exp-button-primary");
    const dockDetail = button("完整線索", () => {
      host.scrollIntoView?.({ block: "start", behavior: "smooth" });
      courierTitle.focus({ preventScroll: true });
    }, "exp-button-quiet");
    const dockActions = el("div", "exp-dock-actions"); dockActions.append(dockAction, dockDetail);
    dock.append(dockCopy, dockActions); doc.body.append(dock);

    skyHost.classList.add("exp-sky-mission"); skyHost.hidden = true;
    const skyHeading = el("h3", "exp-mode-title"), skySetup = el("p", "exp-help");
    const setupStatus = el("p", "exp-setup-status");
    const lamps = el("div", "exp-conditions");
    function makeCondition(label, explanation) {
      const tile = el("div", "exp-condition"), title = el("strong", "", label), value = el("span", "exp-condition-value");
      const note = el("small", "", explanation), indicator = el("span", "exp-condition-state");
      tile.append(title, value, indicator, note); lamps.append(tile);
      return { tile, value, indicator };
    }
    const darknessLamp = makeCondition("天空夠暗", "太陽高度 ≤ −6°");
    const altitudeLamp = makeCondition("目標夠高", "目標高度 ≥ 25°");
    const skyActions = el("div", "exp-actions");
    const submitNight = button("提交觀測", () => {
      const job = getJob(), result = log.rememberNight(job, api.skySnapshot());
      write(skyFeedback, result.okay ? "觀測成功！今次 " + result.score + " 分；本題最佳 "
        + log.state.nightScores[job.id] + " 分。" + (Object.keys(log.state.nightScores).length === 3 ? " 三晚夜更全部完成！" : " 可以再試高分，或者去下一晚。")
        : nightFailure(result, job));
      skyFeedback.classList.toggle("is-success", result.okay);
      update();
    }, "exp-button-primary");
    const skyNext = button("下一晚 →", nextNight);
    const resetNight = button("返指定日期與目標", openNight, "exp-button-quiet");
    skyActions.append(submitNight, skyNext, resetNight);
    const skyFeedback = status();
    const skyHint = el("p", "exp-help");
    const modelNote = el("p", "exp-model-note", "呢度判斷模擬觀測條件；天氣、光害同地面遮擋唔計分。");
    skyHost.append(skyHeading, skySetup, setupStatus, lamps, skyHint, skyActions, skyFeedback, modelNote);

    function chooseMode(nextMode) {
      mode = mode === nextMode ? null : nextMode;
      if (mode === "courier" && !run) { run = new CourierRun(); log.rememberRun(run); }
      if (mode === "night") nightActive = true;
      update();
    }
    function nextDelivery(fromDock = false) {
      if (!run?.next()) return;
      log.rememberRun(run);
      write(courierMessage, "下一站開車！睇線索，再喺星圖揀收件行星。");
      courierMessage.classList.remove("is-success");
      courierNotice = "";
      update();
      (fromDock ? dockAction : courierTitle).focus({ preventScroll: true });
    }
    function submitDelivery(fromDock = false) {
      if (!run) return;
      const current = snapshot(), result = run.submit(current);
      courierNoticeKey = [current.selected, current.following].join("/");
      courierNotice = result.kind === "wrong" ? "唔係" + bodyName(result.selected) + "，再讀線索試吓；今站仍有 100 分。" : "";
      const messages = { resolved: "今站已經交咗件，去下一站啦。", offline: "3D 畫面恢復後就可以繼續送件。",
        choose: "先喺星圖揀一粒行星。", follow: "先按「跟住已選星球」，到埗之後再交件。",
        wrong: "今站唔係" + bodyName(result.selected) + "。再讀線索試吓；今站送啱仍有 100 分。" };
      if (result.ok) {
        log.stamp(result.target);
        log.rememberRun(run);
        write(courierMessage, bodyName(result.target) + "簽收！+" + result.points + " 分"
          + (result.firstTry ? "（首試加分）" : "") + "。" + FACTS[result.target]);
      } else {
        if (result.kind === "wrong") log.rememberRun(run);
        write(courierMessage, messages[result.kind]);
      }
      courierMessage.classList.toggle("is-success", result.ok);
      update();
      if (result.ok) (run.done ? replay : fromDock ? dockAction : next).focus({ preventScroll: true });
      if (result.ok && run.done && fromDock) host.scrollIntoView?.({ block: "start", behavior: "smooth" });
    }
    function openNight() {
      nightActive = true;
      const job = getJob();
      write(skyFeedback, "調時間線，留意兩個條件同時達標。");
      skyFeedback.classList.remove("is-success");
      api.openSky({ target: job.target, day: job.day, siteId: HK_SITE.id });
      update();
      skyHost.scrollIntoView?.({ block: "nearest" });
    }
    function nextNight() {
      if (!hasNight(getJob())) return;
      log.setNightIndex((log.state.nightIndex + 1) % NIGHT_JOBS.length);
      nightCacheKey = "";
      openNight();
    }
    function nightFailure(result, job) {
      if (result.kind === "site") return "呢題喺九龍塘交功課；請將觀測站揀返九龍塘。";
      if (result.kind === "target") return "今次要觀測" + NAMES[job.target] + "；請揀返指定目標。";
      if (result.kind === "date") return "今題指定香港日期 " + dateLabel(job) + "；可以按「返指定日期與目標」。";
      if (result.kind === "daylight") return "天空仲太光。再移動時間線，搵太陽低過 −6° 嘅時段。";
      if (result.kind === "low") return "目標仲太貼近地平線。試另一個時間，令佢升到 25° 或以上。";
      return "先開觀測台，再調整預覽時間。";
    }
    function paintCondition(lamp, value, passed, ready) {
      write(lamp.value, value === null ? "—" : value.toFixed(2).replace("-", "−") + "°");
      write(lamp.indicator, !ready ? "檢查設定" : passed ? "✓ 達標" : "未達標");
      lamp.tile.classList.toggle("is-ready", ready);
      lamp.tile.classList.toggle("is-good", ready && passed);
    }
    function updateNight() {
      const job = getJob(), completed = Object.keys(log.state.nightScores).length;
      write(nightMeta, "九龍塘觀測站 · " + completed + " / 3 晚完成");
      write(nightTitle, job.title);
      write(nightSetup, dateLabel(job) + "（香港）· 觀測" + NAMES[job.target]);
      write(nightHint, job.hint);
      mainNextNight.hidden = !hasNight(job);
      write(mainNextNight, log.state.nightIndex === 2 ? "重玩第一晚" : "下一晚 →");
      write(launchNight, hasNight(job) ? "再觀測・刷新分數" : "去觀測台開始");
      for (let i = 0; i < NIGHT_JOBS.length; i++) {
        const item = NIGHT_JOBS[i], passed = hasNight(item);
        write(nightStops[i], (passed ? "✓ " : (i + 1) + " · ") + NAMES[item.target]
          + (passed ? " · " + log.state.nightScores[item.id] + " 分" : ""));
        nightStops[i].classList.toggle("is-done", passed);
        nightStops[i].classList.toggle("is-current", i === log.state.nightIndex);
      }
      const sky = api.skySnapshot();
      skyHost.hidden = !nightActive || !sky;
      if (skyHost.hidden) return;
      const key = [job.id, sky.siteId, sky.target, sky.day].join("/");
      if (key !== nightCacheKey) { nightAssessment = verifyNight(job, sky); nightCacheKey = key; }
      const result = nightAssessment;
      const ready = result.siteMatch && result.targetMatch && result.dateMatch;
      write(skyHeading, "夜更挑戰 · " + job.title);
      write(skySetup, dateLabel(job) + "（香港）· 九龍塘 · " + NAMES[job.target]
        + (hasNight(job) ? " · 最佳 " + log.state.nightScores[job.id] + " 分" : ""));
      write(setupStatus, ready ? "✓ 觀測站、目標同日期正確" : nightFailure(result, job));
      setupStatus.classList.toggle("is-success", ready);
      paintCondition(darknessLamp, result.sunAltitude, result.nightOkay, ready);
      paintCondition(altitudeLamp, result.altitude, result.heightOkay, ready);
      write(skyHint, job.hint);
      submitNight.disabled = !sky || !inCalendar(sky.day);
      skyNext.hidden = !hasNight(job);
      write(skyNext, log.state.nightIndex === 2 ? "重玩第一晚" : "下一晚 →");
    }
    function update() {
      const current = snapshot(), count = log.state.stamps.length, nightCount = Object.keys(log.state.nightScores).length;
      write(summary, "護照 " + count + "/8 · 夜更 " + nightCount + "/3 · 速遞最高 " + log.state.bestCourier + " 分");
      write(passportToggle, "星球護照 " + count + "/8");
      for (const [node, id] of [[courierToggle, "courier"], [nightToggle, "night"], [passportToggle, "passport"]]) {
        node.setAttribute("aria-expanded", String(mode === id));
        node.classList.toggle("is-active", mode === id);
      }
      details.hidden = mode === null;
      courier.hidden = mode !== "courier"; night.hidden = mode !== "night"; passport.hidden = mode !== "passport";
      write(storageStatus, log.storage ? "護照、最佳分數同進度會保留喺呢個瀏覽器。" : "紀錄暫時保留喺今次頁面；關閉後會重新開始。");
      if (run) {
        write(courierMeta, "星際速遞 · " + run.completed + " / 5 件已簽收 · " + run.score + " / 750 分");
        write(courierTitle, run.done ? "五站送齊，多謝晒！" : "第 " + (run.index + 1) + " 站 · 收件星球喺邊？");
        write(clue, run.done ? "今輪得到 " + run.score + " 分。護照已經記低你到過嘅世界，可以再開一條路線。" : CLUES[run.target]);
        for (let i = 0; i < stops.length; i++) {
          const delivered = i < run.completed;
          write(stops[i], delivered ? "✓ " + bodyName(run.route[i]) : "站 " + (i + 1));
          stops[i].classList.toggle("is-done", delivered);
          stops[i].classList.toggle("is-current", !run.done && i === run.index);
        }
        write(selectedStatus, "而家揀咗：" + bodyName(current.selected) + " · "
          + (current.following === current.selected ? "跟隨中，可以交件" : "未跟隨，請先到埗"));
        selectedStatus.hidden = run.done;
        courierFollow.hidden = deliver.hidden = run.resolved;
        courierFollow.disabled = !current.available;
        deliver.disabled = !current.available;
        next.hidden = !run.resolved || run.done;
        replay.hidden = !run.done;
      }
      const showDock = mode === "courier" && run && !run.done && !current.expanded
        && !doc.querySelector?.("dialog[open]");
      dock.hidden = !showDock;
      doc.body.classList.toggle("exp-courier-dock", Boolean(showDock));
      if (showDock) {
        if (courierNoticeKey !== [current.selected, current.following].join("/")) courierNotice = "";
        write(dockClue, run.resolved ? "✓ " + bodyName(run.target) + "已簽收！準備去下一站。" : "第 " + (run.index + 1) + " 站 · " + CLUES[run.target]);
        write(dockState, courierNotice || run.score + " 分 · 已選" + bodyName(current.selected)
          + (run.resolved ? "" : current.following === current.selected ? " · 跟隨中" : " · 未跟隨"));
        dockState.classList.toggle("is-error", Boolean(courierNotice));
        write(dockAction, run.resolved ? "下一站 →" : current.following === current.selected ? "交件" : "跟隨已選");
        dockAction.disabled = !current.available;
      }
      for (const [id, ref] of stampRefs) {
        const collected = log.state.stamps.includes(id);
        ref.tile.classList.toggle("is-collected", collected);
        ref.tile.setAttribute("aria-label", NAMES[id] + (collected ? "，已蓋章" : "，未蓋章"));
        write(ref.mark, collected ? "✓ 已到埗" : "未到埗");
      }
      const selectedPlanet = PLANET_IDS.includes(current.selected), following = current.following === current.selected;
      const stamped = log.state.stamps.includes(current.selected);
      write(stampState, count === 8 ? "八個行星全部到埗，護照儲齊！" : "而家揀咗：" + bodyName(current.selected) + " · "
        + (stamped ? "已經有印章" : !selectedPlanet ? "請揀行星" : !following ? "下一步：跟隨" : !current.paused ? "下一步：暫停定格" : "可以蓋章"));
      stampFollow.disabled = !current.available || !selectedPlanet;
      stampPause.disabled = !current.available || Boolean(current.paused);
      stampButton.disabled = !current.available || !selectedPlanet || !following || !current.paused || stamped;
      write(stampButton, stamped ? "今站已蓋章" : "蓋今站印章");
      updateNight();
    }
    update();
    return { update };
  }

  function mountHarbourCamera(doc, win) {
    const { HarbourRoll, HARBOUR_SHOTS, FerryRoll, FERRY_SHOTS, FERRY_SPEED_MPS, FERRY_DECK_Y, skyPalette } = dep("fieldwork");
    const { FERRY_LENGTH_M, ferryPosition, sightlineOffset } = common ? require("./hk-geography.js") : root.OrbitAtlas.hkGeography;
    const { harbourView, harbourAimAt } = dep("camera");
    const { HarbourRenderer } = dep("renderer");
    const { project } = dep("math");
    const site = sites.find(item => item.id === "harbour");
    const get = id => doc.getElementById("harbour-" + id);
    const text = (id, value) => { const node = get(id); if (node.textContent !== value) node.textContent = value; };
    const clockText = minute => String(Math.floor(minute / 60)).padStart(2,"0") + ":" + String(minute % 60).padStart(2,"0");
    const canvas = get("view"), finder = get("finder"), dial = get("time"), action = get("action");
    const arrows = { left: [-1,0], right: [1,0], up: [0,1], down: [0,-1] };
    const bests = new Map(), sessions = new Map();
    let transit = false, feedbackKind = "";
    let roll = new HarbourRoll(), renderer = null, view = null, sun = null, printIndex = null;
    const composition = () => printIndex === null ? roll : roll.photos[printIndex];
    const shotMinute = shot => transit ? roll.departure + shot.crossingM / (60 * FERRY_SPEED_MPS) : roll.sunset + shot.offset;
    const waterPhase = cursor => transit ? (cursor-roll.departure)*60 : cursor-roll.sunset;
    function frameClock(cursor) {
      if (!transit) return clockText(Math.floor(cursor));
      const second = Math.floor(cursor * 60 + 1e-7);
      return clockText(Math.floor(second / 60)) + ":" + String(second % 60).padStart(2,"0");
    }
    let viewKey = "", sunKey = "", drag = null, frameId = null, previous = null, visible = true;
    let storage;
    try { storage = win.localStorage; } catch { /* Session scores still work. */ }
    const routeMarks = FERRY_SHOTS.map(shot => {
      const dot = doc.createElement("span");
      dot.style.left = (100 * shot.crossingM / FERRY_LENGTH_M) + "%";
      get("route-line").append(dot);
      return dot;
    });
    const slots = HARBOUR_SHOTS.map((shot, index) => {
      const pin = doc.createElement("span"), tower = doc.createElement("i"), label = doc.createElement("b");
      pin.className = "harbour-pin " + shot.id; label.textContent = shot.short;
      pin.append(tower, label); get("pins").append(pin);
      const slot = doc.createElement("li"), negative = doc.createElement("span"), img = doc.createElement("img");
      const button = doc.createElement("button"), name = doc.createElement("b"), caption = doc.createElement("small");
      button.type = "button";
      negative.className = "harbour-negative " + shot.id; img.alt = ""; img.hidden = true; negative.append(img);
      name.textContent = shot.short; button.append(negative, name, caption); slot.append(button); get("film").append(slot);
      button.addEventListener("click", () => {
        const photo = roll.photos[index];
        if (!photo || roll.phase === "shooting") return;
        printIndex = index;
        feedback(shot.short + " ／ " + frameClock(photo.cursor) + " HKT · " + photo.score + " / 100 分。", "printed");
        update();
      });
      return { pin, label, slot, button, img, caption };
    });

    function bestScore(save = false) {
      const key = (transit ? "orbit-atlas.transit.v1." : "orbit-atlas.afterglow.v1.") + roll.date;
      let best = Math.max(bests.get(key) || 0, save ? roll.score : 0);
      try {
        const stored = Number(storage?.getItem(key));
        if (Number.isInteger(stored) && stored >= 150 && stored <= 300) best = Math.max(best, stored);
        if (save) storage?.setItem(key, String(best));
      } catch { storage = null; }
      bests.set(key, best);
      text("best", best ? "同日最佳 " + best + " / 300" + (storage ? "" : " · 本頁") : "全卷 300 分");
    }

    function placePins(width, height) {
      HARBOUR_SHOTS.forEach((shot, index) => {
        const { pin, label } = slots[index], p = project(shot.roof, view.matrix, width, height);
        const labelled = roll.phase === "ready" || (roll.phase === "shooting" && index === roll.index && (transit || index === 0));
        label.hidden = !labelled; pin.classList.toggle("unlabelled", !labelled);
        pin.hidden = (!labelled && !!renderer) || !p || p.x < 0 || p.x > width || p.y > height;
        if (pin.hidden) return;
        pin.style.left = (100*p.x/width) + "%"; pin.style.top = (100*p.y/height) + "%";
        if (!renderer) {
          const [x,y,z] = shot.roof, base = project([x,y-shot.landmark.heightM,z], view.matrix, width, height);
          const size = base ? Math.max(1, base.y - p.y) : 1;
          pin.style.setProperty("--tower-height", size + "px");
          pin.style.setProperty("--tower-width", Math.max(3, size * 0.21) + "px");
        }
      });
      if (!renderer) {
        const horizon = project([view.forward[0]*4000,0,view.forward[2]*4000], view.matrix, width, height);
        if (horizon) get("waterline").style.top = clamp(100*horizon.y/height,0,100) + "%";
      }
      const line = get("sightline");
      line.hidden = !transit || roll.phase !== "shooting";
      if (!line.hidden) {
        const point = ferryPosition(roll.shot.crossingM);
        const roof = project(roll.shot.roof, view.matrix, width, height);
        const deck = project([point.east,FERRY_DECK_Y,-point.north], view.matrix, width, height);
        if (!roof || !deck) { line.hidden = true; return; }
        const dx = deck.x - roof.x, dy = deck.y - roof.y;
        line.style.left = roof.x + "px"; line.style.top = roof.y + "px";
        line.style.height = Math.hypot(dx,dy) + "px";
        line.style.transform = "rotate(" + Math.atan2(-dx,dy) + "rad)";
      }
    }

    function chartBoat(ferry, width, height) {
      const node = get("chart-boat");
      const x = ferry.east, z = -ferry.north;
      const p = project([x,FERRY_DECK_Y,z], view.matrix, width, height);
      node.hidden = !p || p.x < -70 || p.x > width + 70 || p.y < 0 || p.y > height;
      if (node.hidden) return;
      const bow = project([x+16*ferry.courseEast,FERRY_DECK_Y,z-16*ferry.courseNorth], view.matrix, width, height);
      const roof = project([x,FERRY_DECK_Y+4,z], view.matrix, width, height);
      node.style.left = p.x + "px"; node.style.top = p.y + "px";
      node.style.width = Math.max(8, bow ? 2*Math.abs(p.x-bow.x) : 8) + "px";
      node.style.height = Math.max(4, roof ? 2*Math.abs(p.y-roof.y) : 4) + "px";
    }

    function draw() {
      const width = Math.max(1,canvas.clientWidth), height = Math.max(1,canvas.clientHeight);
      const frame = composition(), index = printIndex ?? roll.index;
      const key = [width,height,frame.bearing,frame.elevation,roll.phase,index,transit].join("/");
      if (key !== viewKey) {
        viewKey = key;
        view = harbourView(frame.bearing, frame.elevation, roll.phase === "ready" ? 96 : roll.shots[index].fov, width/height);
        placePins(width, height);
      }
      const lightMinute = transit ? Math.floor(frame.cursor * 60) / 60 : frame.minute;
      const dayMinute = roll.date + "/" + lightMinute;
      if (dayMinute !== sunKey) {
        sunKey = dayMinute;
        const sight = observe("sun", observerAt(roll.midnight + lightMinute / 1440, site));
        const level = Math.cos(sight.altitude);
        sun = [level*Math.sin(sight.azimuth), Math.sin(sight.altitude), -level*Math.cos(sight.azimuth)];
        if (!renderer) {
          const palette = skyPalette(degrees(sight.altitude));
          finder.style.background = "linear-gradient(" + palette.top + "," + palette.bottom + ")";
        }
      }
      const boat = roll.ferryAt(frame.cursor);
      if (renderer) renderer.draw(view, sun, waterPhase(frame.cursor), width, height, win.devicePixelRatio || 1, boat, roll.climate);
      else chartBoat(boat, width, height);
    }

    function instruments() {
      const shooting = roll.phase === "shooting", result = roll.assess(), frame = composition();
      text("clock", frameClock(frame.cursor) + " HKT");
      text("angles", frame.bearing.toFixed(1) + "° / " + (frame.elevation >= 0 ? "+" : "") + frame.elevation.toFixed(1) + "°");
      if (transit) {
        const shot = roll.shots[printIndex ?? roll.index];
        const offset = printIndex === null ? result.offsetM : sightlineOffset(roll.ferryAt(frame.cursor), shot.bearingDeg);
        const gap = Math.abs(offset), inside = gap <= shot.gateM + 1e-7;
        text("offset", (inside ? "入線 ✓" : offset > 0 ? "未到" : "過咗") + " · " + gap.toFixed(1) + " m");
        get("needle").style.left = clamp(50 + 50*offset/75, 1, 99) + "%";
        const metres = clamp((frame.cursor-roll.departure)*60*FERRY_SPEED_MPS, 0, FERRY_LENGTH_M);
        get("route-boat").style.left = (100*metres/FERRY_LENGTH_M) + "%";
        text("distance", Math.round(metres) + " / " + Math.round(FERRY_LENGTH_M) + " m");
      } else {
        dial.value = String(frame.minute);
        dial.setAttribute("aria-valuetext", clockText(frame.minute) + " 香港時間");
      }
      get("reticle").classList.toggle("locked", shooting && result.score > 0);
      if (shooting) {
        const horizontal = (result.dx >= 0 ? "右 " : "左 ") + Math.abs(result.dx).toFixed(1) + "°";
        const vertical = (result.dy >= 0 ? "上 " : "下 ") + Math.abs(result.dy).toFixed(1) + "°";
        const aim = result.framed ? "構圖 ✓" : horizontal + " · " + vertical;
        const timing = transit ? (result.aligned ? "船入線 ✓" : "等船過線")
          : result.timed ? "光線 ✓" : result.minutes < 0 ? "早咗 " + -result.minutes + " 分" : "遲咗 " + result.minutes + " 分";
        text("guide", roll.shot.short + " ／ " + aim + " · " + timing);
      } else if (roll.phase === "missed" && printIndex === null) text("guide", "船已過線 · 可以重試呢一格");
      else text("guide", roll.phase === "ready" ? "尖沙咀望向港島" : "已沖印 ／ " + roll.shots[printIndex ?? roll.index].short);
    }

    function ferryBrief(ready, complete, shot) {
      text("assignment", ready ? "一船三景" : complete ? "船塔合照，齊卷" : "過鏡 · " + shot.short);
      if (ready) {
        text("clue", "模擬渡輪喺 " + clockText(roll.departure) + " 離開尖沙咀。將樓冠同船身一齊放入相框，影齊三次過鏡。");
      } else if (complete) {
        text("clue", "三次過鏡合共 " + roll.score + " / 300 分。撳底片可以重睇渡輪經過樓底嗰一秒。");
      } else {
        text("clue", "將準星放喺虛線中間。船中心去到線左右 " + shot.gateM + " m 內就按快門。構圖中心 "
          + shot.bearingDeg.toFixed(1) + "° ／ +" + shot.elevationDeg.toFixed(1) + "°。");
      }
    }

    function update() {
      const ready = roll.phase === "ready", shooting = roll.phase === "shooting", complete = roll.phase === "complete";
      const index = printIndex ?? roll.index, shot = roll.shots[index], target = shotMinute(shot);
      text("mode", (renderer ? "T6" : "方位輔助圖") + " ／ " + (ready ? "觀景台" : "第 " + (index+1) + " 格"));
      text("count", roll.photos.length + " / 3");
      get("score").hidden = !roll.photos.length;
      text("score", roll.score + " 分");
      get("roofs").setAttribute("aria-pressed", String(!transit));
      get("transit").setAttribute("aria-pressed", String(transit));
      get("route").hidden = get("passage").hidden = !transit;
      get("sun-dial").hidden = transit;
      finder.classList.toggle("in-transit", transit);
      get("step").hidden = !transit || !shooting || roll.playing;
      get("step").disabled = get("step").hidden;
      if (transit) {
        ferryBrief(ready, complete, shot);
        text("instructions", "點虛線中間或拖動構圖，船入線時按空格拍攝。方向鍵調校，Shift 微調。按 P 定格，再按句號或「行 1 秒」逐秒候船。");
        get("gate-band").style.width = (100 * shot.gateM / 75) + "%";
        routeMarks.forEach((marker,i) => marker.classList.toggle("active", i === index));
      } else {
        text("assignment", ready ? "一卷維港暮色" : complete ? "三張相，已收齊" : shot.light + " · " + shot.short);
        text("clue", ready ? "由金色餘暉影到華燈初上。揀一日，跟住天文台嘅日落時間出發。"
          : complete ? "今卷得 " + roll.score + " / 300 分。撳底片重睇每張相，或者換個日期影另一場日落。"
          : shot.clue + " 高約 " + shot.landmark.heightM + " m，距離 " + (shot.distanceM/1000).toFixed(2) + " km。瞄準 "
            + shot.bearingDeg.toFixed(1) + "° ／ +" + shot.elevationDeg.toFixed(1) + "°。");
        text("instructions", "點樓頂置中，或拖動畫面。方向鍵每下 1°，按住 Shift 微調 ¼°，空格拍攝。拖時間尺可以停錶。");
        text("window", "目標 " + clockText(target) + " ±" + shot.timeTolerance + " 分");
        dial.min = String(target - 8); dial.max = String(target + 8);
        const band = 100 * shot.timeTolerance / (roll.lastMinute - roll.firstMinute);
        get("track").style.setProperty("--start", (50-band) + "%");
        get("track").style.setProperty("--end", (50+band) + "%");
      }
      text("climate", roll.climate.month + " 月平均雲量 " + roll.climate.cloudPct + "% · 相對濕度 " + roll.climate.meanRHPct + "%");
      text("sunset", clockText(roll.sunset) + " HKT");
      text("action-text", ready ? (transit ? "開始候船" : "裝菲林，開始") : complete ? "再影一卷"
        : shooting ? "按快門" : roll.phase === "missed" ? "重試呢一格" : "下一張 →");
      text("hold", roll.playing ? "定格" : "走時");
      get("hold").setAttribute("aria-pressed", String(!roll.playing));
      get("hold").disabled = !shooting; dial.disabled = transit || !shooting;
      get("date").value = roll.date; get("date").disabled = !ready && !complete;
      for (const id of Object.keys(arrows)) get(id).disabled = !shooting;
      finder.classList.toggle("is-shooting", shooting);
      finder.classList.toggle("exposed", roll.phase === "proof" || complete);
      get("reticle").hidden = !shooting;
      slots.forEach(({slot,button,caption}, i) => {
        const shot = roll.shots[i], photo = roll.photos[i];
        slot.classList.toggle("current", (shooting && i === roll.index) || i === printIndex);
        button.disabled = !photo || shooting;
        button.setAttribute("aria-pressed", String(i === printIndex));
        caption.textContent = photo ? photo.score + " 分" : frameClock(shotMinute(shot));
        button.setAttribute("aria-label", shot.short + "，" + (photo ? "重睇相片，" + photo.score + " 分" : caption.textContent + " 待拍"));
      });
      draw(); instruments();
    }

    function feedback(message, kind = "") {
      text("feedback", message);
      feedbackKind = kind;
      get("feedback").className = "harbour-feedback" + (kind ? " " + kind : "");
    }
    function stopFrames() {
      if (frameId !== null) win.cancelAnimationFrame(frameId);
      frameId = null; previous = null;
    }
    function missedPass() {
      drag = null;
      stopFrames();
      feedback("渡輪已過咗" + roll.shot.short + "。重試呢一格，之前影好嘅相會留低。", "miss");
      update();
      if ([canvas,get("hold"),get("step")].includes(doc.activeElement)) action.focus({preventScroll:true});
    }
    let lastReading = -Infinity;
    function tick(now) {
      frameId = null;
      if (!roll.playing || !visible || doc.hidden) { previous = null; return; }
      if (doc.body.classList.contains("map-expanded") || doc.querySelector?.("dialog[open]")) { pause(); return; }
      const before = roll.minute;
      if (previous !== null) roll.advance((now-previous)/1000);
      previous = now;
      if (roll.phase === "missed") { missedPass(); return; }
      draw();
      if (roll.minute !== before || (transit && now-lastReading >= 80)) { instruments(); lastReading = now; }
      frameId = win.requestAnimationFrame(tick);
    }
    function schedule() {
      stopFrames();
      lastReading = -Infinity;
      if (roll.playing && visible && !doc.hidden) frameId = win.requestAnimationFrame(tick);
    }
    function pause() {
      drag = null; stopFrames();
      if (roll.playing) { roll.playing = false; update(); }
    }
    function refreshPrints() {
      slots.forEach(({img}, i) => {
        const thumbnail = roll.photos[i]?.thumbnail;
        img.hidden = !thumbnail;
        if (thumbnail) img.src = thumbnail;
        else img.removeAttribute?.("src");
      });
    }
    function newRoll(date) {
      stopFrames(); drag = null; printIndex = null;
      roll = transit ? new FerryRoll(date) : new HarbourRoll(date);
      refreshPrints();
      feedback(transit ? "影齊渡輪經過三座塔嘅一刻。每張最高 100 分，船身離線距離由 16 m 逐步收窄到 6 m。"
        : "喺指定光線下拍齊三座地標嘅樓頂，每張最高 100 分。");
      bestScore(); update();
    }
    function switchFilm(nextTransit) {
      if (nextTransit === transit) return;
      pause();
      sessions.set(transit, {roll, printIndex, message:get("feedback").textContent, kind:feedbackKind});
      transit = nextTransit;
      const saved = sessions.get(transit);
      if (!saved) { newRoll(roll.date); return; }
      roll = saved.roll; printIndex = saved.printIndex;
      refreshPrints(); feedback(saved.message, saved.kind);
      bestScore(); update();
    }
    get("roofs").addEventListener("click", () => switchFilm(false));
    get("transit").addEventListener("click", () => switchFilm(true));
    function expose() {
      const result = roll.expose();
      if (!result) return;
      if (!result.score) {
        instruments();
        feedback("未入相冊。" + get("guide").textContent + (transit ? "。船距取景線 " + Math.abs(result.offsetM).toFixed(1) + " m。" : "。可以定格，再試一張。"), "miss");
        return;
      }
      stopFrames(); drag = null;
      // Read the accepted exposure synchronously before the default WebGL
      // drawing buffer is discarded. Keep just a small contact print in RAM.
      if (renderer) {
        const w = 288, h = Math.max(1, Math.round(w * canvas.clientHeight / Math.max(1, canvas.clientWidth)));
        renderer.draw(view, sun, waterPhase(roll.cursor), w, h, 1, roll.ferryAt(roll.cursor), roll.climate);
        const img = slots[roll.index].img;
        try { img.src = roll.photos[roll.index].thumbnail = canvas.toDataURL("image/png"); img.hidden = false; } catch { /* Keep the scored print label. */ }
      }
      feedback(roll.shot.short + "已沖印，" + result.score + " / 100 分。偏差 " + result.error.toFixed(1)
        + (transit ? "°，船身離線 " + Math.abs(result.offsetM).toFixed(1) + " m。"
          : "°，相差 " + Math.abs(result.minutes) + " 分鐘。"), "printed");
      if (roll.phase === "complete") bestScore(true);
      printIndex = roll.index;
      update(); action.focus({ preventScroll: true });
    }
    action.addEventListener("click", () => {
      if (roll.phase === "shooting") { expose(); return; }
      if (roll.phase === "complete") newRoll(roll.date);
      printIndex = null;
      roll.begin();
      if (win.matchMedia?.("(prefers-reduced-motion: reduce)").matches) roll.playing = false;
      const shot = roll.shot;
      if (transit) {
        feedback("搵" + shot.short + "，點虛線中間構圖。船身入線 " + shot.gateM + " m 內按快門，可隨時定格。");
      } else {
        const when = shot.offset === 0 ? "日落一刻" : "日落" + (shot.offset < 0 ? "前 " : "後 ") + Math.abs(shot.offset) + " 分鐘";
        feedback(when + "影" + shot.short + "樓頂。準星容許 " + shot.aimTolerance + "°，時間容許前後 " + shot.timeTolerance + " 分鐘。");
      }
      update(); schedule(); canvas.focus({ preventScroll: true });
    });
    dial.addEventListener("input", () => { if (!dial.disabled) { roll.setMinute(Number(dial.value)); schedule(); update(); } });
    get("hold").addEventListener("click", () => {
      if (roll.phase === "shooting") { roll.playing = !roll.playing; schedule(); update(); }
    });
    function stepFerry() {
      if (!transit || roll.phase !== "shooting" || roll.playing) return;
      roll.step();
      if (roll.phase === "missed") missedPass();
      else { draw(); instruments(); }
    }
    get("step").addEventListener("click", stepFerry);
    get("date").addEventListener("change", () => {
      if (get("date").disabled) return;
      const value = get("date").value;
      if (lookupByDate(value)) newRoll(value);
      else { get("date").value = roll.date; feedback("請揀天文台年曆內嘅 2026 年日期。", "miss"); }
    });
    function aim(bearing, elevation) {
      roll.aim(bearing, elevation); draw(); instruments();
    }
    for (const [id,[dx,dy]] of Object.entries(arrows)) get(id).addEventListener("click", () => aim(roll.bearing+dx,roll.elevation+dy));
    doc.addEventListener("keydown", event => {
      if (event.target !== canvas || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (transit && roll.phase === "shooting" && (event.key.toLowerCase() === "p" || event.key === ".")) {
        event.preventDefault();
        if (event.key === ".") stepFerry();
        else if (!event.repeat) get("hold").click();
        return;
      }
      const key = event.key.slice(5).toLowerCase();
      const direction = event.key.startsWith("Arrow") && Object.hasOwn(arrows,key) ? arrows[key] : null;
      if (!direction && event.key !== " ") return;
      event.preventDefault();
      if (roll.phase !== "shooting") return;
      if (direction) {
        const step = event.shiftKey ? .25 : 1;
        aim(roll.bearing+direction[0]*step, roll.elevation+direction[1]*step);
      } else if (!event.repeat) expose();
    });
    canvas.addEventListener("pointerdown", event => {
      if (roll.phase !== "shooting" || drag || event.button !== 0) return;
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, view, moved: false };
    });
    function pointerAim(event, release) {
      if (!drag || event.pointerId !== drag.id) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) { drag = null; return; }
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (Math.hypot(dx,dy) > 4) drag.moved = true;
      if (drag.moved || release) {
        const x = drag.moved ? -2*dx/rect.width : 2*(event.clientX-rect.left)/rect.width-1;
        const y = drag.moved ? 2*dy/rect.height : 1-2*(event.clientY-rect.top)/rect.height;
        const target = harbourAimAt(drag.view, x, y); aim(target.bearing, target.elevation);
      }
      if (release) drag = null;
    }
    canvas.addEventListener("pointermove", event => pointerAim(event, false));
    canvas.addEventListener("pointerup", event => pointerAim(event, true));
    for (const type of ["lostpointercapture","pointercancel"]) canvas.addEventListener(type, event => {
      if (drag?.id === event.pointerId) drag = null;
    });
    function prepare() {
      try { renderer = new HarbourRenderer(canvas); } catch { renderer = null; }
      viewKey = sunKey = "";
      finder.classList.toggle("is-chart", !renderer);
      get("chart-boat").hidden = !!renderer;
      get("waterline").hidden = !!renderer; update();
    }
    canvas.addEventListener("webglcontextlost", event => {
      event.preventDefault(); renderer = null; viewKey = sunKey = "";
      finder.classList.add("is-chart"); get("waterline").hidden = false;
      pause(); update();
    });
    canvas.addEventListener("webglcontextrestored", prepare);
    win.addEventListener("blur", pause);
    doc.addEventListener("visibilitychange", () => { if (doc.hidden) pause(); });
    if (win.ResizeObserver) new win.ResizeObserver(draw).observe(canvas);
    win.addEventListener("resize", draw);
    if (win.IntersectionObserver) new win.IntersectionObserver(entries => {
      visible = entries[entries.length-1].isIntersecting;
      if (!visible) pause();
      else if (roll.playing && frameId === null) schedule();
    }).observe(finder);
    bestScore(); prepare();
  }

  const api = { STORAGE_KEY, HK_SITE, NAMES, CLUES, NIGHT_JOBS, PLANET_IDS, COURIER_IDS,
    buildRoute, CourierRun, localDay, verifyNight, cleanProgress, readProgress, ExpeditionLog, mountExpedition,
    mountHarbourCamera };
  if (common) module.exports = api;
  else (root.OrbitAtlas ||= {}).expedition = api;
})(globalThis);

(function (root) {
  "use strict";
  const {byId, setText} = FoundryPanels;
  const G = FoundryStreet;
  function mount(options) {
    const {session, store} = options;
    let previewMode = "delivery", seenRun = null, tutorial = store.data.tutorial ? -1 : 0;
    let lastBadge = "", audio = null, lastLiveText = "";
    const routeButtons = [], modeButtons = Array.from(document.querySelectorAll("[data-street-mode]"));
    function beep(kind) {
      if (!store.data.sound) return;
      try {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        if (!audio) audio = new Audio();
        if (audio.state === "suspended") audio.resume().catch(() => {});
        const now = audio.currentTime;
        const notes = ({finish:[523,659,784], fail:[220,165], perfect:[784,1046], stamped:[659], ready:[523], boost:[330,660]})[kind] || [440];
        for (let i = 0; i < notes.length; i++) {
          const osc = audio.createOscillator(), gain = audio.createGain(), start = now+i*0.085;
          osc.type = "sine";
          osc.frequency.value = notes[i];
          gain.gain.setValueAtTime(0, start);
          gain.gain.linearRampToValueAtTime(0.045, start+0.012);
          gain.gain.exponentialRampToValueAtTime(0.001, start+0.13);
          osc.connect(gain); gain.connect(audio.destination);
          osc.start(start); osc.stop(start+0.15);
          osc.onended = () => { osc.disconnect(); gain.disconnect(); };
        }
      } catch { /* Sound is optional; every result is also written on screen. */ }
    }
    function storageNote() {
      setText("save-status", store.available ? "路線、印章會自動保留喺呢個瀏覽器" : "自動保存不可用；請用「路線 → 藍圖」複製留底");
      const restore = byId("restore-layout");
      restore.hidden = !store.data.backup || store.data.backup === FoundryBlueprint.encode(options.layout());
      restore.disabled = !options.online();
    }
    function paintRoutes() {
      const list = byId("street-routes");
      const focusedRoute = document.activeElement?.dataset?.challenge;
      list.textContent = "";
      routeButtons.length = 0;
      const items = previewMode === "delivery" ? G.MISSIONS : G.PRECISION;
      for (const [index, challenge] of items.entries()) {
        const button = document.createElement("button");
        button.className = "street-route";
        button.dataset.challenge = challenge.id;
        button.setAttribute("aria-pressed", String(session.mode === previewMode && session.challenge?.id === challenge.id));
        const locked = previewMode === "delivery" && !session.unlocked(index);
        button.disabled = locked || !options.online();
        const n = document.createElement("span"), label = document.createElement("span"), title = document.createElement("strong");
        const area = document.createElement("small"), medal = document.createElement("span");
        n.className = "route-number"; n.textContent = challenge.number;
        title.textContent = challenge.name;
        area.textContent = challenge.area + (locked ? " · 完成上一站解鎖" : " · " + (previewMode === "precision" ? challenge.target.toFixed(2)+" 秒" : "街坊委託"));
        label.className = "route-name"; label.append(title, area);
        medal.className = "route-medals";
        const stars = previewMode === "delivery" ? store.data.medals[challenge.id] || 0 : store.data.precision[challenge.id]?.stars || 0;
        medal.textContent = locked ? "未開" : G.starsText(stars);
        medal.setAttribute("aria-label", locked ? "未解鎖" : stars + " / 3 印章");
        button.append(n, label, medal);
        button.addEventListener("click", () => { if (options.choose(previewMode, challenge.id)) { paintRoutes(); refresh(true); } });
        list.append(button);
        routeButtons.push(button);
      }
      if (focusedRoute) routeButtons.find(button => button.dataset.challenge === focusedRoute && !button.disabled)?.focus();
      const count = Object.values(store.data.medals).reduce((sum, n) => sum+n, 0);
      setText("street-stamps", count + " / 12");
      setText("street-intro", previewMode === "delivery" ? "送妥一單攞一章，再挑戰準時同慳力。由街市一路送上天橋。" : "唔使最快，要啱啱好。調速度，令到站時間貼近交收時間。");
      for (const button of modeButtons) button.setAttribute("aria-pressed", String(button.dataset.streetMode === previewMode));
    }
    for (const button of modeButtons) button.addEventListener("click", () => {
      previewMode = button.dataset.streetMode;
      paintRoutes();
      selected();
    });
    function selected() {
      const c = session.challenge;
      byId("street-contract").hidden = !c || session.mode !== previewMode;
      byId("street-free").hidden = !c;
      if (!c) return;
      setText("contract-area", c.area + " / " + (session.mode === "delivery" ? "街坊速遞" : "準點送餐"));
      setText("contract-title", c.name);
      setText("contract-story", c.story);
      setText("contract-goal", session.mode === "delivery"
        ? "★ 完成　★★ ≤ " + c.deadline.toFixed(2) + " 秒　★★★ 同時用 ≤ " + c.economy + " m/s 起步"
        : "目標 " + c.target.toFixed(2) + " 秒｜誤差 ±0.50 / 0.25 / 0.10 秒：一 / 二 / 三章");
      setText("contract-tip", c.hint + " 本站起步上限 " + c.cap + " m/s。");
      const best = session.mode === "precision" ? store.data.precision[c.id] : null;
      setText("precision-best", best ? "個人最佳誤差 " + best.error.toFixed(3) + " 秒 · " + G.starsText(best.stars) : "");
      setText("contract-launch", session.pending ? "配送途中…" : session.result ? "再送一單" : "出閘送貨");
      byId("contract-launch").disabled = !options.online() || Boolean(session.pending) || options.reviewing();
    }
    function showFeedback(title, detail, good = false) {
      const card = byId("run-feedback");
      card.hidden = false;
      card.classList.toggle("success", good);
      setText("feedback-title", title);
      setText("feedback-detail", detail);
    }
    function failure(state) {
      if (state === "stalled") return "粒珠停咗，已自動回收。加少少出閘速度，或者檢查上斜位。";
      if (state === "timed-out") return session.mode === "free"
        ? "90 秒內未到終點。縮短路線，或者加一塊加速帶。"
        : "90 秒內未到終點。調校起步速度，用重播搵出停低嘅位置。";
      const layout = options.layout();
      if (layout.pieces.includes("jump")) return "跌出軌道。若喺飛躍段失手，用重播睇清楚：差啲到就加速，飛過頭就減速。";
      if (layout.pieces.includes("loop")) return "跌出軌道。迴環頂跌落通常係唔夠力；彎位飛走就試減速。";
      return "跌出軌道。試減低起步速度，或者喺急彎前加煞車帶。";
    }
    function observe() {
      const judged = session.update(), world = options.world(), record = world.timing.lastReplay;
      if (!record || record === seenRun) return;
      seenRun = record;
      const good = record.state === "finished";
      byId("feedback-next").hidden = !(judged && good && session.mode === "delivery");
      if (!byId("feedback-next").hidden) {
        const last = session.challenge === G.MISSIONS[G.MISSIONS.length-1];
        setText("feedback-next", last ? "查看印章 →" : "下一站 →");
      }
      if (judged) {
        if (!good) showFeedback("未送到，再試一次", failure(record.state));
        else if (session.mode === "precision") {
          const delta = judged.delta, when = Math.abs(delta) < 0.0005 ? "準時到達" : (delta < 0 ? "早咗 " : "遲咗 ") + Math.abs(delta).toFixed(3) + " 秒";
          showFeedback(G.starsText(judged.stars) + " · " + when,
            "用時 " + record.time.toFixed(3) + " 秒。" + (judged.stars === 3 ? "三章！交收時間啱啱好。" : "用 ±0.1 微調，再送一次。"), judged.stars > 0);
        } else {
          showFeedback(G.starsText(judged.stars) + " · 外賣送到！", "用時 " + record.time.toFixed(3) + " 秒 · " + judged.speed + " m/s 起步。" +
            (judged.stars === 3 ? "準時又慳力，三章齊晒。" : "再試更準時、更慳力，或者去下一站。"), true);
        }
        paintRoutes();
        selected();
        storageNote();
      } else if (good) showFeedback("到站！ " + record.time.toFixed(3) + " 秒", "去「計時」重播今次路線，或者同你嘅最佳影子再鬥一轉。", true);
      else showFeedback("#" + record.number + " · " + (record.state === "stalled" ? "停低咗" : "未到終點"), failure(record.state));
      beep(good ? "finish" : "fail");
      if (tutorial > 0) {
        if (good) { tutorial = -1; store.data.tutorial = true; store.save(); }
        else tutorial = 1;
      }
      paintGuide();
    }
    function refresh(force = false) {
      observe();
      const c = session.challenge, world = options.world(), ball = session.pending?.ball || world.timing.latest;
      const badge = c ? c.area + " · " + c.name : "自由工房 · 隨你砌";
      if (badge !== lastBadge || force) {
        lastBadge = badge;
        setText("stage-mode", badge);
        setText("stage-goal", c ? session.mode === "precision" ? "目標 " + c.target.toFixed(2) + " 秒" : "目標 ≤ " + c.deadline.toFixed(2) + " 秒" : "調校力度，送粒珠過終點");
        selected();
      }
      const run = ball?.run;
      const live = run?.state === "rolling" ? (options.reviewing() ? "重播中 · 現場暫停" : world.paused ? "已暫停" : "配送中") + " · " + run.time.toFixed(1) + " s" : "";
      if (live !== lastLiveText) { setText("stage-clock", live); lastLiveText = live; }
      if (force) { paintRoutes(); selected(); storageNote(); }
      byId("feedback-retry").disabled = !options.online();
      byId("guide-action").disabled = !options.online();
      byId("quick-follow").disabled = !options.online();
    }
    function reset() {
      seenRun = null;
      byId("run-feedback").hidden = true;
      byId("feedback-next").hidden = true;
      if (tutorial === 2 || tutorial === 3) tutorial = 1;
      paintGuide();
      refresh(true);
    }
    function launched() {
      byId("run-feedback").hidden = true;
      beep("drop");
      if (tutorial === 1) { tutorial = 2; paintGuide(); }
      selected();
      refresh();
    }
    function paintGuide() {
      const panel = byId("first-run");
      panel.hidden = tutorial < 0 || !byId("run-feedback").hidden;
      if (tutorial < 0) return;
      const texts = [
        ["深水埗夜更收件", "由福華街開到北河街街市。睇燈煞車，沿途收齊郵袋。", "開始新手配送"],
        ["1 / 3 · 7 m/s，出閘！", "第一單已經準備好。按下面出閘，睇吓彈珠點樣滾過彎位。", "出閘送貨"],
        ["2 / 3 · 跟住粒珠睇", "按「跟隨」拉近鏡頭。隨時用 P 暫停，或喺右邊揀半速。", "跟住粒珠"],
        ["3 / 3 · 等佢送到終點", "完成會有印章。想睇返路線，去「計時」開重播；F 返回全景。", "知道喇"]
      ];
      const [title, description, action] = texts[tutorial];
      panel.classList.toggle("night-ticket",tutorial === 0);
      byId("collection-feature").hidden = byId("post-feature").hidden = byId("post-map").hidden = byId("post-map-credit").hidden = tutorial !== 0;
      setText("guide-kicker", tutorial === 0 ? "SHAM SHUI PO · LAST COLLECTION" : "街坊帶你行 · QUICK START");
      setText("guide-title", title); setText("guide-description", description); setText("guide-action", action);
    }
    function finishGuide() {
      tutorial = -1; store.data.tutorial = true; store.save(); paintGuide(); storageNote();
    }
    byId("guide-action").addEventListener("click", () => {
      if (tutorial === 0) {
        tutorial = 1;
        options.choose("delivery", "market");
        previewMode = "delivery"; paintRoutes(); paintGuide();
      } else if (tutorial === 1) options.drop();
      else if (tutorial === 2) { options.follow(); tutorial = 3; paintGuide(); }
      else finishGuide();
    });
    byId("guide-dismiss").addEventListener("click", finishGuide);
    byId("tutorial-open").addEventListener("click", () => { tutorial = 0; byId("run-feedback").hidden = true; paintGuide(); });
    byId("restore-layout").addEventListener("click", options.restore);
    byId("quick-follow").addEventListener("click", options.follow);
    byId("street-open").addEventListener("click", () => { options.showPlay(); byId("play-tab").focus(); refresh(true); });
    byId("contract-launch").addEventListener("click", options.drop);
    byId("street-free").addEventListener("click", () => { options.free(); refresh(true); });
    byId("feedback-retry").addEventListener("click", options.retry);
    byId("feedback-close").addEventListener("click", () => { byId("run-feedback").hidden = true; paintGuide(); });
    byId("feedback-replay").addEventListener("click", options.replay);
    byId("feedback-next").addEventListener("click", () => {
      const index = G.MISSIONS.indexOf(session.challenge);
      if (session.mode === "delivery" && index >= 0 && index < G.MISSIONS.length-1) options.choose("delivery", G.MISSIONS[index+1].id);
      else options.showPlay();
      byId("run-feedback").hidden = true;
      previewMode = "delivery";
      paintRoutes(); selected();
    });
    const sound = byId("sound-toggle");
    function soundLabel() {
      sound.setAttribute("aria-pressed", String(store.data.sound));
      sound.textContent = store.data.sound ? "聲效：開" : "聲效：關";
    }
    sound.addEventListener("click", () => { store.data.sound = !store.data.sound; store.save(); soundLabel(); storageNote(); beep("drop"); });
    soundLabel(); paintGuide(); paintRoutes(); storageNote();
    return {refresh, reset, launched, beep};
  }
  root.FoundryStreetPanel = {mount};
})(globalThis);

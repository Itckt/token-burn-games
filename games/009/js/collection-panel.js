(function (root) {
  "use strict";
  const {byId, setText} = root.FoundryPanels;
  const {SERVICES, HANDOFF} = root.FoundryCollection;

  function mount(actions) {
    const hud = byId("collection-hud"), manifest = byId("collection-manifest");
    const stops = byId("collection-stops"), choices = byId("collection-choices");
    const action = byId("collection-action"), replay = byId("collection-replay");
    const boost = byId("collection-boost");
    const zone = byId("collection-zone"), needle = byId("collection-needle");
    action.addEventListener("click", actions.drive);
    boost.addEventListener("click", actions.boost);
    replay.addEventListener("click", actions.replay);
    byId("collection-feature").addEventListener("click", actions.open);
    byId("collection-leave").addEventListener("click", actions.leave);
    byId("collection-to-post").addEventListener("click", actions.post);
    const services = Array.from(choices.querySelectorAll("[data-service]"));
    for (const button of services) button.addEventListener("click", () => actions.select(button.dataset.service));
    let shown = null, rows = [];
    function populate(route) {
      shown = route;
      stops.textContent = "";
      rows = route.checkpoints.map(gate => {
        const li = document.createElement("li"), number = document.createElement("b");
        const address = document.createElement("span"), title = document.createElement("strong");
        const detail = document.createElement("small"), status = document.createElement("output");
        title.textContent = gate.zh; detail.textContent = gate.address;
        address.append(title, detail); number.textContent = String(gate.index + 1).padStart(2,"0");
        li.append(number, address, status); stops.append(li);
        return {li, status};
      });
      setText("collection-length", Math.round(route.playableMetres) + " m 彈珠軌");
    }
    function refresh(route, run, serviceId, record, online, paused, reviewing) {
      hud.hidden = !route?.collection || reviewing;
      manifest.hidden = !route?.collection;
      if (manifest.hidden) return;
      if (route !== shown) populate(route);
      const service = SERVICES[serviceId], live = run?.state === "rolling", result = run && !live;
      for (let i=0; i<rows.length; i++) {
        const mark = run?.marks[i], {li, status} = rows[i];
        const stage = mark ? (mark.collected ? "bag" : "miss") : run?.next?.index===i && live ? "next" : "waiting";
        if (li.dataset.state === stage && li.dataset.time === String(mark?.time)) continue;
        li.dataset.state = stage; li.dataset.time = String(mark?.time);
        status.setAttribute("aria-live","off");
        status.textContent = mark ? (mark.collected ? "✓ " + mark.time.toFixed(1) + " s" : "漏收") :
          stage === "next" ? "下一站" : Math.round(route.checkpoints[i].metres) + " m";
      }
      const best = record ? "最佳 " + record.bags + " 件 · " + record.time.toFixed(2) + " s" : "完成班次可留下首個紀錄";
      setText("collection-record", best);
      setText("collection-service-name", service.name + " · " + service.required + " 件交班");
      byId("collection-to-post").disabled = !online;
      if (hud.hidden) return;
      const phase = !run ? "ready" : result ? "result" : paused ? "paused" : run.dwell > 0 ? "loading" :
        run.braking ? "braking" : run.lateBrake ? "late" : run.brakeNow ? "approach" : "cruise";
      if (hud.dataset.phase !== phase) hud.dataset.phase = phase;
      boost.hidden = !live;
      boost.disabled = !live || !online || paused || run.braking || !run.boosts || run.boostLeft > 0;
      if (live) setText("collection-boost-label", run.boostLeft > 0 ? "加力中" : "加力 ×" + run.boosts);
      choices.hidden = Boolean(live);
      replay.hidden = !result;
      replay.disabled = !online;
      for (const button of services) {
        button.disabled = !online || Boolean(live);
        const pressed = String(button.dataset.service === serviceId);
        if (button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed",pressed);
      }
      byId("collection-instrument").hidden = !live || !run.next;
      action.disabled = !online || Boolean(live && (paused || !run.next));
      setText("collection-count", (run?.bags ?? 0) + " / 4 件");
      let clock = service.deadline ? "限時 " + service.deadline + " s" : "街坊班";
      if (run) {
        const time = run.ball.run.time;
        clock = service.deadline && live ? (time > service.deadline ? "超時 +" : "餘 ") +
          Math.abs(service.deadline-time).toFixed(1) + " s" : time.toFixed(result ? 2 : 1) + " s";
      }
      setText("collection-clock",clock);
      let title, english, verb, hint, call = "";
      if (!run) {
        title = service.deadline ? "限時收齊四件" : "四站收三件";
        english = "FUK WA ST → KI LUNG ST";
        verb = "開出夜班";
        hint = "白針入站區時按 B 或點「煞車」。慢駛收件後會自動提速。直路有兩次加力。";
      } else if (live) {
        const next = run.next;
        title = next?.zh || "返回交收終點";
        english = next ? String(next.index+1).padStart(2,"0") + " / 04 · " + next.en : "FINAL DELIVERY";
        verb = paused ? "已暫停" : run.braking ? "提速" : "煞車";
        hint = paused ? "按 P 繼續今程。" : !next ? "郵袋已點算，越過終點就交班。" :
          phase === "loading" ? "慢駛交收中，收好會自動提速。" : run.braking ? "慢車已開。太早煞車可以再按 B 提速。" :
          run.lateBrake ? "慢車位已過站心，盡快煞車。" : run.brakeNow ? "而家煞車！按 B 或點「煞車」收件。" :
          "白針預計減速後嘅位置，入站區時煞車。";
        if (next) {
          setText("collection-distance",Math.round(Math.abs(run.remaining)) + (run.remaining < 0 ? " m 過站心" : " m 到站心"));
          setText("collection-signal",phase === "loading" ? "交收 " + Math.min(100,Math.floor(100*run.dwell/HANDOFF)) + "%" :
            paused ? "暫停" : run.braking ? "慢車" : run.lateBrake ? "過快" : run.brakeNow ? "● 煞車" :
            run.boostLeft > 0 ? "加力 " + run.boostLeft.toFixed(1) + " s" : "行車");
          const span = 32;
          const forecast = 50 + 50*(run.brakeDistance-run.remaining)/span;
          const left = Math.min(100,Math.max(0,forecast)).toFixed(1) + "%";
          if (needle.style.getPropertyValue("left") !== left) needle.style.setProperty("left",left);
          const width=(100*service.halfBay/span) + "%";
          if (zone.style.getPropertyValue("width") !== width) zone.style.setProperty("width",width);
        }
        const last = run.marks.at(-1);
        if (last) call = (last.collected ? "✓ 已收 " : "× 漏收 ") + last.gate.zh + " · " + last.time.toFixed(1) + " s";
      } else {
        english = run.delivered ? "SHIFT COMPLETE" : "END OF SHIFT";
        title = run.delivered ? (run.bags === 4 ? "四件收齊，收工！" : "郵袋已交收") :
          run.state !== "finished" ? "未到終點" : run.bags < service.required ? "到站，郵袋未齊" : "超時交班";
        verb = "再開一班";
        hint = run.delivered ? best : run.state !== "finished" ? "再開一班，留意站前嘅煞車提示。" :
          run.bags < service.required ? "今班要收 " + service.required + " 件。白針入站區即煞車，保持慢駛到收件。" :
          "特快要喺 " + service.deadline + " 秒內交班。太早慢車可以按 B 再提速。";
      }
      setText("collection-en",english); setText("collection-title",title);
      setText("collection-verb",verb); setText("collection-hint",hint); setText("collection-call",call);
    }
    return {refresh};
  }
  root.FoundryCollectionPanel = {mount};
})(globalThis);

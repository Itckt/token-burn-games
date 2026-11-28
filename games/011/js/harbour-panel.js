(function (root) {
  "use strict";
  const common = typeof module === "object" && module.exports;
  const world = common ? require("./harbour-world.js") : root.Isobar.harbourWorld;
  const voyage = common ? require("./harbour-voyage.js") : root.Isobar.harbourVoyage;
  const history = common ? require("./history.js") : root.Isobar.historyCase;
  const view3d = common ? require("./harbour-view.js") : root.Isobar.harbourView;
  const chart = common ? require("./harbour-chart.js") : root.Isobar.harbourChart;
  const math = common ? require("./math.js") : root.Isobar.math;
  const graphics = common ? require("./renderer.js") : root.Isobar.renderer;
  const keyToHelm = { w: "power", arrowup: "power", s: "brake", arrowdown: "brake", " ": "brake",
    a: "left", arrowleft: "left", d: "right", arrowright: "right" };
  const BEST_KEY = "isobar.harbour.v1";

  function mount({ doc, win, get, all, listen, canSail }) {
    const dialog = get("welcome-dialog"), stage = get("harbour-stage"), canvas = get("harbour-canvas");
    const base = get("harbour-chart-base"), chartCanvas = get("harbour-chart");
    const baseCtx = base.getContext("2d"), chartCtx = chartCanvas.getContext("2d");
    const buttons = all("[data-helm]"), keys = new Map(), fingers = new Map();
    const preview = voyage.create(), best = { practice:0, watch:0 };
    const reduced = win.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let mode = "practice", session = null, renderer = null, data = null, attempted = false;
    let frame = null, stamp = null, nextHud = 0, sizeDirty = true, suspended = false, destroyed = false;
    let width = 1, height = 1, chartView = null, chartRatio = 1, course = null, savedHere = true;
    let aerial = false, roadSign = null;
    const text = (id, value) => { const el = get(id); if (el.textContent !== String(value)) el.textContent = String(value); };
    const show = (id, visible) => { get(id).hidden = !visible; };
    const bearingLabel = a => String(voyage.degrees(a)).padStart(3,"0") + "°";
    const active = () => dialog.open && session?.status === "sailing";

    function readBest() {
      try {
        const stored = JSON.parse(win.localStorage?.getItem(BEST_KEY) || "null");
        for (const key of Object.keys(best)) {
          if (Number.isInteger(stored?.[key]) && stored[key] >= 0 && stored[key] <= 300) best[key] = Math.max(best[key],stored[key]);
        }
        savedHere = Boolean(win.localStorage);
      } catch { savedHere = false; }
    }
    readBest();

    function saveBest() {
      readBest();
      best[mode] = Math.max(best[mode],session.score);
      try {
        win.localStorage.setItem(BEST_KEY,JSON.stringify(best)); savedHere = true;
      } catch { savedHere = false; }
    }

    function clearHelm() {
      keys.clear(); course = null;
      const held = Array.from(fingers.entries());
      fingers.clear();
      for (const [id, button] of held) {
        if (button.hasPointerCapture?.(id)) button.releasePointerCapture(id);
      }
      for (const button of buttons) button.dataset.down = "false";
    }

    function instructions(s) {
      const phase = voyage.phase(s);
      if (phase === "shore") return "前面有岸線、船隻或航區邊界。轉舵駛返開揚水面。";
      if (phase === "brake") return "已入黃圈，按住 ↓ 減至 6 節就會自動取樣。";
      if (phase === "sampling") return "接收到訊號，保持低速留喺圈內。越近浮標中心，定位分越高。";
      const delta = voyage.bearing(s,voyage.route[s.leg])-s.heading;
      const angle = Math.atan2(Math.sin(delta),Math.cos(delta))*180/Math.PI;
      if (voyage.distance(s) < voyage.route[s.leg].radius + 14 && s.groundSpeed > voyage.SAMPLE_SPEED) return "就到浮標，按住 ↓ 提早減速。";
      if (Math.abs(angle)<13) return "船頭已對準。按住 ↑ 加速，近黃圈時按 ↓ 減速。";
      return (angle < 0 ? "向左轉舵" : "向右轉舵") + "，對準黃色浮標再加速。";
    }

    function hud() {
      if (!session) return;
      const s = session, target = voyage.route[s.leg], flow = voyage.drift(s);
      text("harbour-heading",bearingLabel(s.heading)); text("harbour-speed",(s.groundSpeed/voyage.KNOT).toFixed(1)+" kn");
      text("harbour-drift",bearingLabel(flow.direction)+" · "+flow.speed.toFixed(1)+" m/s");
      text("harbour-range",Math.round(voyage.distance(s))+" m ／ 圈半徑 "+target.radius+" m");
      text("harbour-score",s.score+" / 300 分");
      const sec = s.mode === "watch" ? Math.max(0,Math.ceil(voyage.LIMIT-s.elapsed)) : Math.floor(s.elapsed);
      text("harbour-time",(s.mode === "watch" ? "餘時 " : "航程 ")+Math.floor(sec/60)+":"+String(sec%60).padStart(2,"0"));
      get("harbour-time").dataset.urgent = String(s.mode === "watch" && sec <= 15);
      const percent = Math.min(100,Math.round(s.dwell/target.dwell*100)), bar = get("harbour-progress");
      bar.setAttribute("aria-valuenow",String(percent)); bar.style.setProperty("--sample",percent+"%");
      if (s.status === "sailing") text("harbour-guidance",instructions(s));
    }

    function screen() {
      const s = session, sailing = s?.status === "sailing", ended = s?.status === "complete" || s?.status === "expired";
      show("harbour-brief",!s); show("harbour-lab",!s); show("harbour-console",Boolean(s));
      show("harbour-readout",Boolean(s)); show("harbour-helm",sailing); show("harbour-overlay",s && !sailing);
      show("harbour-log",s && !sailing && s.results.length); show("harbour-menu",s && !sailing);
      dialog.setAttribute("aria-labelledby",s ? "harbour-order" : "welcome-title");
      stage.dataset.leg = String(s?.leg || 0);
      get("harbour-start").disabled = !canSail();
      get("harbour-practice").setAttribute("aria-pressed",String(mode==="practice"));
      get("harbour-watch").setAttribute("aria-pressed",String(mode==="watch"));
      text("harbour-best",canSail() ? "最佳航測成績　"+best[mode]+" / 300"+(savedHere ? "" : " · 本頁紀錄") : "完成或退出目前風場任務後，就可以出航。");
      if (!s) return;
      const target = voyage.route[s.leg];
      text("harbour-leg",(s.mode==="watch" ? "當值" : "練習")+"　／　浮標 "+(s.leg+1)+" OF 3");
      text("harbour-order",target.name+" · "+target.en);
      if (s.status === "paused") {
        text("harbour-overlay-title","航程已暫停"); text("harbour-overlay-note","可以慢慢睇清楚海圖，準備好再接手。");
        text("harbour-guidance","船位、計時同取樣進度已保留。"); text("harbour-continue","繼續航行 →");
      } else if (!sailing) {
        const last = s.results.at(-1);
        text("harbour-overlay-title",s.status==="complete" ? "三個浮標收齊！" : s.status==="expired" ? "當值時間到" : target.name+"取樣完成");
        text("harbour-overlay-note",ended ? "已收錄 "+s.results.length+" / 3　·　"+s.score+" / 300 分　·　最佳完整航程 "+best[mode]+" 分" :
          "+"+last.points+" 分　·　平均離標 "+last.error.toFixed(1)+" m　·　取樣航速 "+last.knots.toFixed(1)+" 節");
        text("harbour-continue",ended ? "重新出航 →" : "駛往"+voyage.route[s.leg+1].name+" →");
        text("harbour-guidance",ended ? "定位同船速越穩，取樣得分越高。試吓提早收油，停近浮標中心。" :
          "下一站嘅漂流會加強，採樣圈會細啲。");
      }
      for (let i=0; i<3; i++) {
        const result = s.results[i]; show("harbour-log-"+i,Boolean(result));
        if (result) text("harbour-log-"+i,voyage.route[i].name+"　"+result.points+" 分　·　平均離標 "+result.error.toFixed(1)+" m");
      }
      if (s.results.length) {
        const record = voyage.route[s.results.length-1].record;
        text("harbour-radio","山竹檔案 · "+history.REFERENCE_DAY+" "+history.formatHKT(record.minute,false)+"　"+record.stationName+"錄得"+record.label+" "+
          record.value.toFixed(record.digits)+" "+record.unit+(record.datum==="chart-datum" ? " CD" : "")+"。");
      }
      hud();
    }

    function cancelFrame() {
      if (frame !== null) win.cancelAnimationFrame(frame);
      frame = null; stamp = null; nextHud = 0;
    }
    function schedule() {
      if (frame===null && dialog.open && !doc.hidden && !suspended && !destroyed) frame=win.requestAnimationFrame(paint);
    }
    function resize() {
      sizeDirty = true; schedule();
    }
    function fitCanvases() {
      const box = stage.getBoundingClientRect();
      width = Math.max(1,box.width); height = Math.max(1,box.height);
      const dpr = win.devicePixelRatio || 1;
      const [w,h] = graphics.resolution(width,height,dpr);
      if (canvas.width!==w || canvas.height!==h) { canvas.width=w; canvas.height=h; }
      const chartBox=chartCanvas.getBoundingClientRect(), cw=Math.max(1,chartBox.width), ch=Math.max(1,chartBox.height);
      chartRatio=Math.min(dpr,2,Math.sqrt(1100000/(cw*ch)));
      for (const layer of [base,chartCanvas]) {
        layer.width=Math.max(1,Math.round(cw*chartRatio)); layer.height=Math.max(1,Math.round(ch*chartRatio));
      }
      chartView=chart.fit(cw,ch);
      if (baseCtx) chart.base(baseCtx,chartView,data,chartRatio);
      sizeDirty=false;
    }

    function pin(id, view, x, y, z) {
      const p=math.project(view.vp,[x,y,z],width,height), node=get(id);
      node.hidden=!p.visible || p.x<40 || p.x>width-40 || p.y<32 || p.y>height-16;
      if (!node.hidden) { node.style.left=p.x+"px"; node.style.top=p.y+"px"; }
    }
    function paint(now) {
      frame=null;
      if (!dialog.open || doc.hidden || suspended || destroyed) return;
      if (!data) {
        data = world.load();
        // Label an actual centreline vertex near the Space Museum.
        const anchor = world.metres(world.place("space-museum"));
        let nearest = Infinity;
        for (const r of data.roads) if (r.name === "SALISBURY ROAD") for (const p of r.points) {
          const d = Math.hypot(p[0]-anchor[0],p[1]-anchor[1]);
          if (d < nearest) { nearest = d; roadSign = p; }
        }
      }
      if (!attempted) {
        attempted=true;
        try { renderer=view3d.makeRenderer(canvas,data); } catch { renderer=null; }
        stage.dataset.view=renderer ? "3d" : "chart"; sizeDirty=true;
      }
      if (sizeDirty) fitCanvases();
      const s=session || preview;
      if (active()) {
        const helm={course};
        for (const action of keys.values()) helm[action]=true;
        for (const button of fingers.values()) helm[button.dataset.helm]=true;
        voyage.advance(s,stamp===null ? 0 : Math.max(0,(now-stamp)/1000),helm,data);
        stamp=now;
        if (!active()) {
          if (s.status==="complete") saveBest();
          clearHelm(); stamp=null; screen(); get("harbour-continue").focus({preventScroll:true});
        }
      }
      show("harbour-camera",renderer && (!session || active()));
      if (renderer) {
        const view=view3d.camera(s,width/height,!session,aerial);
        renderer.render(s,view,reduced ? 0 : s.elapsed);
        const target=voyage.route[s.leg];
        text("harbour-target-name",String(s.leg+1).padStart(2,"0")+" · "+target.name+"浮標");
        pin("harbour-target",view,target.x,5.5,target.z);
        pin("harbour-landmark",view,0,45,0);
        if (aerial && roadSign) pin("harbour-road",view,roadSign[0],4,roadSign[1]);
        else show("harbour-road",false);
      } else {
        show("harbour-target",false); show("harbour-landmark",false); show("harbour-road",false);
      }
      if (now >= nextHud || !active()) {
        if (chartCtx) chart.overlay(chartCtx,chartView,s,chartRatio);
        hud(); nextHud=now+80;
      }
      if (active()) schedule();
    }

    function previewMode() {
      cancelFrame(); clearHelm(); session=null;
      screen(); resize();
    }
    function start() {
      if (!canSail() || !dialog.open) return;
      cancelFrame(); clearHelm(); session=voyage.create(mode);
      screen(); resize(); canvas.focus({preventScroll:true});
    }
    function pause() {
      if (!session || !voyage.pause(session)) return;
      cancelFrame(); clearHelm(); screen(); schedule();
      get("harbour-continue").focus({preventScroll:true});
    }
    function proceed() {
      if (!dialog.open || !session) return;
      if (session.status==="complete" || session.status==="expired") { start(); return; }
      if (!voyage.next(session) && !voyage.resume(session)) return;
      cancelFrame(); clearHelm(); screen(); resize(); canvas.focus({preventScroll:true});
    }
    function markButtons() {
      const held=new Set([...keys.values(),...Array.from(fingers.values(),b=>b.dataset.helm)]);
      for (const b of buttons) b.dataset.down=String(held.has(b.dataset.helm));
    }
    function keydown(event) {
      if (!session || !dialog.open || event.altKey || event.metaKey || event.ctrlKey) return false;
      const key=event.key.toLowerCase();
      if (key==="escape" || key==="p") {
        event.preventDefault();
        if (!event.repeat) {
          if (active()) pause();
          else if (session.status==="paused" && key==="p") proceed();
          else if (key==="escape") { previewMode(); get("harbour-start").focus({preventScroll:true}); }
        }
        return true;
      }
      if (!active()) return false;
      let action=keyToHelm[key];
      if (event.target?.tagName==="BUTTON" && (key===" " || key==="enter")) action=event.target.dataset.helm;
      if (!action) return false;
      event.preventDefault(); keys.set(key,action);
      if (action==="left" || action==="right") course=null;
      markButtons(); return true;
    }
    listen(doc,"keyup",e=>{ if (keys.delete(e.key.toLowerCase())) { e.preventDefault(); markButtons(); } });
    for (const button of buttons) {
      listen(button,"pointerdown",e=>{
        if (!active() || e.button>0) return;
        e.preventDefault(); button.setPointerCapture?.(e.pointerId); fingers.set(e.pointerId,button);
        if (button.dataset.helm==="left" || button.dataset.helm==="right") course=null;
        markButtons();
      });
      for (const type of ["pointerup","pointercancel","lostpointercapture"]) listen(button,type,e=>{
        fingers.delete(e.pointerId);
        if (button.hasPointerCapture?.(e.pointerId)) button.releasePointerCapture(e.pointerId);
        markButtons();
      });
    }
    listen(chartCanvas,"pointerdown",e=>{
      if (!active() || !chartView || e.button>0) return;
      const box=chartCanvas.getBoundingClientRect(), p=chart.position(chartView,e.clientX-box.left,e.clientY-box.top);
      course=voyage.bearing(session,p); e.preventDefault(); canvas.focus({preventScroll:true});
    });
    for (const value of ["practice","watch"]) listen(get("harbour-"+value),"click",()=>{
      if (!session) { mode=value; screen(); }
    });
    listen(get("harbour-start"),"click",start);
    listen(get("harbour-pause"),"click",pause);
    listen(get("harbour-camera"),"click",()=>{
      aerial=!aerial;
      get("harbour-camera").setAttribute("aria-pressed",String(aerial));
      text("harbour-camera",aerial ? "返回船景" : "俯瞰街區");
      if (active()) canvas.focus({preventScroll:true});
      schedule();
    });
    listen(get("harbour-continue"),"click",proceed);
    listen(get("harbour-menu"),"click",()=>{ previewMode(); get("harbour-start").focus({preventScroll:true}); });
    listen(dialog,"cancel",e=>{ if (active()) { e.preventDefault(); pause(); } });
    listen(dialog,"close",()=>{ cancelFrame(); clearHelm(); session=null; });
    listen(win,"resize",resize);
    listen(win,"blur",pause);
    listen(doc,"visibilitychange",()=>{ if (doc.hidden) { pause(); cancelFrame(); } else resize(); });
    listen(win,"pagehide",()=>{ suspended=true; pause(); cancelFrame(); });
    listen(win,"pageshow",()=>{ suspended=false; resize(); });
    listen(canvas,"webglcontextlost",e=>{
      e.preventDefault(); renderer?.dispose(); renderer=null; attempted=true;
      stage.dataset.view="chart"; pause(); resize();
    });
    listen(canvas,"webglcontextrestored",()=>{ attempted=false; resize(); });
    function destroy() {
      destroyed=true; clearHelm(); cancelFrame(); renderer?.dispose(); renderer=null;
    }
    return { open:previewMode, keydown, destroy, inVoyage: () => dialog.open && Boolean(session) };
  }
  const api={mount,BEST_KEY};
  if (common) module.exports=api;
  else (root.Isobar ||= {}).harbourPanel=api;
})(globalThis);

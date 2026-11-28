(() => {
  'use strict';
  const {pilot:P, siteData:Site, siteGuide:{mapProjection}, hud:{element, label, clockText}} = Slipwake;
  const byId = id => document.getElementById(id);
  const helmKeys = {KeyW:'ahead', ArrowUp:'ahead', KeyS:'astern', ArrowDown:'astern', KeyA:'port', ArrowLeft:'port', KeyD:'starboard', ArrowRight:'starboard', Space:'brake'};
  const actions = ['ahead','astern','port','starboard','brake'];
  const opposites = {ahead:'astern', astern:'ahead', port:'starboard', starboard:'port'};
  const rad = Math.PI/180;
  const heading = yaw => String(Math.round(P.bearing(yaw)) % 360).padStart(3,'0')+'°';
  const harbour = Site.water.find(f => f.kind === 'harbour');
  const bounds = [0,1].map(i => Math.min(...harbour.coordinates.map(p => p[i])))
    .concat([0,1].map(i => Math.max(...harbour.coordinates.map(p => p[i]))));

  // One north-up plate per instrument, not a redraw of the map database every tick.
  function chart(canvas, compact=false) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return () => {};
    const plate = document.createElement('canvas');
    const w = plate.width = canvas.width, h = plate.height = canvas.height;
    const base = plate.getContext('2d');
    if (!base) return () => {};
    const map = mapProjection(bounds,w,h,compact ? 8 : 20);
    const point = local => map.point(...Site.geographic(local));
    function path(surface,points) {
      surface.beginPath();
      points.forEach(({x,y},i) => { if (i) surface.lineTo(x,y); else surface.moveTo(x,y); });
    }
    base.fillStyle = '#214752'; base.fillRect(0,0,w,h);
    for (const land of Site.landRings) {
      path(base,land.coordinates.map(p => map.point(...p)));
      base.closePath(); base.fillStyle = '#b9b99b'; base.fill();
    }
    const rim = harbour.coordinates.map(p => map.point(...p));
    path(base,rim); base.closePath(); base.fillStyle = '#306570'; base.fill();
    path(base,rim.slice(2)); base.strokeStyle = '#ecd8a5'; base.lineWidth = compact ? 1 : 2; base.stroke();
    // The first two edges bound the game water, not a physical seawall.
    path(base,rim.slice(0,3)); base.setLineDash?.([3,4]); base.strokeStyle = '#8eb2ac'; base.lineWidth = 1; base.stroke();
    if (!compact) {
      base.font = 'bold 13px monospace'; base.fillStyle = '#f5edd6';
      base.fillText('↑ N',8,17); base.fillRect(9,h-9,100*map.scale,2); base.fillText('100 m',9,h-15);
    }
    const calls = P.stops.map(stop => point(stop.target));
    return (run,mark) => {
      ctx.drawImage(plate,0,0);
      const boat = point(run), count = run.calls.length;
      if (mark && !compact) {
        path(ctx,[boat,point(mark)]); ctx.strokeStyle = '#ffd487'; ctx.lineWidth = 1.6; ctx.stroke();
      }
      calls.forEach(({x,y},i) => {
        ctx.beginPath(); ctx.arc(x,y,compact ? 3.3 : 8,0,2*Math.PI);
        ctx.fillStyle = i<count ? '#8fe4bc' : i===count ? '#ffc568' : '#bdcfc5'; ctx.fill();
        if (!compact) {
          ctx.textAlign = 'center'; ctx.font = 'bold 11px monospace'; ctx.fillStyle = '#193e43'; ctx.fillText(String(i+1),x,y+4);
        }
      });
      const a = P.bearing(run.yaw)*rad, dx = Math.sin(a), dy = -Math.cos(a), size = compact ? 5 : 9;
      path(ctx,[{x:boat.x+size*dx,y:boat.y+size*dy},
        {x:boat.x-size*(.62*dx+.52*dy),y:boat.y-size*(.62*dy-.52*dx)},
        {x:boat.x-size*(.62*dx-.52*dy),y:boat.y-size*(.62*dy+.52*dx)}]);
      ctx.closePath(); ctx.fillStyle = '#fffbe4'; ctx.fill(); ctx.lineWidth = 1.3; ctx.strokeStyle = '#173840'; ctx.stroke();
    };
  }
  const helmHelp = 'W / S 前進、倒船；A / D 左、右舵（亦可用方向鍵）。Hold Space to brake and tie up. 畫面按鈕點一下鎖定，再點取消，可以一邊開船一邊轉舵。';
  const mooringHelp = '跟金色水面箭嘴，到框內減速，同碼頭平行（船頭向邊邊都得）。保持煞停 '+P.tieTime+' 秒繫纜。圖上白色船仔係你；北向上，儀表箭嘴就以船首為上。';
  function noticeText(notice) {
    if (notice.kind==='moored') return notice.ref+' 已靠泊 / Made fast';
    return notice.kind==='boundary' ? '浮標界線 / Play limit' : '碰到護舷 / Fender contact';
  }

  class PilotSession {
    constructor(menus,requestFrame,leave,tone) {
      Object.assign(this,{menus,requestFrame,leave,tone,watch:'practice',screen:'idle'});
      this.canvas = byId('arena'); this.originalLabel = this.canvas.getAttribute('aria-label');
      this.ui = Object.fromEntries(['count','clock','watch','leg','ref','range','course','chart','pointer','action','detail','hold','fill','speed','heading','help',...actions].map(k => [k,byId('pilot-'+k)]));
      this.keys = new Set(); this.latched = new Set();
      this.clearInput();
      chart(byId('pilot-ticket-art'),true)(P.create(),null);
      for (const a of actions) this.ui[a].addEventListener('click',() => {
        if (this.screen!=='helm') return;
        const on = !this.latched.has(a);
        this.unlatch(a);
        if (on) this.latched.add(a);
        this.showControls(); this.canvas.focus({preventScroll:true});
      });
      this.ui.help.addEventListener('click',() => { if (this.screen==='helm') this.pause(); });
    }
    held(action) {
      if (this.latched.has(action)) return true;
      for (const code of this.keys) if (helmKeys[code]===action) return true;
      return false;
    }
    showControls() {
      for (const a of actions) {
        this.ui[a].disabled = this.screen!=='helm';
        this.ui[a].setAttribute('aria-pressed',String(this.held(a)));
      }
    }
    unlatch(a) {
      this.latched.delete(a); this.latched.delete(opposites[a]);
      if (a==='brake') { this.latched.delete('ahead'); this.latched.delete('astern'); }
      if (a==='ahead' || a==='astern') this.latched.delete('brake');
    }
    clearInput() {
      this.previous = null; this.accumulated = 0;
      this.keys.clear(); this.latched.clear(); this.showControls();
    }
    up(code) { if (this.keys.delete(code)) this.showControls(); }
    key(e) {
      if (e.code==='Escape' || ((e.code==='Slash' || e.key==='?') && (this.screen==='helm' || this.screen==='pause'))) {
        e.preventDefault(); this.escape(); return;
      }
      if (this.screen!=='helm' || !Object.hasOwn(helmKeys,e.code)) return;
      if (e.code==='Space' && e.target?.tagName==='BUTTON') return;
      e.preventDefault(); this.unlatch(helmKeys[e.code]); this.keys.add(e.code); this.showControls();
    }
    setScreen(screen) {
      this.screen = screen;
      byId('game').dataset.pilotScreen = screen;
      byId('game').classList.toggle('piloting',screen!=='idle');
      this.canvas.setAttribute('aria-label',screen==='idle' ? this.originalLabel : 'Berth Pilot. W and S for ahead and astern, A and D to steer. Hold Space to brake and moor.');
      this.chartAt = -Infinity;
      this.clearInput(); this.requestFrame();
    }
    exit() { this.setScreen('idle'); this.leave(); }
    escape() {
      if (this.screen==='helm') this.pause();
      else if (this.screen==='pause') this.resume();
      else this.exit();
    }
    restore() {
      if (this.screen==='brief') this.brief();
      else if (this.screen==='result') this.result();
      else this.pause();
    }
    brief() {
      this.setScreen('brief');
      const e = element, log = e('section','pilot-log'), group = e('div','pilot-watches'), rule = e('p','pilot-rule');
      group.setAttribute('role','group'); group.setAttribute('aria-label','Watch difficulty');
      const buttons = {};
      const select = id => {
        this.watch = id; this.run = P.create(id); this.chartAt = -Infinity;
        const limits = P.watches[id];
        for (const [key,b] of Object.entries(buttons)) b.setAttribute('aria-pressed',String(key===id));
        label(rule,(limits.limit===null ? '不限時 / No time limit' : limits.limit+' 秒 / Time limit')+' · 靠泊速度 ≤ '+limits.speed+' m/s · 沿岸角度 ±'+limits.angle+'°');
        this.requestFrame();
      };
      for (const [id,watch] of Object.entries(P.watches)) {
        const b = buttons[id] = e('button','',watch.name); b.type = 'button';
        b.addEventListener('click',() => select(id)); group.append(b);
      }
      select(this.watch);
      const list = e('ol','pilot-stops');
      for (const stop of P.stops) {
        const li = e('li'); li.append(e('b','',stop.ref),e('span','',stop.coordinates[1].toFixed(5)+'°N · '+stop.coordinates[0].toFixed(5)+'°E')); list.append(li);
      }
      log.append(e('p','pilot-lead','由 '+P.departure.ref+' 對開出發，依次靠好三個泊位。Make all three calls.'),list,group,rule,
        e('p','',helmHelp),e('p','',mooringHelp),e('small','',Site.meta.attribution+' · ODbL 1.0 · 泊位取自離線地圖。遊戲水域、轉向標及靠泊框只供遊玩，並非航海圖。'));
      this.menus.modal('西環引水 / Berth Pilot',[log],[['開船 · Cast off',() => this.start()],['返回貨場',() => this.exit()]]);
    }
    start() { this.run = P.create(this.watch); this.resume(); }
    resume() { this.setScreen('helm'); this.menus.dismiss(); this.canvas.focus({preventScroll:true}); }
    pause() {
      this.setScreen('pause');
      const log = element('section','pilot-log');
      log.append(element('p','pilot-lead',this.run.calls.length+' / '+P.stops.length+' 已靠泊 · 航程已暫停'),element('p','',helmHelp),element('p','',mooringHelp));
      this.menus.modal('引水暫停 / Paused',[log],[['繼續 · Resume',() => this.resume()],['重新開船',() => this.start()],['返回貨場',() => this.exit()]]);
    }
    result() {
      this.setScreen('result');
      const r = this.run, list = element('ol','pilot-stops'), log = element('section','pilot-log');
      P.stops.forEach((s,i) => {
        const li = element('li'), call = r.calls[i];
        li.append(element('b','',s.ref),element('span','',call ? call.time.toFixed(1)+' s' : '未到 / Not called')); list.append(li);
      });
      log.append(element('p','pilot-lead',P.watches[r.watch].name+' · '+r.elapsed.toFixed(1)+' s · '+r.calls.length+' / '+P.stops.length),list,
        element('p','','碰邊次數 / Contacts: '+r.contacts));
      this.menus.modal(r.phase==='complete' ? '三站靠妥 / Watch complete' : '更期完結 / Time up',[log],
        [['再試 · Retry',() => this.start()],['揀值更',() => this.brief()],['返回貨場',() => this.exit()]]);
    }
    instruments(dock,mark) {
      const ui = this.ui, r = this.run, n = r.calls.length, total = P.stops.length, limits = P.watches[r.watch];
      label(ui.count,n+' / '+total);
      label(ui.watch,limits.limit===null ? '見習 / ELAPSED' : '當值 / LEFT');
      label(ui.clock,clockText(limits.limit===null ? Math.floor(r.elapsed+1e-8) : limits.limit-r.elapsed));
      ui.clock.classList.toggle('urgent',limits.limit!==null && limits.limit-r.elapsed<=15);
      label(ui.speed,(r.speed/P.knot).toFixed(1)+' kn'); label(ui.heading,heading(r.yaw));
      if (!this.paint) this.paint = chart(ui.chart);
      if (r.elapsed-this.chartAt>=.1 || this.chartCount!==n) {
        this.paint(r,mark); this.chartAt = r.elapsed; this.chartCount = n;
      }
      const pct = Math.min(100,Math.round(100*r.hold/P.tieTime));
      ui.hold.hidden = !dock?.inside; ui.fill.style.transform = 'scaleX('+pct/100+')';
      if (ui.hold.getAttribute('aria-valuenow')!==String(pct)) ui.hold.setAttribute('aria-valuenow',String(pct));
      if (!dock) {
        label(ui.ref,'✓'); label(ui.leg,'已完成 / COMPLETE'); label(ui.range,'0 m'); label(ui.course,'');
        label(ui.action,'三站靠妥 / All fast'); label(ui.detail,''); return;
      }
      const toMark = Math.atan2(mark.x-r.x,mark.z-r.z), turning = mark===P.turningMark;
      const target = dock.inside ? r.yaw+dock.angle : toMark;
      const relative = Math.atan2(Math.sin(r.yaw-target),Math.cos(r.yaw-target));
      ui.pointer.style.transform = 'rotate('+relative/rad+'deg)';
      label(ui.leg,'下一泊位 / CALL '+(n+1)+' OF '+total); label(ui.ref,dock.stop.ref); label(ui.range,Math.round(dock.distance)+' m');
      label(ui.course,turning ? '轉向標 / Mark '+heading(toMark)+'T' : '泊位 / Berth '+heading(toMark)+'T');
      const steer = relative*(r.speed<-.25 ? -1 : 1)<0 ? 'A 左舵 / Port' : 'D 右舵 / Starboard';
      const stopping = r.speed*r.speed/(2*P.brakeRate);
      let action, detail;
      if (dock.inside) {
        if (!dock.slow) { action = 'Space 煞停 / Brake'; detail = '已入靠泊框 · Slow alongside'; }
        else if (!dock.aligned) { action = steer; detail = '對齊碼頭 / Align · '+Math.round(Math.abs(dock.angle)/rad)+'°'; }
        else { action = r.hold ? '繫纜中 / Making fast' : '按住 Space / Hold to tie'; detail = (P.tieTime-r.hold).toFixed(1)+' s · '+dock.stop.ref; }
      } else if (!turning && r.speed>limits.speed && dock.distance<=stopping+limits.width) {
        action = 'Space 減速 / Brake now'; detail = '剎停距離約 '+Math.ceil(stopping)+' m · Approach slowly';
      } else {
        action = Math.abs(relative)>.20 ? steer : 'W 開船 / Ahead';
        detail = turning ? '先繞金色轉向標 / Round the mark' : '跟金箭嘴去 '+dock.stop.ref+' / Follow the chevrons';
      }
      if (r.notice && r.elapsed-r.notice.time<1.6 && !dock.ready) {
        action = noticeText(r.notice); detail = r.notice.kind==='moored' ? '下一站 / Next: '+dock.stop.ref : '離開邊線再轉向 / Back clear and turn';
      }
      label(ui.action,action); label(ui.detail,detail);
    }
    frame(time,renderer) {
      const r = this.run, live = this.screen==='helm';
      const dt = live && this.previous!==null ? Math.min(.1,Math.max(0,(time-this.previous)/1000)) : 0;
      this.previous = time;
      if (live) {
        const input = {throttle:Number(this.held('ahead'))-Number(this.held('astern')),
          helm:Number(this.held('starboard'))-Number(this.held('port')),brake:this.held('brake')};
        const step = Slipwake.game.RULES.step;
        this.accumulated += dt;
        while (this.accumulated+1e-9>=step && r.phase==='running') {
          const notice = r.notice;
          P.step(r,input,step); this.accumulated -= step;
          if (r.notice!==notice) {
            const moored = r.notice.kind==='moored';
            this.tone(moored ? 440 : 280,moored ? 880 : 195); label(byId('announcer'),noticeText(r.notice));
          }
        }
      }
      const dock = P.approach(r), mark = P.nextMark(r);
      this.instruments(dock,mark); renderer.renderPilot(r,dt,this.screen==='brief',dock,mark);
      if (live && r.phase!=='running') this.result();
      else if (live) this.requestFrame();
    }
  }
  Slipwake.pilotUI = {PilotSession};
})();

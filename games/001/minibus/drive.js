(function () {
  'use strict';
  const {district:geo, busWorld, minibus, render, math:M, hkEnvironment} = globalThis.Atlas;
  const el=id=>document.getElementById(id), canvas=el('bus-view'), map=el('bus-map'), help=el('bus-help');
  const held=new Set(), pads=new Map(), storage=()=>window.localStorage, records={};
  let district, world, game, renderer, sky, mapBase, mapPoint;
  let frameId=null, previous=null, hudAt=-Infinity, dirty=true, feedback='', feedbackUntil=0;
  let bell=false, audio, blurred=false;

  function makeMap() {
    const base=document.createElement('canvas');
    base.width=map.width; base.height=map.height;
    const ctx=base.getContext('2d'), path=district.route.points.map(item=>item.p);
    const xs=path.map(p=>p[0]), zs=path.map(p=>p[1]);
    const west=Math.min(...xs), east=Math.max(...xs), north=Math.min(...zs), south=Math.max(...zs);
    const scale=Math.min(base.width/(east-west+115),base.height/(south-north+95));
    mapPoint=p=>[(p[0]-(west+east)/2)*scale+base.width/2,(p[1]-(north+south)/2)*scale+base.height/2];
    function trace(points) {
      ctx.beginPath();
      points.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](...mapPoint(p)));
    }
    ctx.fillStyle='#e2e3cc'; ctx.fillRect(0,0,base.width,base.height);
    ctx.fillStyle='#c5cbb4';
    for (const b of district.blocks) { trace(b.ring); ctx.closePath(); ctx.fill(); }
    for (const road of district.roads) {
      ctx.strokeStyle=road.width<4?'#ced1bb':'#faf4df';
      ctx.lineWidth=Math.max(.7,road.width*scale);
      trace(road.pts); ctx.stroke();
    }
    for (const r of district.rail) {
      if (!['rail','subway'].includes(r.kind)) continue;
      ctx.strokeStyle=r.kind==='subway'?'#a6ada9':'#bd9587';
      ctx.lineWidth=1.35; trace(r.pts); ctx.stroke();
    }
    ctx.strokeStyle='#1e6756'; ctx.lineWidth=4.2; ctx.lineJoin='round'; trace(path); ctx.stroke();
    ctx.fillStyle='#577062'; ctx.fillRect(10,base.height-11,100*scale,2);
    ctx.font='13px sans-serif'; ctx.fillText('100 m',10,base.height-16);
    mapBase=base;
  }
  function drawMap(pose) {
    const ctx=map.getContext('2d');
    ctx.drawImage(mapBase,0,0);
    ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.font='bold 13px sans-serif';
    district.route.stops.forEach((stop,i)=>{
      const p=geo.sample(district.route,stop.at), [x,y]=mapPoint([p.x,p.z]);
      ctx.beginPath(); ctx.arc(x,y,9.4,0,M.TAU);
      ctx.fillStyle=i<game.calls.length?'#22624f':i===game.calls.length?'#f4bc60':'#f6ecd6';
      ctx.fill(); ctx.strokeStyle='#375849'; ctx.lineWidth=1.8; ctx.stroke();
      ctx.fillStyle=i<game.calls.length?'#fff2d3':'#243e32'; ctx.fillText(String(i+1),x,y+.6);
    });
    const [x,y]=mapPoint([pose.x,pose.z]);
    ctx.save(); ctx.translate(x,y); ctx.rotate(pose.yaw);
    ctx.beginPath(); ctx.moveTo(0,-10); ctx.lineTo(6.8,7); ctx.lineTo(0,4.5); ctx.lineTo(-6.8,7); ctx.closePath();
    ctx.fillStyle='#913c31'; ctx.fill(); ctx.strokeStyle='#fff4d9';ctx.lineWidth=2;ctx.stroke();ctx.restore();
  }
  function sunForShift() {
    const {lat,lon}=district.geo.geographic(district.route.points[0].p);
    return hkEnvironment.solar({date:'2026-11-26',minutes:game.rules.minutes},
      {latitude:lat,longitude:lon,utcOffsetMinutes:480});
  }
  function busPose() {
    const route=district.route, at=game.distance, p=geo.sample(route,at);
    const a=geo.sample(route,at-2.3), b=geo.sample(route,at+2.3);
    p.yaw=Math.atan2(b.x-a.x,a.z-b.z);
    return p;
  }
  function transform(p, sideways=0,back=0) {
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    return new Float32Array([c,0,s,0, 0,1,0,0, -s,0,c,0, p.x+c*sideways-s*back,.13,p.z+s*sideways+c*back,1]);
  }
  function drawScene(p) {
    const c=Math.cos(p.yaw), s=Math.sin(p.yaw), ready=game.phase==='ready';
    let eye, target;
    if (ready) {
      eye=[p.x-6.3*c+7.8*s,3.6,p.z-6.3*s-7.8*c];
      target=[p.x,.95,p.z];
      const dir=M.normalize(M.sub(target,eye)), right=M.normalize(M.cross(dir,[0,1,0]));
      target=M.add(target,M.scale(right,canvas.clientWidth>670?-2.8:0));
    } else {
      const back=9, behind=geo.sample(district.route,game.distance-back);
      const extra=Math.max(0,back-game.distance);
      eye=[behind.x-extra*s+.38*c,4.6,behind.z+extra*c+.38*s];
      const ahead=geo.sample(district.route,game.distance+5.3);
      target=[ahead.x,1.5,ahead.z];
    }
    const dir=M.normalize(M.sub(target,eye));
    const open=game.phase==='boarding'?M.clamp(Math.min(game.dwell,minibus.DWELL-game.dwell)/.35,0,1):0;
    const body=transform(p);
    renderer.draw({eye,yaw:Math.atan2(dir[0],-dir[2]),pitch:Math.asin(dir[1]),light:sky.nightMix,solar:sky,
      models:[body,transform(p,-.09*open,.99*open),pressed('brake') || game.phase==='boarding' ? body : null]});
    const marker=el('bay-marker');
    marker.hidden=true;
    if (game.phase==='driving' && !game.paused && game.gap<155 && game.gap>4) {
      const next=geo.sample(district.route,game.stop.at);
      const [x,y,,w]=M.transform(renderer.viewProjection,[next.x,3.6,next.z]);
      if (w>0 && Math.abs(x)<w*.96 && Math.abs(y)<w*.9) {
        marker.hidden=false; marker.textContent=String(game.calls.length+1);
        marker.style.left=(50+50*x/w)+'%'; marker.style.top=(50-50*y/w)+'%';
      }
    }
  }
  function cueText() {
    if (feedback && game.elapsed<feedbackUntil) return feedback;
    switch (game.cue) {
      case 'brake': return '收油，按住 S 煞車 · Brake now';
      case 'approach': return '就到站，對準黃色中心線 · Ease up to the centre mark';
      case 'doors': return '停定喇 · Space 開門 / Open doors';
      case 'missed': return '過咗站 · Space 重試泊位 / Retry approach (+5 s)';
      case 'boarding': {
        const call=game.calls.at(-1);
        return (call.points===100?'泊得正！ Perfect stop':'已上車 · Boarded')+'  +'+call.points+'  ·  '+call.error.toFixed(1)+' m';
      }
      default: return '按住 W 加速，放手滑行 · Hold to drive, release to coast';
    }
  }
  function bestText(best) {
    return best?'最佳 Best  '+best.score+' / 400  ·  '+minibus.clock(best.elapsed)+(best.sessionOnly?' · 今次紀錄':''):'';
  }
  function ticket() {
    const won=game.phase==='complete';
    if (won) {
      const best=minibus.saveBest(storage,game), old=records[game.mode];
      if (!old || best.score>old.score || best.score===old.score && best.elapsed<=old.elapsed) records[game.mode]=best;
    }
    el('ticket-mode').textContent=game.rules.name+' / '+game.rules.en.toUpperCase();
    el('ticket-heading').textContent=won?'到總站喇！':'快班已收車';
    el('ticket-summary').textContent=(won?'Shift complete':'Time up')+' · '+game.calls.length+'/4 站 · '+game.score+'/400 分 · '+minibus.clock(game.elapsed);
    el('call-results').replaceChildren();
    district.route.stops.forEach((stop,i)=>{
      const li=document.createElement('li'), name=document.createElement('span'), mark=document.createElement('b'), call=game.calls[i];
      name.textContent=stop.name; mark.textContent=call?call.points+' pts · '+call.error.toFixed(1)+' m':'未到站';
      li.append(name,mark); el('call-results').append(li);
    });
    el('ticket-best').textContent=bestText(records[game.mode]);
    el('trip-ticket').hidden=false; el('replay').focus();
  }
  function updateHud(pose) {
    const ready=game.phase==='ready', active=game.active && !game.paused, boarding=game.phase==='boarding';
    const stop=boarding?game.calls.at(-1).stop:game.stop;
    el('departure').hidden=!ready;
    el('next-stop-board').hidden=!active;
    el('drive-cue').hidden=!active;
    el('pause-panel').hidden=!game.paused || !renderer;
    el('pause').disabled=!game.active || !renderer;
    el('pause').textContent=game.paused?'繼續 · Resume':'暫停 · Esc';
    for (const id of ['throttle','brake']) {
      el(id).disabled=!active || game.phase!=='driving';
      el(id).setAttribute('aria-pressed',String(!el(id).disabled && pressed(id)));
    }
    el('doors').disabled=!active || boarding;
    el('doors').dataset.ready=String(game.cue==='doors' || game.phase==='missed');
    el('door-label').textContent=game.phase==='missed'?'重試 Retry':'開門 Doors';
    el('speed').textContent=String(Math.round(game.speed*3.6));
    el('clock-label').textContent=game.rules.limit?'剩餘 TIME LEFT':'行車時間 TIME';
    el('trip-clock').textContent=minibus.clock(game.rules.limit?Math.ceil(game.rules.limit-game.elapsed):game.elapsed);
    el('scene-time').textContent=hkEnvironment.formatTime(game.rules.minutes)+' HKT · '+game.rules.name;
    el('street-name').textContent=pose.road.name; el('street-english').textContent=pose.road.name_en;
    const {lat,lon}=district.geo.geographic([pose.x,pose.z]);
    el('geo-position').textContent=lat.toFixed(5)+'°N  '+lon.toFixed(5)+'°E';
    if (active && stop) {
      el('stop-count').textContent=(boarding?game.calls.length:game.calls.length+1)+' / 4';
      el('stop-name').textContent=stop.name; el('stop-english').textContent=stop.en;
      el('stop-distance').textContent=boarding?'上落客':Math.round(Math.abs(game.gap))+' m';
      el('stop-range').textContent=boarding?'Doors open':game.gap<0?'過線 Past mark':'至站牌 To mark';
      el('dock-guide').hidden=boarding || game.gap>80;
      if (!el('dock-guide').hidden) {
        el('dock-zone').style.width=(game.rules.radius/32*100)+'%';
        el('dock-pointer').style.left=M.clamp(50+game.predictedError/64*100,1,98)+'%';
      }
      el('drive-cue').dataset.cue=game.cue;
      const text=cueText();
      if (el('drive-cue').textContent!==text) el('drive-cue').textContent=text;
    }
    drawMap(pose);
  }
  function pressed(id) {
    return held.has(id==='throttle'?'KeyW':'KeyS') || held.has(id==='throttle'?'ArrowUp':'ArrowDown') ||
      [...pads.values()].includes(id);
  }
  function release() {
    held.clear(); pads.clear();
    for (const id of ['throttle','brake']) el(id).setAttribute('aria-pressed','false');
  }
  function schedule() {
    if (frameId===null && renderer && !document.hidden) frameId=requestAnimationFrame(frame);
  }
  function invalidate() { dirty=true; schedule(); }
  function frame(time) {
    frameId=null;
    const dt=previous===null?0:Math.max(0,(time-previous)/1000);
    const phase=game.phase, at=game.distance, dwell=game.dwell, cue=game.cue;
    game.step(dt,pressed('throttle'),pressed('brake'));
    if (phase!==game.phase) {
      dirty=true; feedback='';
      if (game.phase==='missed' || !game.active) release();
      if (game.phase==='complete' || game.phase==='expired') ticket();
    }
    const p=busPose();
    try {
      if (dirty || game.distance!==at || game.dwell!==dwell) {
        if (dt>0 && at!==game.distance) renderer.measureFrame(dt);
        drawScene(p);
      }
      if (dirty || cue!==game.cue || time-hudAt>=90) { updateHud(p); hudAt=time; }
    } catch (error) { graphicsFailure(error); return; }
    dirty=false;
    previous=game.active && !game.paused?time:null;
    if (previous!==null) schedule();
  }
  function ring() {
    if (!bell || !audio || audio.state==='suspended') return;
    try {
      for (const [delay,hz] of [[0,698.46],[.12,880]]) {
        const note=audio.createOscillator(), gain=audio.createGain(), t=audio.currentTime+delay;
        note.frequency.setValueAtTime(hz,t); gain.gain.setValueAtTime(.045,t);
        gain.gain.exponentialRampToValueAtTime(.001,t+.26);
        note.connect(gain); gain.connect(audio.destination); note.start(t); note.stop(t+.28);
        note.onended=()=>{note.disconnect();gain.disconnect();};
      }
    } catch { /* The visual boarding receipt also works without audio. */ }
  }
  function select(mode) {
    game.reset(mode); release(); previous=null; feedback='';
    document.body.dataset.departure='true';
    sky=sunForShift();
    for (const m of ['local','express']) el('choose-'+m).setAttribute('aria-pressed',String(m===game.mode));
    el('service-rules').textContent=game.rules.limit?'2:35 限時 · 停車範圍 ±5 m / Timed bays':'不限時 · 停車範圍 ±9 m / Untimed, wide bays';
    el('best-record').textContent=bestText(records[game.mode]);
    el('trip-ticket').hidden=true;
    invalidate();
  }
  function depart() {
    if (!renderer || game.phase!=='ready') return;
    document.body.dataset.departure='false';
    game.start(); previous=null; canvas.focus({preventScroll:true}); invalidate();
  }
  function pause() {
    if (!game?.active) return;
    game.pause(); release(); previous=null; invalidate();
  }
  function resume() {
    if (!renderer || help.open || blurred || document.hidden || !game.paused) return;
    game.paused=false; previous=null; canvas.focus({preventScroll:true}); invalidate();
  }
  function doors() {
    if (!renderer || game.paused || !['driving','missed'].includes(game.phase)) return;
    feedback='';
    if (game.action()) {
      release(); if (game.phase==='boarding') ring();
      if (game.phase==='expired') ticket();
    } else {
      feedback=game.inBay?'停定先開門 · Come to a full stop':'等到站先開門 · Reach the marked bay first';
      feedbackUntil=game.elapsed+1.4;
    }
    invalidate();
  }
  function openHelp() {
    pause(); if (!help.open) help.showModal(); invalidate();
  }
  el('open-help').addEventListener('click',openHelp);
  el('close-help').addEventListener('click',()=>help.close());
  help.addEventListener('close',()=>{ if (game?.paused) el('resume').focus(); invalidate(); });
  for (const m of ['local','express']) el('choose-'+m).addEventListener('click',()=>select(m));
  el('depart').addEventListener('click',depart);
  el('pause').addEventListener('click',()=>game.paused?resume():pause());
  el('resume').addEventListener('click',resume);
  el('replay').addEventListener('click',()=>{select(game.mode);depart();});
  for (const id of ['leave-shift','new-shift']) el(id).addEventListener('click',()=>{select(game.mode);el('departure').hidden=false;el('depart').focus();});
  el('doors').addEventListener('click',doors);
  el('bell-switch').disabled=!(window.AudioContext || window.webkitAudioContext);
  el('bell-switch').addEventListener('click',async ()=>{
    try {
      if (!audio) audio=new (window.AudioContext || window.webkitAudioContext)();
      bell=!bell;
      if (bell) { await audio.resume(); ring(); }
    } catch { bell=false; }
    el('bell-switch').setAttribute('aria-pressed',String(bell));
    el('bell-switch').textContent='車鈴 '+(bell?'On':'Off');
  });
  for (const id of ['throttle','brake']) {
    const pedal=el(id);
    pedal.addEventListener('pointerdown',e=>{
      if (pedal.disabled || game.paused || game.phase!=='driving') return;
      e.preventDefault(); pedal.setPointerCapture(e.pointerId); pads.set(e.pointerId,id); invalidate();
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture'])
      pedal.addEventListener(type,e=>{if (pads.delete(e.pointerId)) invalidate();});
  }
  const drivingKeys=new Set(['KeyW','ArrowUp','KeyS','ArrowDown']);
  document.addEventListener('keydown',e=>{
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.defaultPrevented) return;
    if (help.open) { if (e.key==='Escape') {e.preventDefault(); help.close();} return; }
    if (e.key==='?' || e.code==='KeyH') {e.preventDefault(); if (!e.repeat) openHelp(); return;}
    if (!renderer || !game.active) return;
    if (e.key==='Escape') {e.preventDefault(); if (!e.repeat) game.paused?resume():pause(); return;}
    if (game.paused) return;
    if (drivingKeys.has(e.code)) {
      e.preventDefault();
      if (game.phase==='driving' && !held.has(e.code)) {held.add(e.code); invalidate();}
    } else if (e.code==='Space' && (e.target===canvas || e.target===document.body)) {
      e.preventDefault(); if (!e.repeat) doors();
    }
  });
  document.addEventListener('keyup',e=>{if (held.delete(e.code)) invalidate();});
  window.addEventListener('blur',()=>{blurred=true;pause();});
  window.addEventListener('pagehide',pause);
  window.addEventListener('focus',()=>{blurred=false;invalidate();});
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden) {
      pause(); if (frameId!==null) cancelAnimationFrame(frameId); frameId=null;
    } else invalidate();
  });
  window.addEventListener('resize',invalidate);
  function graphicsFailure(error) {
    pause(); if (frameId!==null) cancelAnimationFrame(frameId); frameId=null; previous=null;
    renderer?.dispose(); renderer=null;
    el('graphics-error').hidden=false; el('pause-panel').hidden=true;
    el('graphics-detail').textContent=error.message;
    for (const id of ['depart','throttle','brake','doors','pause']) el(id).disabled=true;
  }
  function initialize() {
    if (renderer) return;
    try {
      if (!district) {
        district=geo.create(window.OSM_KOWLOON_TONG);
        world=busWorld.create(district); game=new minibus.Service(district.route); makeMap();
        for (const m of ['local','express']) records[m]=minibus.readBest(storage,m);
        select('local');
      }
      const options={alpha:false,antialias:true,depth:true};
      const gl=canvas.getContext('webgl',options) || canvas.getContext('experimental-webgl',options);
      if (!gl || gl.isContextLost()) throw Error('需要 WebGL 顯示街景。Enable WebGL to load the street view.');
      world.sun=sky.direction;
      renderer=new render.Renderer(canvas,world,gl);
      el('graphics-error').hidden=true; el('depart').disabled=false;
      invalidate();
    } catch (error) { graphicsFailure(error); }
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();graphicsFailure(Error('圖像中斷，班次已暫停。Graphics interrupted. Your shift is paused.'));});
  canvas.addEventListener('webglcontextrestored',initialize);
  el('retry-view').addEventListener('click',initialize);
  initialize();
})();

(function () {
  'use strict';
  const byId=id=>document.getElementById(id), canvas=byId('district'), Game=MongKokShift;
  const cueText={
    drive:'按住油門向前 · Hold Drive to approach.',
    coast:'鬆油滑行，準備煞車 · Coast towards the bay.',
    brake:'按住煞車，停喺黃框內 · Hold Brake to stop.',
    doors:'停得啱，開門喇 · Press Space or tap Doors.'
  };
  let district, state, renderer, mapBase, mapPoint, overview=false, request=0, last=null;
  let formMessage='', messageUntil=0, lastPanel=-Infinity, quality=1, frameTotal=0, frameCount=0;
  const heldKeys=new Set(), heldPointers=new Map(), best={practice:0,express:0};
  let stored=true, storage;
  try { storage=globalThis.localStorage; } catch (_) { storage=null; }
  for(const mode of Object.keys(best)) best[mode]=Game.readBest(storage,mode);
  function setText(id,value) { const el=byId(id); if(el.textContent!==value) el.textContent=value; }
  function pedal(name) {
    const keys=name==='gas'?['w','arrowup','gas']:['s','arrowdown','brake'];
    return keys.some(k=>heldKeys.has(k)) || [...heldPointers.values()].includes(name);
  }
  function release() { heldKeys.clear(); heldPointers.clear(); }
  function schedule() {
    if(renderer && !document.hidden && !request) request=requestAnimationFrame(frame);
  }
  function invalidate() { lastPanel=-Infinity; schedule(); }
  function stopFrames() {
    if(request) cancelAnimationFrame(request);
    request=0; last=null; release();
  }
  function clock(seconds) {
    const t=Math.ceil(Math.max(0,seconds));
    return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
  }
  function prepareMap() {
    const display=byId('street-map');
    mapBase=document.createElement('canvas'); mapBase.width=display.width; mapBase.height=display.height;
    const ctx=mapBase.getContext('2d'), w=mapBase.width,h=mapBase.height;
    if(!ctx) throw new Error('需要 Canvas 2D 來繪製街圖。Canvas 2D is unavailable.');
    const scale=Math.min((w-32)/568,(h-30)/513);
    mapPoint=([x,z])=>[w/2+(x+3)*scale,h/2+(z+215)*scale];
    ctx.fillStyle='#203638';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#304749';
    for(const b of district.buildings) {
      if(b.plan.length<3) continue;
      ctx.beginPath(); b.plan.forEach((pt,i)=>ctx[i?'lineTo':'moveTo'](...mapPoint(pt)));
      ctx.closePath(); ctx.fill();
    }
    ctx.lineCap='round'; ctx.lineJoin='round';
    for(const road of district.roads) {
      ctx.strokeStyle=road.walk?'#3e5351':'#60706a';ctx.lineWidth=road.walk ? .6 : Math.max(1,road.width*scale*.53);
      ctx.beginPath();road.points.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](...mapPoint(p)));ctx.stroke();
    }
    ctx.beginPath();ctx.moveTo(...mapPoint(district.route.lane[0].a));
    const end=district.stops[2].metres;
    for(const seg of district.route.lane) {
      if(seg.start+seg.length>end) {
        const t=(end-seg.start)/seg.length;
        ctx.lineTo(...mapPoint([seg.a[0]+(seg.b[0]-seg.a[0])*t,seg.a[1]+(seg.b[1]-seg.a[1])*t]));break;
      }
      ctx.lineTo(...mapPoint(seg.b));
    }
    ctx.lineWidth=4;ctx.strokeStyle='#f1b96d';ctx.stroke();
    ctx.fillStyle='#e3d8b9';ctx.fillRect(14,h-16,100*scale,2);
    ctx.font='13px monospace';ctx.fillText('100 m',14,h-21);
  }
  function drawMap(bus) {
    const ctx=byId('street-map').getContext('2d');ctx.drawImage(mapBase,0,0);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 13px monospace';
    district.stops.forEach((stop,i)=>{
      const [x,z]=mapPoint([stop.pose.x,stop.pose.z]);
      ctx.fillStyle=i<state.scores.length?'#9aceb3':i===state.stop?'#ffc475':'#cfccb6';
      ctx.beginPath();ctx.arc(x,z,9,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#192e30';ctx.fillText(String(i+1),x,z);
    });
    const [x,z]=mapPoint([bus.x,bus.z]),s=Math.sin(bus.angle),c=Math.cos(bus.angle);
    ctx.beginPath(); [[0,10],[-6,-6],[0,-3],[6,-6]].forEach(([side,fwd],i)=>{
      ctx[i?'lineTo':'moveTo'](x+c*side+s*fwd,z-s*side+c*fwd);
    });
    ctx.closePath();ctx.fillStyle='#ffffff';ctx.fill();ctx.strokeStyle='#1c3236';ctx.lineWidth=1.7;ctx.stroke();
  }
  function notice(label,title,detail,button) {
    const opening=byId('curtain').hidden || byId('notice-label').textContent!==label;
    byId('curtain').hidden=false;
    setText('notice-label',label);setText('notice-title',title);setText('notice-detail',detail);
    byId('notice-action').hidden=!button; if(button) setText('notice-action',button);
    if(button && opening) byId('notice-action').focus({preventScroll:true});
  }
  function transition(before) {
    if(before===state.phase) return;
    release();formMessage='';lastPanel=-Infinity;
    if(state.phase==='result') {
      const record=Game.record(storage,state);
      best[state.mode]=Math.max(best[state.mode],record.best);stored=record.saved;
    }
  }
  function readout(scene) {
    const {phase,mode}=state, practice=mode==='practice', ready=phase==='ready';
    const driving=phase==='driving', cue=Game.cue(state), scored=state.scores.length;
    const stop=district.stops[Math.min(state.stop,2)], left=Game.distanceLeft(state);
    byId('setup').hidden=!ready;byId('destination').hidden=ready || phase==='result';
    document.body.classList.toggle('in-service',!ready);
    document.body.classList.toggle('braking',driving && cue==='brake');
    document.body.classList.toggle('urgent',!practice && Game.remaining(state)<=15);
    byId('difficulty').value=mode;
    setText('street-han',scene.bus.street);setText('street-en',scene.bus.english);
    setText('hkt-clock',HarbourRealConditions.clockLabel(scene.minute));
    setText('speed',String(Math.round(state.speed*3.6)).padStart(2,'0'));
    setText('timer-label',practice?'練習 PRACTICE':'剩餘 TIME LEFT');
    setText('timer',practice?'無時限 ∞':clock(Game.remaining(state)));
    setText('best','最佳 Best '+best[mode]);setText('run-score',Game.total(state)+' pt');
    setText('stop-count',scored+' / 3');setText('next-name',stop.name);
    setText('distance',Math.max(0,Math.round(left))+' m');
    const previous=state.stop ? district.stops[Math.min(2,state.stop-1)].metres : 0;
    byId('distance-bar').style.setProperty('width',(100*Math.max(0,Math.min(1,1-left/Math.max(1,stop.metres-previous))))+'%');
    let message=cueText[cue];
    if(phase==='boarding') message='上客中 Boarding · '+state.scores.at(-1).error.toFixed(1)+' m 停站誤差 · +'+state.scores.at(-1).points+' pt';
    else if(phase==='result') message='已接載 Passengers boarded · '+scored+' / 3';
    else if(formMessage && state.elapsed<messageUntil) message=formMessage;
    setText('signal',message);
    for(let i=0;i<3;i++) {
      byId('stop-row-'+i).classList.toggle('next',i===state.stop && !state.scores[i]);
      byId('stop-row-'+i).classList.toggle('served',!!state.scores[i]);
      setText('grade-'+i,state.scores[i]?'✓ '+state.scores[i].points:'—');
    }
    for(const key of ['gas','brake','doors']) byId(key).disabled=!driving;
    for(const name of ['gas','brake']) byId(name).classList.toggle('held',pedal(name));
    byId('doors').classList.toggle('available',driving && cue==='doors');
    byId('pause').disabled=!driving && phase!=='boarding';byId('map-view').setAttribute('aria-pressed',String(overview));
    setText('map-view',overview?'跟車 Follow · V':'鳥瞰 Overview · V');
    if(phase!=='paused' && phase!=='missed' && phase!=='result') byId('curtain').hidden=true;
    if(phase==='paused') notice('PAUSED','班次暫停','小巴同班次時鐘已暫停。Your position and clock are held.','繼續行車 Resume ↗');
    if(phase==='missed') notice('STOP MISSED','過咗 '+stop.name,'由站前 38 米再試。Retry from 38 m back. '+(practice?'':'−5 s · ')+'−12 pt at this stop.','再泊一次 Retry ↗');
    if(phase==='result') {
      const won=state.outcome==='complete';
      notice(won?'SHIFT COMPLETE':'TIME UP',won?'三站到齊！':'時間到',
        scored+' / 3 站 · '+Game.total(state)+' pt'+(won && !practice?' · 包括 '+Math.floor(Game.remaining(state))+' 分時間獎勵':'')+
        ' · Best '+best[mode]+(stored?'':' · 今次紀錄只留喺本頁 / Session only'),'再開一班 New shift ↗');
    }
    drawMap(scene.bus);
  }
  function showMarker(scene) {
    const el=byId('stop-marker'), p=scene.marker, phase=state.phase;
    const show=(phase==='driving' || phase==='ready') && p && p[0]>.06 && p[0]<.94 && p[1]>.10 && p[1]<.88 &&
      (overview || Math.abs(Game.distanceLeft(state))<145);
    el.hidden=!show;
    if(show) {
      el.style.setProperty('left',(p[0]*100)+'%');el.style.setProperty('top',(p[1]*100)+'%');
      setText('stop-marker',district.stops[state.stop].name+' · '+Math.max(0,Math.round(Game.distanceLeft(state)))+' m');
    }
  }
  function graphicsError(detail) {
    stopFrames();renderer=null;canvas.dataset.status='unavailable';
    for(const id of ['difficulty','start','pause','map-view','gas','brake','doors']) byId(id).disabled=true;
    byId('stop-marker').hidden=true;
    notice('GRAPHICS','未能顯示街景',detail,'');
  }
  function frame(now) {
    request=0;if(!renderer || document.hidden) return;
    try {
      const dt=last===null?0:Math.max(0,(now-last)/1000);last=now;
      const before=state.phase;
      Game.advance(state,dt,pedal('gas'),pedal('brake'));transition(before);
      if(dt>0 && dt<.4 && (before==='driving' || before==='boarding')) {
        frameTotal+=dt;frameCount++;
        if(frameTotal>1.5 && frameCount>=12) {
          const mean=frameTotal/frameCount;
          if(mean>.020) quality=Math.max(.6,quality-.1);
          else if(mean<.0178) quality=Math.min(1,quality+.045);
          frameTotal=0;frameCount=0;
        }
      }
      renderer.resize(devicePixelRatio||1,quality);
      const scene=renderer.render(state,overview,pedal('brake'),Game.allowance(state));
      showMarker(scene);
      if(now-lastPanel>=80) {readout(scene);lastPanel=now;}
      if(state.phase==='driving' || state.phase==='boarding') schedule(); else last=null;
    } catch(error) { renderer.dispose();graphicsError(error.message); }
  }
  function act(fn) {
    if(!renderer) return;
    byId('shift-help').open=false;
    const before=state.phase;fn(state);transition(before);last=null;invalidate();
    canvas.focus({preventScroll:true});
  }
  function readyAgain() {
    const mode=state.mode;state=Game.create(district.stops,mode);overview=false;release();invalidate();
    byId('setup').hidden=false;byId('start').focus({preventScroll:true});
  }
  function primary() {
    if(!renderer) return;
    if(state.phase==='ready') act(Game.start);
    else if(state.phase==='paused') act(Game.resume);
    else if(state.phase==='missed') act(Game.retry);
    else if(state.phase==='result') readyAgain();
  }
  function doors() {
    if(!renderer || state.phase!=='driving') return;
    const before=state.phase;
    if(!Game.openDoors(state)) {
      formMessage=Math.abs(Game.distanceLeft(state))>Game.allowance(state)?
        '未到黃框 · Reach the marked bay first.':'未停定 · Hold Brake before opening.';
      messageUntil=state.elapsed+1.5;
    }
    transition(before);invalidate();
  }
  function toggleView() { if(renderer) {overview=!overview;invalidate();} }
  function pause() {
    if(!renderer) return;
    if(state.phase==='driving' || state.phase==='boarding') {
      stopFrames();const before=state.phase;Game.pause(state);transition(before);invalidate();
    }
  }
  byId('start').addEventListener('click',primary);byId('notice-action').addEventListener('click',primary);
  byId('pause').addEventListener('click',pause);byId('doors').addEventListener('click',doors);
  byId('map-view').addEventListener('click',toggleView);
  byId('shift-help').addEventListener('toggle',()=>{if(byId('shift-help').open) pause();});
  byId('difficulty').addEventListener('change',()=>{
    if(renderer && state.phase==='ready') {state=Game.create(district.stops,byId('difficulty').value);invalidate();}
  });
  for(const name of ['gas','brake']) {
    const button=byId(name);
    button.addEventListener('pointerdown',event=>{
      if(!renderer || state.phase!=='driving' || event.button!==0) return;
      event.preventDefault();button.setPointerCapture(event.pointerId);heldPointers.set(event.pointerId,name);invalidate();
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(type,event=>{
      heldPointers.delete(event.pointerId);invalidate();
    });
    button.addEventListener('contextmenu',e=>e.preventDefault());
  }
  window.addEventListener('keydown',e=>{
    if(!renderer || e.altKey || e.ctrlKey || e.metaKey || e.target.matches?.('input,select,textarea')) return;
    const k=e.key.toLowerCase(), native=e.target.closest?.('button') || e.target.closest?.('a') || e.target.closest?.('summary');
    const pedalButton=e.target===byId('gas')?'gas':e.target===byId('brake')?'brake':null;
    if(['arrowup','arrowdown','w','s'].includes(k) || (pedalButton && (k===' ' || k==='enter'))) {
      if(state.phase==='driving') {e.preventDefault();heldKeys.add((k===' ' || k==='enter')?pedalButton:k);invalidate();}
      return;
    }
    if(e.repeat || (native && (k===' ' || k==='enter'))) return;
    if(k==='p' || k==='escape') {e.preventDefault();if(state.phase==='paused') act(Game.resume);else pause();}
    else if(k==='v') toggleView();
    else if(k===' ') {e.preventDefault();doors();}
    else if(k==='enter') {e.preventDefault();primary();}
  });
  window.addEventListener('keyup',e=>{
    const k=e.key.toLowerCase();heldKeys.delete(k);
    if(k===' ' || k==='enter') {heldKeys.delete('gas');heldKeys.delete('brake');}
    invalidate();
  });
  window.addEventListener('blur',pause);
  window.addEventListener('resize',invalidate);
  window.addEventListener('pagehide',()=>{pause();stopFrames();});
  window.addEventListener('pageshow',invalidate);
  document.addEventListener('visibilitychange',()=>{if(document.hidden) {pause();stopFrames();} else invalidate();});
  function prepareGraphics() {
    try {
      if(!district) {
        district=MongKokMap.create(window.OSM_MONG_KOK);
        state=Game.create(district.stops);prepareMap();
        setText('route-length',(district.stops[2].metres/1000).toFixed(2)+' km');
      }
      renderer=new MongKokRenderer.Renderer(canvas,district);
      byId('start').disabled=byId('map-view').disabled=byId('difficulty').disabled=false;
      canvas.dataset.status='ready';last=null;invalidate();
    } catch(error) { graphicsError(error.message); }
  }
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();if(state) Game.pause(state);
    graphicsError('圖像連線中斷。Waiting for the graphics connection to return.');
  });
  canvas.addEventListener('webglcontextrestored',prepareGraphics);
  prepareGraphics();
})();

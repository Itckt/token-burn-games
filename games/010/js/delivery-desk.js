/* The delivery docket, input and the clock driving the street model. */
(function () {
  'use strict';
  const {delivery:run,districtView}=PocketPlaces;
  function mount({initialSky,onBusy,weather,onComplete}) {
    const $=id=>document.getElementById(id), room=$('delivery-room'), action=$('run-action');
    const menu=$('run-route'), modes=Object.keys(run.modes);
    let state=run.fresh(), sky=initialSky, paused=false, atDesk=false, busy=false;
    let visible=true, obscured=false, frame=0, lastTime=null, dirty=false;
    const view=districtView.mount(()=>sky);
    const best=new Map();
    let storageOK=true;
    // The original card keeps its original storage keys and score ceiling.
    function key(route,mode) {
      return 'half-past-tea.delivery.'+(route.id==='outbound' ? '' : route.id+'.')+mode;
    }
    function readBest(route,mode) {
      const value=Number(window.localStorage.getItem(key(route,mode)));
      return Number.isInteger(value) && value>=0 && value<=run.maxScore(route) ? value : 0;
    }
    try {
      for (const route of Object.values(run.routes)) for (const mode of modes) {
        best.set(key(route,mode),readBest(route,mode));
      }
    } catch { storageOK=false; }
    function save() {
      const route=run.routeOf(state), name=key(route,state.mode);
      let score=Math.max(best.get(name)||0,state.score);
      try {
        score=Math.max(score,readBest(route,state.mode));
        window.localStorage.setItem(name,String(score)); storageOK=true;
      } catch { storageOK=false; }
      best.set(name,score);
    }
    function text(id,value) {
      const el=$(id), next=String(value);
      if (el.textContent!==next) el.textContent=next;
    }
    function moving() { return state.phase==='riding' || state.phase==='braking' || state.phase==='turn-in'; }
    function available() { return !document.hidden && visible && !obscured; }
    function running() { return moving() && !paused && available(); }
    function schedule() {
      if (!frame && available() && (dirty || running())) frame=window.requestAnimationFrame(advance);
    }
    function stopClock() {
      if (frame) window.cancelAnimationFrame(frame);
      frame=0; lastTime=null;
    }
    function syncBusy() {
      // Reading a sign, handoff or retry slip is still time away from the indoor counter.
      const active=atDesk && state.phase!=='ready' && state.phase!=='complete' && !paused && available();
      if (active!==busy) { busy=active; onBusy(active); }
    }
    function instrument() {
      const stop=run.routeOf(state).stops[state.leg], error=run.prediction(state), margin=run.tolerance(state);
      const remaining=stop.metres-state.metres, guided=state.mode==='guided';
      const manual=!paused && state.phase==='riding' && !run.nextJunction(state);
      const cue=manual && guided && Math.abs(error)<=margin;
      text('run-distance',Math.abs(remaining)<10 ? remaining.toFixed(1) : Math.round(remaining));
      text('run-speed',Math.round(state.speed*3.6));
      text('run-brakedist',(state.speed**2/(2*run.deceleration)).toFixed(1));
      if (guided) {
        const needle=Math.max(0,Math.min(100,50+error*100/32));
        $('brake-needle').style.left=needle.toFixed(2)+'%';
      }
      action.dataset.cue=String(cue);
      if (!manual) return;
      text('run-action-label',cue ? '而家煞車！' : '煞車');
      text('run-help-en',cue ? 'Brake now.' : guided ? 'Brake as the needle enters green.' : 'Match the metres to stop to your braking distance.');
      text('run-help',cue ? '入咗綠格！撳一次煞車交杯。' :
        (guided ? '指針入綠格就撳煞車。' : '兩個距離接近時撳煞車。')+'交收範圍 ±'+margin.toFixed(1)+' m。');
    }
    const choices=['A','B','C'].map((letter,i)=>{
      const button=document.createElement('button'), name=document.createElement('span'), en=document.createElement('small');
      button.type='button'; en.setAttribute('lang','en'); button.append(name,en);
      button.addEventListener('click',()=>{
        if (!available() || paused) return;
        const next=run.chooseExit(state,i);
        if (next===state) return;
        state=next; atDesk=true; update();
        if (state.phase!=='junction') action.focus({preventScroll:true});
      });
      $('run-choices').append(button);
      return {button,name,en,letter};
    });
    function showSigns(junction) {
      $('run-junction').hidden=!junction;
      if (!junction) return;
      choices.forEach(({button,name,en,letter},i)=>{
        const exit=junction.options[i]; button.hidden=!exit;
        if (!exit) return;
        button.disabled=state.triedExits.includes(i);
        name.textContent=(button.disabled ? '× ' : '')+letter+' · '+exit.road.chinese+' · '+exit.direction;
        en.textContent=exit.road.name+' · '+exit.heading;
      });
      choices.find(({button})=>!button.hidden && !button.disabled)?.button.focus({preventScroll:true});
    }
    function panel() {
      const {phase,mode,leg,receipts}=state, route=run.routeOf(state), stop=route.stops[leg];
      const editable=phase==='ready' || phase==='complete';
      const fork=run.nextJunction(state), choosing=phase==='junction';
      const toSign=Boolean(fork && (phase==='riding' || phase==='turn-in'));
      room.dataset.phase=paused ? 'paused' : phase;
      menu.value=route.id; menu.disabled=!editable;
      text('run-length',Math.round(route.stops.at(-1).metres)+' m');
      text('run-number',String(leg+1).padStart(2,'0')+' / 03');
      text('run-stop',phase==='complete' ? '三杯送齊，收工！' : stop.place.chinese);
      text('run-address',phase==='complete' ? 'Delivery receipt' : stop.place.name);
      for (const [i,s] of route.stops.entries()) {
        const mark=receipts[i] ? 'served' : i===leg ? 'current' : 'waiting';
        const pin=$('run-pin-'+i), item=$('run-stop-'+i);
        item.dataset.mark=pin.dataset.mark=mark;
        const stamp=mark==='served' ? '✓' : String(i+1);
        item.children[0].textContent=pin.textContent=stamp;
        text('run-name-'+i,s.short.replace(/街口$/,'街'));
        if (mark==='current') item.setAttribute('aria-current','step'); else item.removeAttribute('aria-current');
        const description=s.short+' · '+(receipts[i] ? '已送到 +'+receipts[i].points+' 分' : mark==='current' ? '今站' : '待送');
        item.setAttribute('aria-label',description); item.title=pin.title=description;
      }
      for (const name of modes) {
        const button=$('run-'+name);
        button.disabled=!editable; button.setAttribute('aria-pressed',String(mode===name));
      }
      const margin=run.tolerance(state), zoneWidth=2*margin*100/32;
      $('brake-zone').style.width=zoneWidth+'%'; $('brake-zone').style.left=(50-zoneWidth/2)+'%';
      $('brake-scale').hidden=mode==='express' || toSign;
      $('trip-meter').hidden=phase==='complete' || choosing;
      const receipt=$('run-receipt');
      receipt.hidden=phase!=='complete';
      if (!receipt.hidden) receipt.replaceChildren(...receipts.map((slip,i)=>{
        const row=document.createElement('li'), place=document.createElement('span'), points=document.createElement('b');
        place.textContent=route.stops[i].short+' · '+Math.abs(slip.error).toFixed(1)+' m'+(slip.signTips ? ' · 路牌 +'+slip.signTips : '');
        points.textContent='+'+slip.points; row.append(place,points); return row;
      }));
      $('run-pause').hidden=!moving() || paused;
      $('run-exit').hidden=!paused && phase!=='missed' && phase!=='delivered' && !choosing;
      action.hidden=choosing;
      action.setAttribute('aria-disabled',String(!paused && (phase==='braking' || toSign)));
      text('run-score',state.score);
      text('run-best',(storageOK ? '最佳 ' : '本次最佳 ')+(best.get(key(route,mode)) || '—'));
      let label='接單出發', english='Ride', message='', hint='', tone='normal';
      if (paused) {
        label='繼續送茶'; message='已暫停。準備好再繼續，單車會由原位起步。';
        english='Resume'; hint='Ride paused.';
      } else if (phase==='ready') {
        message=mode==='guided' ? '單車會自動前進。指針入綠格就撳一次煞車。' : '單車較快，收茶位較窄。距交收點接近煞停距離時撳煞車。';
        hint=mode==='guided' ? 'Brake as the needle enters green.' : 'Match the metres to stop to your braking distance.';
        if (route.junctions.length) {
          message+='送第一杯之後，睇街坊提示揀路。'; hint+=' After the first cup, follow the customers’ directions.';
        }
      } else if (choosing) {
        const tried=state.triedExits.length>0;
        tone=tried ? 'miss' : 'normal';
        message=(tried ? '呢個出口唔啱，再揀。' : '停定喇，揀一個出口。')+fork.clue;
        hint=(tried ? 'Try another exit. ' : 'Choose a sign. ')+fork.clueEn;
      } else if (toSign) {
        label='前往路口'; english='Coasting';
        message='前面要睇路牌，單車會自己停定。揀咗方向，先再煞車交杯。';
        hint='The bike stops at the sign. Choose an exit before braking for the handoff.';
      } else if (phase==='riding') { label='煞車'; english='Brake'; }
      else if (phase==='braking') {
        label='減速中…'; message=state.automatic ? '過咗交收位，單車收緊慢。' : '收緊慢，睇吓停得幾準…';
        english='Braking'; hint=state.automatic ? 'Past the stop. Slowing down.' : 'Let the bike roll to a stop.';
      } else if (phase==='missed') {
        const error=state.metres-stop.metres;
        label='由站前再試'; tone='miss';
        message=(error<0 ? '早停咗 ' : '過咗站 ')+Math.abs(error).toFixed(1)+' m。下次'+(error<0 ? '遲' : '早')+'少少煞車。';
        english='Retry'; hint=error<0 ? 'Too early. Brake a little later.' : 'Too late. Brake a little earlier.';
      } else {
        const slip=receipts[leg], perfect=Math.abs(slip.error)<=.65;
        label=phase==='complete' ? '再送一轉' : '接住送下一杯';
        english=phase==='complete' ? 'Replay' : 'Next'; hint=phase==='complete' ? 'All three cups delivered.' : 'Cup delivered. Take the next order.';
        message=(perfect ? '正中交收位！' : '街坊收到茶喇！')+'相差 '+Math.abs(slip.error).toFixed(1)+' m，+'+slip.points+' 分。';
        if (slip.signTips) message+='當中 '+slip.signTips+' 分係認路小費。';
        if (phase==='complete') message+='集印冊已蓋「街坊送茶員」。';
        tone='good';
      }
      text('run-action-label',label);
      text('run-action-en',english); if (hint) text('run-help-en',hint);
      if (message) text('run-help',message);
      $('run-help').dataset.tone=tone;
      showSigns(choosing ? fork : null);
      instrument(); syncBusy();
    }
    function advance(now) {
      frame=0;
      if (!available()) { lastTime=null; return; }
      if (running()) {
        const dt=lastTime===null ? 0 : Math.min(.12,Math.max(0,(now-lastTime)/1000));
        const previous=state.phase;
        state=run.tick(state,dt);
        if (state.phase==='complete') { save(); onComplete(); }
        if (state.phase!==previous) panel(); else instrument();
        lastTime=running() ? now : null;
      }
      view.render(state); dirty=false; schedule();
    }
    function update() {
      stopClock(); panel(); view.render(state); dirty=false; schedule();
    }
    function pause() {
      atDesk=false;
      if (moving() && !paused) { paused=true; stopClock(); panel(); }
      else syncBusy();
    }
    function act() {
      if (!available()) return;
      if (paused) paused=false;
      else if (state.phase==='riding' && !run.nextJunction(state)) state=run.brake(state);
      else if (moving() || state.phase==='junction') return;
      else state=run.depart(state);
      atDesk=true;
      update();
    }
    action.addEventListener('click',act);
    $('run-pause').addEventListener('click',()=>{ pause(); action.focus({preventScroll:true}); });
    $('run-exit').addEventListener('click',()=>{
      paused=false; atDesk=false; state=run.fresh(state.mode,state.routeId); update(); action.focus({preventScroll:true});
    });
    function pickCard(mode,id) {
      if (!['ready','complete'].includes(state.phase) || !Object.hasOwn(run.routes,id)) { menu.value=state.routeId; return; }
      if (state.mode!==mode || state.routeId!==id) { state=run.fresh(mode,id); atDesk=false; update(); }
    }
    for (const mode of modes) $('run-'+mode).addEventListener('click',()=>pickCard(mode,state.routeId));
    menu.addEventListener('change',()=>pickCard(state.mode,menu.value));
    $('run-stage').addEventListener('click',()=>{ if (state.phase==='riding' && !paused) act(); });
    room.addEventListener('keydown',event=>{
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key==='Escape' && moving() && !paused) { event.preventDefault(); pause(); return; }
      if (event.repeat && (event.key==='Enter' || event.key===' ') && $('run-choices').contains(event.target)) {
        event.preventDefault(); return;
      }
      if (event.target!==action && event.target!==$('run-stage')) return;
      if (event.key===' ') { event.preventDefault(); if (!event.repeat) act(); }
      if (event.key==='Enter' && event.repeat) event.preventDefault();
    });
    room.addEventListener('keyup',event=>{
      if (event.key===' ' && (event.target===action || event.target===$('run-stage'))) event.preventDefault();
    });
    $('shop-link').addEventListener('click',pause);
    $('shift-deliver').addEventListener('click',()=>{
      const target=state.phase==='junction' ? choices.find(c=>!c.button.hidden && !c.button.disabled).button : action;
      target.focus({preventScroll:true});
    });
    function leaveDesk(event) { if (busy && !room.contains(event.target)) pause(); }
    document.addEventListener('focusin',leaveDesk);
    document.addEventListener('pointerdown',leaveDesk);
    window.addEventListener('blur',pause);
    document.addEventListener('visibilitychange',()=>{
      if (document.hidden) { pause(); stopClock(); } else schedule();
    });
    if (window.IntersectionObserver) new window.IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      if (visible) schedule(); else { pause(); stopClock(); }
    }).observe(room);
    function obscure(value) {
      obscured=value;
      if (value) { pause(); stopClock(); }
      else if (dirty && visible && !document.hidden) { view.render(state); dirty=false; }
      schedule();
    }
    function lighting(next,redraw=true) {
      sky=next;
      const dark=sky.info.solar.night>=.5;
      $('run-map').dataset.night=String(dark); text('run-clock',sky.info.time+' HKT');
      $('run-light-glyph').setAttribute('href',dark ? '#i-evening' : '#i-day');
      $('run-light').setAttribute('aria-label',sky.info.time+' 香港時間，切換至'+(dark ? '午後' : '入夜'));
      if (redraw) {
        if (view.accelerated) { dirty=true; schedule(); } else view.render(state);
      }
    }
    $('run-light').addEventListener('click',()=>weather(sky.info.solar.night>=.5 ? 'afternoon' : 'evening'));
    lighting(initialSky,false); panel();
    return {lighting,obscure};
  }
  PocketPlaces.deliveryDesk={mount};
})();

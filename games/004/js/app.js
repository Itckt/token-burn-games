(function () {
  'use strict';
  const F=HarbourFlight, C=HarbourCity;
  const presets = {weather: HarbourWeather, lighting: HarbourAtmosphere.lighting};
  const byId=id=>document.getElementById(id);
  const canvas=byId('harbour'), timeline=byId('timeline');
  const chartCanvas = byId('chart'), chart = new HarbourChart.Chart(chartCanvas);
  const postcard = HarbourPostcard.create(invalidate);
  const lookoutControl = byId('lookout'), lookoutCall = byId('lookout-call');
  const chartCaption = byId('chart-caption');
  const lookoutNames = new Map(Array.from(lookoutControl.options, option => [option.value, option.label]));
  const eventButton = byId('next-event'), eventLabel = byId('event-label');
  const routeButtons=[...document.querySelectorAll('[data-route]')];
  const speedButtons=[...document.querySelectorAll('[data-speed]')];
  const renderControls = [...routeButtons, ...speedButtons, byId('play'), timeline, byId('regenerate'), byId('postcard'),
    ...Object.keys(presets).map(byId), lookoutControl, eventButton, byId('glass'), byId('recenter'), byId('focus-mode')];
  const state=F.createFlight(matchMedia('(prefers-reduced-motion: reduce)').matches);
  const RT=HarbourRealTour, RC=HarbourRealConditions;
  const realState=RT.createState(state.reduced);
  let realMode=false, realFlash=0;
  const locationSeed=()=>C.readSeed(location.search,location.hash);
  let city=C.generateCity(locationSeed());
  let renderer, request=0, lastStamp=null, lastReadout=-Infinity, dirty=true;
  let quality=1, measuredTime=0, measuredFrames=0, lastSize=[0,0];
  let pointer = null, scrub = null, chartPointer = null;
  let experience = null, challengeRestore = null, tutorialPlayback = null, focusMode = false, wheelStamp = -Infinity;
  const held=new Set();
  const challengePaused = () => experience?.running && !state.playing;
  const currentShot = () => realMode ? RT.camera(realState,canvas.width/Math.max(1,canvas.height)) : F.camera(state);
  function realStorage() { try { return globalThis.localStorage; } catch (_) { return null; } }
  const snapshot = () => ({flight:state, shot:F.camera(state), aspect:canvas.width / Math.max(1,canvas.height), city});

  function updateLocks() {
    const active = !!experience?.running, locked = !!challengePaused(), offline = !renderer;
    for (const control of [timeline, byId('regenerate'), eventButton, ...speedButtons]) control.disabled = offline || active;
    for (const control of [...routeButtons, lookoutControl, byId('glass'), byId('recenter'), ...Object.keys(presets).map(byId)])
      control.disabled = offline || locked;
    byId('play').disabled = offline || (active && experience.tutorialOpen);
    byId('real-mode').disabled = offline || active;
    byId('street-shift').setAttribute('aria-disabled',String(active));
    for(const id of ['real-subject','real-guide','real-shutter','real-next-subject','real-time','real-weather','real-play','real-glass',...RT.views.map(id=>'real-view-'+id)]) byId(id).disabled=offline;
    timeline.title = active ? '挑戰期間唔可以跳時間；按 Space 暫停休息' :
      F.routes[state.route].onDeck ? 'Seek the ferry and harbour together' : 'Seek the camera route';
  }

  function buildCharts() {
    chart.setCity(city);
    byId('regenerate').title = 'Generate a new skyline (G) · Current seed ' + city.seed;
  }
  function updateReadout(shot) {
    if (realMode) { updateRealReadout(); return; }
    const duration=F.routes[state.route].duration;
    const progress=state.time/duration;
    if (!scrub) timeline.value=Math.round(progress*1000);
    timeline.style.setProperty('--progress',(progress*100)+'%');
    const elapsed=F.formatTime(state.time);
    if (byId('elapsed').textContent!==elapsed) byId('elapsed').textContent=elapsed;
    timeline.setAttribute('aria-valuetext',elapsed+' of '+F.formatTime(duration));
    byId('duration').textContent=F.formatTime(duration);
    chart.draw(state, shot, canvas.width / canvas.height);
    if (chartPointer) updateChartCaption();
    const call = HarbourLookouts.call(state.lookout, state.worldTime);
    lookoutCall.hidden = !call;
    if (lookoutCall.textContent !== call) lookoutCall.textContent = call;
    const next = F.nextEvent(state);
    eventButton.hidden = !next;
    if (next && eventLabel.textContent !== next.action) eventLabel.textContent = next.action;
    if (experience) experience.update({flight:state, shot, aspect:canvas.width / Math.max(1,canvas.height), city});
  }
  function updateButtons() {
    if (realMode) { updateRealReadout(); updateLocks(); invalidate(); return; }
    const onDeck = F.routes[state.route].onDeck;
    const transport = onDeck ? 'crossing' : 'flight';
    const playback = (state.playing ? 'Pause ' : 'Resume ') + transport;
    document.body.classList.toggle('paused',!state.playing);
    byId('play-label').textContent = playback;
    byId('play').title = playback + ' (Space)';
    byId('flight-label').textContent = state.playing ? (onDeck ? 'ON DECK' : 'IN FLIGHT') : 'PAUSED';
    timeline.setAttribute('aria-label', onDeck ? 'Ferry crossing and harbour time' : 'Camera route position');
    timeline.title = onDeck ? 'Seek the ferry and harbour together' : 'Seek the camera route';
    byId('deck-time').hidden = !onDeck;
    const setActive=(button,active)=>{
      button.classList.toggle('active',active); button.setAttribute('aria-pressed',String(active));
    };
    routeButtons.forEach((button,i)=>setActive(button,state.route===i));
    speedButtons.forEach(button=>setActive(button,Number(button.dataset.speed)===state.speed));
    for (const name of Object.keys(presets)) byId(name).value = state[name].id;
    lookoutControl.value = state.lookout;
    updateGlass();
    HarbourChart.routeIcons(routeButtons, state.route); updateReadout(F.camera(state)); invalidate();
    updateLocks();
  }
  function choose(index) {
    if (realMode) { RT.chooseView(realState,RT.views[index]); updateButtons(); return; }
    if (challengePaused()) return;
    if (F.chooseRoute(state,index)) {
      scrub = null;
      updateButtons();
    }
  }
  function choosePreset(name, id) {
    if(realMode) return;
    if (challengePaused()) return;
    if (presets[name].select(state[name], id, state.playing && !state.reduced)) {
      byId(name).value = id;
      invalidate();
    }
  }
  function cyclePreset(name) {
    choosePreset(name, nextChoice(Object.keys(presets[name].profiles), state[name].id));
  }
  function chooseLookout(id) {
    if(realMode) return;
    if (challengePaused()) return;
    if (F.chooseLookout(state, id)) {
      lookoutControl.value = id;
      lookoutCall.setAttribute('aria-live', id === 'landing' || id === 'timehouse' ? 'off' : 'polite');
      invalidate();
    }
    if (id === 'junk') experience?.signal('junk');
  }
  function jumpToEvent() {
    if(realMode) return;
    if (experience?.running) return;
    if (F.jumpToEvent(state)) {
      lastStamp = null;
      invalidate();
    }
  }
  function nextChoice(choices, current) {
    return choices[(choices.indexOf(current) + 1) % choices.length];
  }
  function updateGlass() {
    byId('glass-power').textContent = state.glass + '×';
    byId('glass').setAttribute('aria-label', 'Spotting glass, ' + state.glass + '×. Change magnification');
    document.body.classList.toggle('magnified', state.glass > 1);
  }
  function changeGlass() {
    if(realMode) {
      if(realState.glass===4) { realState.glass=1; if(realState.reduced) realState.magnification=1; }
      else RT.zoom(realState,1);
      updateRealReadout(); invalidate(); return;
    }
    if (challengePaused()) return;
    F.cycleGlass(state);
    updateGlass();
    invalidate();
  }
  function updateChartCaption() {
    const id = chartPointer && chart.pick(chartPointer.x, chartPointer.y);
    const caption = lookoutNames.get(id) || 'Harbour chart';
    if (chartCaption.textContent !== caption) chartCaption.textContent = caption;
  }
  function togglePlay() {
    if(realMode) {
      if(realState.minute>=1440) RT.seek(realState,0);
      realState.playing=!realState.playing; clearInput(); lastStamp=null; updateButtons(); return;
    }
    if (experience?.running && experience.tutorialOpen) return;
    state.playing=!state.playing;
    if (!state.playing) clearInput();
    lastStamp=null; updateButtons();
  }
  function resetLook() {
    if(realMode) { RT.reset(realState); invalidate(); return; }
    if (challengePaused()) return;
    state.targetYaw=state.targetPitch=0; invalidate();
  }
  function setFocusMode(on) {
    focusMode = on;
    document.body.classList.toggle('focus-mode', on);
    byId('focus-mode').setAttribute('aria-pressed', String(on));
    byId('focus-mode').textContent = on ? '顯示介面 M' : '淨睇風景 M';
    invalidate();
  }
  function takeShot() {
    if (!renderer || postcard.open) return;
    try {
      adjustSize();
      drawHarbour(currentShot());
      if(realMode) {
        const result=RT.capture(realState,canvas.width/Math.max(1,canvas.height));
        updateRealReadout();
        if(result.ready) {
          const saved=RT.save(realStorage(),realState);
          byId('real-save-status').textContent=saved?'已記低呢個地標 · 印章只存喺呢個瀏覽器':'今次已集印 · 瀏覽器未能儲存，關頁後會重設';
          byId('real-shot-status').textContent='已收入手記：'+RT.feature(realState.selected).name+'。';
          byId('photo-flash').classList.add('fired'); clearTimeout(realFlash);
          realFlash=setTimeout(()=>byId('photo-flash').classList.remove('fired'),150);
        }
      } else experience.capture(snapshot());
      invalidate();
    } catch (error) { renderFailure(error); }
  }
  byId('recenter').addEventListener('click', resetLook);
  byId('focus-mode').addEventListener('click', () => setFocusMode(!focusMode));
  function takePostcard() {
    if (!renderer || !postcard.available || postcard.open) return;
    stop();
    try {
      adjustSize();
      // Copy immediately after drawing. WebGL may discard the frame after compositing.
      drawHarbour(currentShot());
    } catch (error) { renderFailure(error); return; }
    if(realMode) postcard.show(canvas,'Real Victoria Harbour',RC.clockLabel(realState.minute),20261126,
      {caption:'中環 ↔ 尖沙咀 · 2026-11-26 · '+RC.clockLabel(realState.minute),
        attribution:'Map © HKSAR Government, LandsD / TD · CSDI / DATA.GOV.HK · Astronomy © HKO · Wikidata CC0'});
    else postcard.show(canvas, F.routes[state.route].name, F.formatTime(state.time), city.seed);
  }
  byId('postcard').addEventListener('click', takePostcard);
  if (!postcard.available) byId('postcard').hidden = byId('postcard-hint').hidden = true;
  routeButtons.forEach((button,i)=>button.addEventListener('click',()=>choose(i)));
  speedButtons.forEach(button=>button.addEventListener('click',()=>{
    if(realMode) return;
    if (experience?.running) return;
    state.speed=Number(button.dataset.speed); updateButtons();
  }));
  byId('play').addEventListener('click',togglePlay);
  for (const name of Object.keys(presets)) {
    const control = byId(name);
    control.addEventListener('change', () => choosePreset(name, control.value));
  }
  lookoutControl.addEventListener('change', () => chooseLookout(lookoutControl.value));
  byId('glass').addEventListener('click', changeGlass);
  chartCanvas.addEventListener('click', event => {
    if (!renderer) return;
    const id = chart.pick(event.clientX, event.clientY, event.pointerType === 'touch' ? 22 : 12);
    if (id) chooseLookout(id);
  });
  chartCanvas.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || !renderer) return;
    chartPointer = {x:event.clientX, y:event.clientY};
    updateChartCaption();
  });
  chartCanvas.addEventListener('pointerleave', () => {
    chartPointer = null;
    updateChartCaption();
  });
  eventButton.addEventListener('click', jumpToEvent);
  timeline.addEventListener('input', () => {
    if(realMode) return;
    if (experience?.running) return;
    F.seek(state, Number(timeline.value) / 1000, scrub?.crossingStart);
    invalidate();
    updateReadout(F.camera(state));
  });
  timeline.addEventListener('pointerdown', event => {
    if (scrub || event.button !== 0 || experience?.running) return;
    scrub = {id: event.pointerId, crossingStart: state.worldTime - state.time};
  });
  function finishScrub(event) {
    if (scrub && scrub.id === event.pointerId) {
      scrub = null;
      invalidate();
    }
  }
  window.addEventListener('pointerup', finishScrub);
  window.addEventListener('pointercancel', finishScrub);
  timeline.addEventListener('lostpointercapture', finishScrub);
  canvas.addEventListener('pointerdown',event=>{
    if (event.button!==0 || pointer || !renderer || challengePaused()) return;
    pointer={id:event.pointerId,x:event.clientX,y:event.clientY};
    canvas.setPointerCapture(event.pointerId); canvas.focus({preventScroll:true});
  });
  canvas.addEventListener('pointermove',event=>{
    if (!pointer || pointer.id!==event.pointerId) return;
    if (challengePaused()) return;
    if(realMode) RT.drag(realState,pointer.x-event.clientX,event.clientY-pointer.y,canvas.clientWidth,canvas.clientHeight);
    else if (F.dragLook(state, pointer.x-event.clientX, event.clientY-pointer.y, canvas.clientWidth, canvas.clientHeight))
      experience?.signal('look');
    pointer.x=event.clientX; pointer.y=event.clientY; invalidate();
  });
  function finishDrag(event) {
    if (pointer && pointer.id === event.pointerId) pointer=null;
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(event, finishDrag);
  canvas.addEventListener('dblclick',resetLook);
  canvas.addEventListener('wheel', event => {
    if (!renderer || postcard.open || challengePaused() || event.ctrlKey || event.metaKey) return;
    if (!Number.isFinite(event.deltaY) || Math.abs(event.deltaY) < 1) return;
    event.preventDefault();
    const now = Number.isFinite(event.timeStamp) ? event.timeStamp : 0;
    if (now - wheelStamp < 160) return;
    wheelStamp = now;
    if(realMode) { RT.zoom(realState,-event.deltaY); updateRealReadout(); invalidate(); }
    else if (F.stepGlass(state, -event.deltaY)) { updateGlass(); invalidate(); }
  }, {passive:false});
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (_) { byId('fullscreen').title='Fullscreen is unavailable in this window'; }
  }
  byId('fullscreen').addEventListener('click',fullscreen);
  if (!document.documentElement.requestFullscreen) {
    byId('fullscreen').hidden=true;
    byId('fullscreen-hint').hidden=true;
  }
  document.addEventListener('fullscreenchange',()=>{
    const on=!!document.fullscreenElement, label=(on ? 'Exit' : 'Enter')+' fullscreen';
    byId('fullscreen').setAttribute('aria-pressed',String(on)); byId('fullscreen').setAttribute('aria-label',label);
    byId('fullscreen').title=label+' (F)'; invalidate();
  });
  function newSkyline() {
    if(realMode) return;
    if (renderer && !experience?.running) location.hash='seed='+((locationSeed()+1)>>>0);
  }
  byId('regenerate').addEventListener('click',newSkyline);
  window.addEventListener('hashchange',()=>{
    const seed=locationSeed();
    if (city.seed===seed) return;
    // A changed address must not quietly replace the challenge's scenery.
    if (experience?.running) { location.hash='seed='+city.seed; return; }
    city=C.generateCity(seed);
    if (!renderer) return;
    try {
      renderer.setCity(city);
      buildCharts();
      lastStamp=null;
      invalidate();
    } catch (error) { renderFailure(error); }
  });
  window.addEventListener('keydown',event=>{
    if (!renderer || postcard.open || event.ctrlKey || event.metaKey || event.altKey || event.target.isContentEditable || event.target.matches?.('input,textarea,select,[contenteditable="true"]')) return;
    if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) {
      if (challengePaused()) return;
      event.preventDefault(); held.add(event.key); if(!realMode) experience?.signal('look'); queueFrame(); return;
    }
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if(realMode && ['g','s','w','t','l','n','h','?'].includes(key)) return;
    if (key === 'escape' && experience.tutorialOpen) {
      event.preventDefault(); experience.closeTutorial();
    } else if (event.code==='Space') {
      if (event.target.closest?.('button') || event.target.closest?.('summary') || event.target.closest?.('a')) return;
      event.preventDefault(); togglePlay();
    } else if (/^[1-4]$/.test(key)) choose(Number(key)-1);
    else if (key==='r') resetLook();
    else if (key==='s' && !experience?.running) { F.cycleSpeed(state); updateButtons(); }
    else if (key==='g') newSkyline();
    else if (key==='p') takePostcard();
    else if (key==='c') takeShot();
    else if (key==='h' || key==='?') experience.openTutorial();
    else if (key==='m') setFocusMode(!focusMode);
    else if (key==='w') cyclePreset('weather');
    else if (key==='t') cyclePreset('lighting');
    else if (key==='l') chooseLookout(nextChoice(F.lookouts, state.lookout));
    else if (key==='b') changeGlass();
    else if (key==='n') jumpToEvent();
    else if (key==='f' && !byId('fullscreen').hidden) fullscreen();
  });
  window.addEventListener('keyup',event=>held.delete(event.key));
  function clearInput() {
    held.clear();
    pointer = null;
    scrub = null;
    chartPointer = null;
    updateChartCaption();
  }
  window.addEventListener('blur',clearInput);
  window.addEventListener('resize',invalidate);
  function queueFrame() {
    if (renderer && !document.hidden && !postcard.open && !request) request=requestAnimationFrame(frame);
  }
  function invalidate() { dirty=true; queueFrame(); }
  function adjustSize() {
    const size=F.renderSize(canvas.clientWidth,canvas.clientHeight,devicePixelRatio||1,quality);
    if (size[0]!==lastSize[0] || size[1]!==lastSize[1]) {
      renderer.resize(...size); lastSize=size; dirty=true;
    }
  }
  // Resize after sustained frame pressure. Hysteresis avoids reallocating targets on isolated slow frames.
  function measure(dt,playing=state.playing) {
    if (!playing || dt<=0 || dt>1) return;
    measuredTime+=dt; measuredFrames++;
    if (measuredTime<1.6 || measuredFrames<12) return;
    const average=measuredTime/measuredFrames;
    if (average>0.0195) quality=Math.max(0.56,quality-0.12);
    else if (average<0.0176) quality=Math.min(1,quality+0.055);
    measuredTime=0; measuredFrames=0;
  }
  function frame(now) {
    request=0;
    if (!renderer || document.hidden || postcard.open) return;
    try { drawFrame(now); }
    catch (error) { renderFailure(error); }
  }
  function turning() {
    return Math.abs(state.targetYaw-state.yaw)+Math.abs(state.targetPitch-state.pitch)>.00003;
  }
  function drawFrame(now) {
    if(realMode) { drawRealFrame(now); return; }
    const dt=lastStamp===null ? 0 : (now-lastStamp)/1000; lastStamp=now;
    measure(dt); adjustSize();
    // A slow device must not get more challenge time. Only the scenic clock is clamped.
    experience?.advance(dt, state.playing);
    const step=Math.min(dt,.12)*.74;
    if (held.size) F.look(state,step*(Number(held.has('ArrowRight'))-Number(held.has('ArrowLeft'))),
      step*(Number(held.has('ArrowUp'))-Number(held.has('ArrowDown'))));
    const locked = challengePaused();
    const moving=!locked && (state.playing || state.transition || turning());
    // Pausing a timed run freezes an unfinished turn too, so it cannot be
    // composed while the challenge clock is stopped.
    if (!locked) F.advance(state,dt);
    if (dirty || moving) {
      const shot=F.camera(state);
      drawHarbour(shot);
      const settled = !state.playing && !state.transition && !turning();
      if (dirty || settled || now-lastReadout>90) { updateReadout(shot); lastReadout=now; }
      dirty=false;
    }
    if (!locked && (state.playing || state.transition || held.size || turning())) queueFrame();
    else lastStamp=null;
  }
  function stop() {
    if (request) cancelAnimationFrame(request);
    request=0; lastStamp=null; clearInput();
  }
  function drawHarbour(shot) {
    if(realMode) renderer.renderReal(shot,RC.sample(realState.minute,realState.weather),
      [RT.ferryPose(realState.minute),RT.ferryPose(realState.minute,1)],realState.magnification);
    else renderer.render(shot, state.worldTime, state.weather.values, state.lighting.values, state.magnification);
  }
  function failure(title,detail) {
    stop(); renderer=null; canvas.dataset.status='unavailable';
    if (tutorialPlayback !== null) {
      if (experience?.running) state.playing = tutorialPlayback;
      tutorialPlayback = null;
    }
    byId('error-title').textContent=title; byId('error-detail').textContent=detail;
    byId('error-panel').hidden=false; document.body.classList.add('unavailable');
    byId('render-label').textContent='RENDER OFFLINE';
    renderControls.forEach(control=>{control.disabled=true;});
    experience?.setAvailable(false);
    updateLocks();
  }
  function renderFailure(error) {
    if (renderer) renderer.dispose();
    console.error('Nightferry renderer:',error.message);
    if (error.message==='WebGL unavailable') {
      failure('WebGL is unavailable','Enable hardware acceleration in a WebGL-capable browser, then reopen this file to view the harbour.');
    } else {
      failure('The harbour could not be drawn','Your graphics device could not prepare the scene. Try a smaller window and reload the page.');
    }
  }
  function start() {
    try {
      renderer=new HarbourRenderer(canvas,city); lastSize=[0,0]; adjustSize();
      buildCharts();
      drawHarbour(currentShot());
      canvas.dataset.status='ready'; byId('error-panel').hidden=true; document.body.classList.remove('unavailable');
      byId('render-label').textContent='LIVE RENDER';
      renderControls.forEach(control=>{control.disabled=false;});
      experience?.setAvailable(true);
      updateButtons();
    } catch (error) { renderFailure(error); }
  }
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault(); failure('Graphics connection interrupted','The flight will return when your browser restores the graphics connection.');
  });
  canvas.addEventListener('webglcontextrestored',start);
  document.addEventListener('visibilitychange',()=>{
    stop(); measuredTime=0; measuredFrames=0; dirty=true;
    queueFrame();
  });
  function updateRealReadout() {
    const sample=RC.sample(realState.minute,realState.weather), f=RT.feature(realState.selected);
    const framed=RT.framing(realState,canvas.width/Math.max(1,canvas.height));
    byId('real-clock').textContent=sample.clockLabel;
    byId('real-tide').textContent='鰂魚涌預報潮位 '+sample.tideMetres.toFixed(2)+' m CD · 海圖基準面';
    byId('real-weather-readout').textContent=sample.weatherLabel+' · '+sample.temperatureC.toFixed(1)+'°C（情景）';
    byId('real-wind-readout').textContent=sample.windLabel;
    byId('real-feature-fact').textContent=f.fact;
    byId('real-feature-note').textContent=f.note;
    byId('real-count').textContent=realState.stamps.length+' / 6';
    const next=RT.features.find(subject=>!realState.stamps.includes(subject.id));
    byId('real-book-complete').hidden=!!next;
    byId('real-next-subject').hidden=!next || !realState.stamps.includes(f.id);
    if(next) byId('real-next-subject').textContent='下一頁 · '+next.short+' ↗';
    byId('real-subject').value=realState.selected;
    byId('real-time').value=Math.round(realState.minute);
    byId('real-time').setAttribute('aria-valuetext',sample.clockLabel+'，預報潮位 '+sample.tideMetres.toFixed(2)+' 米');
    byId('real-weather').value=realState.weather;
    byId('real-play').textContent=realState.minute>=1440?'由午夜開始':realState.playing?'暫停時間':'繼續時間';
    byId('real-play').setAttribute('aria-pressed',String(realState.playing));
    byId('real-glass').textContent='望遠 '+realState.glass+'×';
    byId('real-shot-status').textContent=realState.stamps.includes(f.id)?'呢個地標已收入手記；可以揀下一個。':framed.message;
    byId('real-shutter').classList.toggle('ready',framed.ready);
    byId('viewfinder').classList.toggle('ready',framed.ready);
    byId('focus-tag').textContent=f.short+(realState.stamps.includes(f.id)?' · 已集印':framed.ready?' · 可以影喇':' · 對準地標');
    document.body.classList.toggle('paused',!realState.playing);
    document.body.classList.toggle('magnified',realState.glass>1);
    for(const id of RT.views) {
      const active=realState.view===id, button=byId('real-view-'+id);
      button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));
    }
    const boat=RT.ferryPose(realState.minute);
    byId('real-transport').textContent='30× 時間 · '+(realState.minute<390 || realState.minute>1410?'渡輪休息':boat.running?'示意渡輪前往 '+boat.destination:'示意渡輪靠泊中')+' · 航程約 9 分鐘';
    RT.drawMap(byId('real-map'),realState,canvas.width/Math.max(1,canvas.height));
  }
  function drawRealFrame(now) {
    const dt=lastStamp===null?0:(now-lastStamp)/1000;lastStamp=now;
    if(realState.playing) measure(dt,realState.playing);
    adjustSize();
    const step=Math.min(Math.max(0,dt),.12)*.74;
    if(held.size) RT.look(realState,step*(Number(held.has('ArrowRight'))-Number(held.has('ArrowLeft')))/realState.magnification,
      step*(Number(held.has('ArrowUp'))-Number(held.has('ArrowDown')))/realState.magnification);
    const moving=realState.playing || RT.turning(realState) || held.size;
    RT.advance(realState,dt);
    if(dirty || moving) {
      drawHarbour(currentShot());
      if(dirty || !moving || now-lastReadout>90) { updateRealReadout();lastReadout=now; }
      dirty=false;
    }
    if(realState.playing || RT.turning(realState) || held.size) queueFrame();
    else lastStamp=null;
  }
  const originalCanvasLabel=canvas.getAttribute('aria-label');
  function toggleReality() {
    if(!renderer || experience?.running || postcard.open) return;
    stop();
    if(experience.tutorialOpen) experience.closeTutorial();
    realMode=!realMode;
    document.body.classList.toggle('real-mode',realMode);
    byId('real-mode').setAttribute('aria-pressed',String(realMode));
    byId('real-mode').textContent=realMode?'返原創夜渡':'實景維港 ↗';
    for(const id of ['real-heading','real-clock-card','real-attribution','real-panel','real-console']) byId(id).hidden=!realMode;
    byId('journey-panel').hidden=realMode;
    canvas.setAttribute('aria-label',realMode?'根據政府地理資料重建嘅中環至尖沙咀維多利亞港。拖鏡或方向鍵望景；1 至 4 揀視角；C 拍攝地標。':originalCanvasLabel);
    setFocusMode(false); updateButtons();
    if(!realMode) updateReadout(F.camera(state));
    invalidate();
  }
  realState.stamps=RT.read(realStorage());
  byId('real-mode').addEventListener('click',toggleReality);
  byId('street-shift').addEventListener('click',event=>{
    if(experience?.running) event.preventDefault();
  });
  for(const id of RT.views) byId('real-view-'+id).addEventListener('click',()=>{
    if(!realMode || !renderer) return;
    RT.chooseView(realState,id);clearInput();updateButtons();
  });
  byId('real-time').addEventListener('input',()=>{
    if(!realMode || !renderer) return;
    RT.seek(realState,Number(byId('real-time').value));lastStamp=null;updateButtons();
  });
  byId('real-weather').addEventListener('change',()=>{
    if(!realMode || !renderer) return;
    realState.weather=byId('real-weather').value;updateButtons();
  });
  byId('real-subject').addEventListener('change',()=>{
    if(!realMode || !renderer) return;
    realState.selected=RT.feature(byId('real-subject').value).id;updateButtons();
  });
  byId('real-guide').addEventListener('click',()=>{
    if(!realMode || !renderer) return;
    RT.guide(realState,realState.selected);clearInput();updateButtons();
  });
  byId('real-play').addEventListener('click',()=>{if(realMode && renderer)togglePlay();});
  byId('real-glass').addEventListener('click',()=>{if(realMode && renderer)changeGlass();});
  byId('real-shutter').addEventListener('click',()=>{if(realMode)takeShot();});
  byId('real-next-subject').addEventListener('click',()=>{
    if(!realMode || !renderer || byId('real-next-subject').hidden) return;
    const next=RT.features.find(subject=>!realState.stamps.includes(subject.id));
    if(next) { RT.guide(realState,next.id);clearInput();updateButtons(); }
  });
  experience = HarbourExperience.create({
    invalidate, getSeed: () => city.seed, onShutter: takeShot,
    onGuide(mission) {
      if (challengePaused()) return;
      setFocusMode(false);
      choose(mission.route); chooseLookout(mission.subject);
      F.setGlass(state, 1); resetLook(); updateButtons();
    },
    onTutorialStart() { setFocusMode(false); },
    onTutorialOpen() {
      setFocusMode(false);
      if (experience?.running && tutorialPlayback === null) {
        tutorialPlayback = state.playing; state.playing = false; clearInput(); lastStamp = null;
        updateButtons();
      }
    },
    onTutorialClose() {
      if (tutorialPlayback !== null) {
        if (experience?.running) state.playing = tutorialPlayback;
        tutorialPlayback = null; lastStamp = null; updateButtons();
      }
    },
    onChallengeStart() {
      challengeRestore = {speed: state.speed, playing: state.playing};
      state.speed = 1; state.playing = true; lastStamp = null; clearInput(); setFocusMode(false);
      updateButtons();
    },
    onChallengeEnd() {
      if (challengeRestore) {
        state.speed = challengeRestore.speed; state.playing = challengeRestore.playing;
        challengeRestore = null;
      }
      tutorialPlayback = null; lastStamp = null; clearInput(); updateButtons();
    }
  });
  start();
})();

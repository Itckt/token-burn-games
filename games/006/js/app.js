(function () {
  'use strict';
  const { ride: R, math, camera: C, instruments, icons, weather, signals, shuttle, boarding, daylight, comfort } = Nightline;
  const { byId, write } = Nightline.dom;
  const scene = byId('scene'), guide = byId('guide');
  const ride = R.createRide(), camera = C.createCamera();
  const soundContext = window.AudioContext || window.webkitAudioContext;
  const sound = Nightline.audio.createAudio(soundContext);
  const controls = Array.from(document.querySelectorAll('[data-action]'));
  const views = ['front', 'platform', 'left', 'saloon'].map(preset => ({ preset, button: byId('view-' + preset) }));
  const soundButton = byId('sound'), fullscreenButton = byId('fullscreen');
  const heldKeys = new Set();
  const refreshPanel = instruments.bind(ride, camera);
  let renderer = null, frameId = null, previousTime = null, hudTime = -Infinity, experience = null, hongKong = null, railDesk = null;
  let dirty = true, hadShuttle = false, skyRefreshAt = 0, soundOn = false, audioRevision = 0, pointer = null, noticeTimer;
  let repeatButton = null, repeatTimer = null;
  function notify(message) {
    const el = byId('notice');
    clearTimeout(noticeTimer);
    el.textContent = message;
    el.hidden = !message;
    if (message) noticeTimer = setTimeout(() => { el.hidden = true; }, 2700);
  }
  function modalOpen() { return guide.open || Boolean(experience?.modalOpen()) || Boolean(hongKong?.modalOpen()) || Boolean(railDesk?.modalOpen()); }
  function refreshHUD() { refreshPanel(Boolean(renderer)); experience?.refresh(Boolean(renderer)); hongKong?.refresh(); }

  function viewButtons() {
    for (const { preset, button } of views) button.setAttribute('aria-pressed', String(camera.preset === preset));
  }
  function queueFrame() {
    if (frameId === null && renderer && !document.hidden && !modalOpen()) frameId = requestAnimationFrame(frame);
  }
  function invalidate() { dirty = true; queueFrame(); }
  function setView(preset) { C.setView(camera, preset); viewButtons(); refreshHUD(); queueFrame(); }
  function stopFrames() {
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null; previousTime = null;
  }
  function syncAudio() {
    sound.update(ride, !renderer || document.hidden || modalOpen());
    sound.setServiceOpen(Boolean(railDesk?.modalOpen()) && !document.hidden);
  }
  function lookDirection() { return Number(heldKeys.has('ArrowRight')) - Number(heldKeys.has('ArrowLeft')); }

  function frame(now) {
    frameId = null;
    const dt = previousTime === null ? 0 : math.clamp((now - previousTime) / 1000, 0, 0.10);
    previousTime = now;
    const { position, door, phase, time } = ride;
    const occupied = signals.secondsToClear(ride) > 0;
    const weatherWasActive = weather.active(ride.weather), crossing = ride.car.call.crossing;
    const wasSwinging = comfort.active(ride.swing);
    R.advance(ride, dt);
    experience?.advance();
    const turn = lookDirection();
    const turning = turn !== 0 && turn * camera.goalYaw < Math.PI;
    if (turning && dt) { C.pan(camera, turn * dt * 1.65, 0); viewButtons(); }
    const looking = C.advance(camera, dt);
    const weatherActive = !ride.paused && weather.active(ride.weather);
    const swinging = !ride.paused && comfort.active(ride.swing);
    const cabActivity = ride.time !== time &&
      (weatherWasActive || weatherActive || crossing || ride.car.call.crossing || wasSwinging || swinging);
    const traffic = shuttle.carsAt(ride.position, ride.time);
    const passing = ride.time !== time && (hadShuttle || traffic.length > 0);
    hadShuttle = traffic.length > 0;
    const signalChanged = occupied !== (signals.secondsToClear(ride) > 0);
    const skyChanged = ride.berth === null && ride.time >= skyRefreshAt && R.openAir(position) > 0;
    if (dirty || looking || position !== ride.position || door !== ride.door || phase !== ride.phase || cabActivity || passing || signalChanged || skyChanged) {
      renderer.render(ride, camera, traffic);
      skyRefreshAt = ride.time + daylight.SECONDS_PER_MINUTE;
      dirty = false;
    }
    const driving = !ride.paused && boarding.active(ride);
    const needsFrame = driving || weatherActive || swinging || turning || C.moving(camera);
    const nearBoard = R.gaugePosition(ride) !== null;
    if (now - hudTime >= (nearBoard ? 1000 / 30 : 100) || phase !== ride.phase || !needsFrame) {
      refreshHUD(); syncAudio(); hudTime = now;
    }
    if (needsFrame) queueFrame();
    else previousTime = null;
  }

  function dispatch(action) {
    if (!renderer || document.hidden || modalOpen()) return;
    if (experience?.action(action)) { refreshHUD(); return; }
    if (action === 'center') { setView('front'); return; }
    if (action === 'leftView') { setView('left'); return; }
    if (action === 'saloon') { setView('saloon'); return; }
    if (action === 'view') { setView(camera.preset === 'platform' ? 'front' : 'platform'); return; }
    if (action === 'cruise') {
      if (!ride.paused && !ride.alignment) {
        while (ride.target < 60) R.command(ride, 'faster');
        while (ride.target > 60) R.command(ride, 'slower');
        if (ride.coasting) R.command(ride, 'coast');
      }
    } else {
      const previousDuty = ride.duty;
      const message = R.command(ride, action);
      notify(message || (action === 'mode' && previousDuty === 'mark' && !ride.manual ? '已改自動停車；精準停車任務已取消。' : ''));
    }
    if (['signals', 'shift', 'guard', 'bell', 'doors'].includes(action)) dirty = true;
    if (action === 'pause') { previousTime = null; releaseSpeedButton(); }
    refreshHUD(); syncAudio(); queueFrame();
  }
  function releasePointer() {
    const id = pointer?.id;
    pointer = null;
    if (id !== undefined && scene.hasPointerCapture(id)) scene.releasePointerCapture(id);
    scene.classList.remove('dragging');
  }
  function releaseInput() {
    heldKeys.clear();
    controls.forEach(el => el.classList.remove('pressed'));
    releaseSpeedButton();
    releasePointer();
  }
  function toggleGuide() {
    if (guide.open) { guide.close(); return; }
    releaseInput(); guide.showModal(); byId('guide-close').focus({ preventScroll: true }); stopFrames(); syncAudio();
  }
  byId('guide-open').addEventListener('click', toggleGuide);
  byId('guide-close').addEventListener('click', () => guide.close());
  guide.addEventListener('close', () => { previousTime = null; scene.focus({ preventScroll: true }); syncAudio(); invalidate(); });
  guide.addEventListener('click', e => {
    if (e.target !== guide) return;
    const box = guide.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) guide.close();
  });
  function focusCab(e) { if (e.detail > 0) scene.focus({ preventScroll: true }); }
  for (const { preset, button } of views) button.addEventListener('click', e => { setView(preset); focusCab(e); });
  controls.forEach(button => button.addEventListener('click', e => {
    if (button.skipPointerClick && e.detail > 0) { button.skipPointerClick = false; return; }
    dispatch(button.dataset.action); focusCab(e);
  }));
  // Pointer holds repeat at a fixed pace, including on touch screens. Capture
  // keeps an off-button release from leaving the throttle running.
  function releaseSpeedButton() {
    clearTimeout(repeatTimer); repeatTimer = null;
    const held = repeatButton; repeatButton = null;
    if (!held) return;
    if (![...heldKeys].some(code => R.keyAction(code) === held.button.dataset.action)) held.button.classList.remove('pressed');
    if (held.button.hasPointerCapture(held.id)) held.button.releasePointerCapture(held.id);
  }
  for (const button of controls.filter(el => ['faster', 'slower'].includes(el.dataset.action))) {
    button.addEventListener('pointerdown', e => {
      if (e.button !== 0 || button.disabled || !renderer || ride.paused || modalOpen()) return;
      releaseSpeedButton();
      e.preventDefault(); scene.focus({ preventScroll: true });
      button.skipPointerClick = true;
      repeatButton = { button, id: e.pointerId };
      button.setPointerCapture(e.pointerId); button.classList.add('pressed');
      dispatch(button.dataset.action);
      function repeat() {
        if (!repeatButton || repeatButton.button !== button || ride.paused || modalOpen() || document.hidden) { releaseSpeedButton(); return; }
        dispatch(button.dataset.action); repeatTimer = setTimeout(repeat, 140);
      }
      repeatTimer = setTimeout(repeat, 360);
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(event, e => { if (repeatButton?.id === e.pointerId) releaseSpeedButton(); });
    }
  }
  const dutyChoice = byId('duty-select');
  let pickingByPointer = false;
  dutyChoice.addEventListener('pointerdown', () => { pickingByPointer = true; });
  for (const event of ['keydown', 'blur', 'pointercancel']) {
    dutyChoice.addEventListener(event, () => { pickingByPointer = false; });
  }
  dutyChoice.addEventListener('change', () => {
    if (renderer && !document.hidden && !modalOpen()) {
      const message = R.selectDuty(ride, dutyChoice.value);
      notify(message || (ride.duty === 'mark' ? '精準停車：已啟用手動模式。留意 Brake now，再按 Space 煞停。' : ''));
      if (!message && pickingByPointer) scene.focus({ preventScroll: true });
    }
    pickingByPointer = false;
    refreshHUD();
  });
  window.addEventListener('keydown', e => {
    if (document.hidden || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    if (e.target.closest?.('input') || e.target.closest?.('select') || e.target.closest?.('textarea') || e.target.isContentEditable) return;
    const action = e.code === 'KeyF' ? 'capture' : R.keyAction(e.code);
    if (!action) return;
    const mapDialog = railDesk?.modalOpen() ? railDesk : hongKong?.modalOpen() ? hongKong : null;
    if (mapDialog) {
      if (action === 'dismiss') { e.preventDefault(); mapDialog.dismiss(); }
      return;
    }
    if (experience?.modalOpen()) {
      if (action === 'dismiss') { e.preventDefault(); experience.dismiss(); }
      return;
    }
    if (action === 'help' || (action === 'dismiss' && guide.open)) {
      e.preventDefault();
      if (!e.repeat) toggleGuide();
      return;
    }
    if (!renderer || modalOpen() || action === 'dismiss') return;
    // Keep native keyboard activation for controls reached by Tab.
    if (action === 'brake' && (e.target.closest?.('button') || e.target.closest?.('summary'))) return;
    e.preventDefault();
    if (e.repeat && action !== 'faster' && action !== 'slower') return;
    heldKeys.add(e.code);
    if (action === 'left' || action === 'right') { queueFrame(); return; }
    controls.filter(el => el.dataset.action === action).forEach(el => el.classList.add('pressed'));
    dispatch(action);
  });
  window.addEventListener('keyup', e => {
    const action = e.code === 'KeyF' ? 'capture' : R.keyAction(e.code);
    if (!heldKeys.delete(e.code)) return;
    if (action === 'left' || action === 'right') { if (lookDirection()) queueFrame(); return; }
    if (![...heldKeys].some(code => R.keyAction(code) === action) && repeatButton?.button.dataset.action !== action) {
      controls.filter(el => el.dataset.action === action).forEach(el => el.classList.remove('pressed'));
    }
  });
  scene.addEventListener('pointerdown', e => {
    if (!renderer || modalOpen() || e.button !== 0 || pointer) return;
    scene.focus({ preventScroll: true });
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
    scene.setPointerCapture(e.pointerId);
    scene.classList.add('dragging');
  });
  scene.addEventListener('pointermove', e => {
    if (!pointer || pointer.id !== e.pointerId) return;
    const sensitivity = 2.15 / Math.max(180, scene.clientHeight);
    C.pan(camera, (e.clientX - pointer.x) * sensitivity, (pointer.y - e.clientY) * sensitivity);
    pointer.x = e.clientX; pointer.y = e.clientY;
    viewButtons(); queueFrame();
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    scene.addEventListener(name, e => { if (pointer?.id === e.pointerId) releasePointer(); });
  }
  window.addEventListener('blur', releaseInput);
  document.addEventListener('visibilitychange', () => {
    releaseInput(); stopFrames(); syncAudio();
    if (!document.hidden) invalidate();
  });

  function soundLabel() {
    write('sound-label', soundOn ? 'Sound on' : 'Sound off');
    write('rail-sound', soundOn ? '♪ 開' : '♪ 關');
    byId('rail-sound').setAttribute('aria-pressed', String(soundOn));
    soundButton.setAttribute('aria-pressed', String(soundOn));
    soundButton.setAttribute('aria-label', soundOn ? 'Mute sound' : 'Enable sound');
    icons.draw(soundButton.querySelector('canvas'), soundOn ? 'sound' : 'muted');
  }
  async function toggleSound(e) {
    const revision = ++audioRevision;
    soundOn = !soundOn; soundLabel();
    if (!railDesk?.modalOpen()) focusCab(e);
    try { await sound.setEnabled(soundOn); }
    catch {
      if (revision !== audioRevision) return;
      soundOn = false; sound.setEnabled(false);
      soundLabel(); notify('Audio is unavailable in this browser.');
    }
    syncAudio();
  }
  soundButton.addEventListener('click', toggleSound);
  byId('rail-sound').addEventListener('click', toggleSound);
  byId('rail-sound').disabled = !soundContext;
  fullscreenButton.disabled = !document.documentElement.requestFullscreen || document.fullscreenEnabled === false;
  fullscreenButton.addEventListener('click', async e => {
    focusCab(e);
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { notify('Fullscreen is unavailable in this window.'); }
  });
  document.addEventListener('fullscreenchange', () => {
    const label = document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen';
    fullscreenButton.setAttribute('aria-label', label); fullscreenButton.title = label;
    icons.draw(fullscreenButton.querySelector('canvas'), document.fullscreenElement ? 'collapse' : 'expand');
    invalidate();
  });

  function availability(message) {
    byId('scene-error').hidden = Boolean(renderer);
    if (message) write('error-detail', message);
    for (const el of [...controls, ...views.map(view => view.button)]) el.disabled = !renderer;
    soundButton.disabled = !renderer || !soundContext;
    if (!soundContext) soundButton.title = 'Audio is unavailable in this browser.';
    refreshHUD(); syncAudio();
  }
  function startRenderer() {
    try {
      renderer = Nightline.renderer.createRenderer(scene);
      availability(); invalidate();
    } catch {
      renderer = null;
      availability('Enable WebGL or hardware acceleration in your browser, then reopen this page.');
    }
  }
  scene.addEventListener('webglcontextlost', e => {
    e.preventDefault(); releaseInput(); stopFrames();
    if (renderer) renderer.cancelPreparation();
    renderer = null;
    availability('The graphics connection was interrupted. Your ride will resume here when it returns.');
  });
  scene.addEventListener('webglcontextrestored', startRenderer);
  const drawIcons = () => document.querySelectorAll('[data-icon]').forEach(el => icons.draw(el));
  window.addEventListener('resize', () => { drawIcons(); invalidate(); });
  if (window.ResizeObserver) new ResizeObserver(invalidate).observe(scene);
  const modalTransport = {
    suspend: () => { releaseInput(); stopFrames(); syncAudio(); },
    resume: () => { previousTime = null; refreshHUD(); syncAudio(); invalidate(); }
  };
  experience = Nightline.experience.bind(ride, camera, {
    ...modalTransport, command: dispatch, view: setView, notify, wake: invalidate
  });
  hongKong = Nightline.hkExperience.bind(ride, {
    ...modalTransport,
    apply: (presetId, minute) => {
      const sample = daylight.setHongKong(ride.clock, presetId, minute);
      ride.weather.rain = Boolean(sample.rain);
      dirty = true;
      notify('已套用 ' + sample.date + ' ' + sample.timeLabel + ' HKT；按 N 可返回原創行車時段。');
    }
  });
  railDesk = Nightline.railDesk.bind({ ...modalTransport, chime: sound.ticketChime });
  drawIcons();
  startRenderer();
})();

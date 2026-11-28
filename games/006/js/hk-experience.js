(function () {
  'use strict';
  const { geography: G, hkEnvironment: E, hkFieldwork: F, hkScene: S } = Nightline;
  const { byId, write, element } = Nightline.dom;
  const STORAGE_KEY = 'nightline.kowloon.fieldnotes.v1';
  const directions = ['北','東北','東','東南','南','西南','西','西北'];
  const notes = {
    'kowloon-tong': '真實嘅九龍塘站係觀塘綫與東鐵綫交匯站。浸大官方指引由 A2 出口，經沙福道、窩打老道北行，再轉聯合道去校園。',
    'kowloon-a2': 'A2 出口位於沙福道附近。浸大官方步行指引由呢度出發，經窩打老道、聯合道；一般約 10–15 分鐘。',
    'hkbu-wys': '伍宜孫博士大樓位於浸會大學道校園，樓高 13 層。2026 年 5 月 4 日由教學及行政大樓（AAB）正式改名，現用縮寫 WYS。',
    'lok-fu': '樂富站喺九龍塘站東面稍為偏北，係觀塘綫相鄰一站。立體街區呈現兩站真實位置；原創遊戲環線嘅鐵路長度唔係呢條真鐵路嘅里程。',
    'kowloon-tsai-ground': '九龍仔運動場喺延文禮士道 13 號，有 8 線 400 米全天候跑道同天然草地足球場。場地形狀、位置同方向取自地理資料。'
  };
  function bind(ride, actions) {
    const dialog = byId('hk-dialog'), canvas = byId('hk-canvas');
    let saved = null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw && raw.length < 4096) { const parsed = JSON.parse(raw); if (parsed?.version === 1) saved = parsed; }
    } catch { /* The field notebook also works when file storage is blocked. */ }
    const mission = F.create(saved), pois = G.data.pois, walkRoute = G.data.walkRoute;
    let map = null, camera = null, frame = null, prepareFrame = null, selected = null, focusOnLoad = false;
    let preset = 'november', minute = E.getPreset(preset).startMinute, env = E.sample(preset, minute);
    let animationStart = null, needsDraw = true, contextLost = false;
    let walkMetres = 0, walkPlaying = false, walkPrevious = null;
    const pointers = new Map(), pins = new Map(), choices = new Map(), roadLabels = [];

    function save() {
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(F.serialize(mission))); }
      catch { /* In-memory notes remain usable for this session. */ }
    }
    function modalOpen() { return dialog.open; }
    function stopFrames() {
      if (frame !== null) cancelAnimationFrame(frame);
      if (prepareFrame !== null) cancelAnimationFrame(prepareFrame);
      prepareFrame = null;
      frame = null; animationStart = null; walkPrevious = null;
    }
    function queueDraw() {
      needsDraw = true;
      if (frame === null && map && dialog.open && !document.hidden) frame = requestAnimationFrame(draw);
    }
    function placeLabel(label, position, margin) {
      const point = map.project(camera, position);
      const visible = point && point.visible && point.x >= margin && point.y >= 45 &&
        point.x <= canvas.clientWidth - margin && point.y < canvas.clientHeight - 45;
      label.hidden = !visible;
      if (visible) { label.style.left = point.x.toFixed(1) + 'px'; label.style.top = point.y.toFixed(1) + 'px'; }
      return visible ? point : null;
    }
    function updateLabels() {
      const occupied = [];
      const overlaps = (a, b) => a.left < b.right + 5 && a.right > b.left - 5 && a.top < b.bottom + 5 && a.bottom > b.top - 5;
      const priority = poi => poi.id === selected ? 0 : F.TASKS.some(task => task.poi === poi.id) ? 1 : 2;
      for (const poi of pois.slice().sort((a,b) => priority(a) - priority(b))) {
        const pin = pins.get(poi.id), p = placeLabel(pin, poi.id, 40);
        if (!p) continue;
        const width = Math.min(190, 27 + (mission.active ? 7 : (poi.chinese || poi.name).length) * 11);
        const rect = { left:p.x-width/2, right:p.x+width/2, top:p.y-34, bottom:p.y };
        if (occupied.some(other => overlaps(rect, other))) pin.hidden = true;
        else occupied.push(rect);
      }
      for (const item of roadLabels) {
        const p = placeLabel(item.label, item.position, 65);
        if (!p) continue;
        const rect = { left:p.x-67, right:p.x+67, top:p.y-17, bottom:p.y+17 };
        if (occupied.some(other => overlaps(rect, other))) item.label.hidden = true;
        else occupied.push(rect);
      }
      // Project true north through the actual oblique camera, instead of
      // guessing the compass sign from an orbit angle.
      const center = map.project(camera, camera.target);
      const north = map.project(camera, [camera.target[0], camera.target[1], camera.target[2] - 100]);
      const northAngle = Math.atan2(north.x - center.x, center.y - north.y) * 180 / Math.PI;
      byId('hk-north-arrow').style.transform = 'rotate(' + northAngle.toFixed(1) + 'deg)';
      if (map.scale) {
        const choices = [10,20,50,100,200,500,1000];
        const metres = choices.find(value => map.scale(camera, value) >= 65) || 1000;
        const width = map.scale(camera, metres);
        const scale = byId('hk-scale');
        scale.textContent = metres + ' m';
        scale.style.width = width.toFixed(1) + 'px';
        scale.title = '畫面中心附近嘅水平比例尺';
      }
    }
    function draw(now) {
      frame = null;
      if (!dialog.open || !map || document.hidden) return;
      if (animationStart === null) animationStart = now;
      if (walkPlaying) {
        const dt = walkPrevious === null ? 0 : Math.max(0, Math.min(0.1, (now - walkPrevious) / 1000));
        walkPrevious = now;
        walkMetres = Math.min(walkRoute.lengthMetres, walkMetres + dt * 35);
        moveAlongRoute(); needsDraw = true;
        if (walkMetres >= walkRoute.lengthMetres) stopTour();
      }
      if (needsDraw || env.rain) {
        map.render(camera, { ...env, time: env.time + (now - animationStart) / 1000 });
        updateLabels(); needsDraw = false;
      }
      if ((env.rain || walkPlaying) && !document.hidden) frame = requestAnimationFrame(draw);
    }
    function startRenderer() {
      if (map || contextLost || !dialog.open) return;
      try {
        map = S.createRenderer(canvas, G);
        camera ||= S.createCamera(map.scene);
        byId('hk-error').hidden = true;
        byId('hk-road-labels').textContent = ''; roadLabels.length = 0;
        for (const item of map.scene.roadLabels || []) {
          const label = element('span', 'hk-road-sign');
          label.append(element('span', '', item.chinese || item.name), element('small', '', item.chinese ? item.name : ''));
          byId('hk-road-labels').append(label);
          roadLabels.push({ label, position: item.position });
        }
        if (selected) {
          map.setSelected(selected);
          if (focusOnLoad) { S.focus(camera, map.scene, selected); focusOnLoad = false; }
        }
        byId('hk-walk-toggle').disabled = false;
        queueDraw();
      } catch {
        map?.dispose(); map = null;
        byId('hk-walk-toggle').disabled = true;
        byId('hk-error').hidden = false;
        for (const pin of pins.values()) pin.hidden = true;
      } finally { byId('hk-loading').hidden = true; }
    }
    function prepareRenderer() {
      if (map || contextLost || prepareFrame !== null || !dialog.open || document.hidden) return;
      byId('hk-loading').hidden = false;
      byId('hk-error').hidden = true;
      // Leave one painted frame for the loading message before building the
      // local geometry. Closing / hiding the dialog cancels the pending work.
      prepareFrame = requestAnimationFrame(() => {
        prepareFrame = requestAnimationFrame(() => {
          prepareFrame = null;
          if (dialog.open && !document.hidden) startRenderer();
        });
      });
    }
    function clearPointers() {
      const ids = [...pointers.keys()]; pointers.clear();
      for (const id of ids) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
      canvas.classList.remove('dragging');
    }
    function open() {
      if (dialog.open) return;
      dialog.showModal(); actions.suspend();
      prepareRenderer(); refreshMission(); queueDraw();
      byId('hk-close').focus({ preventScroll: true });
    }
    function dismiss() { if (dialog.open) dialog.close(); }
    byId('hk-open').addEventListener('click', open);
    byId('hk-cab-open').addEventListener('click', open);
    byId('hk-close').addEventListener('click', dismiss);
    dialog.addEventListener('close', () => {
      clearPointers(); stopTour(); stopFrames(); byId('scene').focus({ preventScroll: true }); actions.resume();
    });
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dismiss();
    });

    function addFact(label, value) {
      const row = element('div', ''); row.append(element('dt', '', label), element('dd', '', value));
      byId('hk-place-facts').append(row);
    }
    function select(poiId) {
      const poi = pois.find(item => item.id === poiId);
      if (!poi) return;
      stopTour();
      selected = poiId;
      if (map) { S.focus(camera, map.scene, poiId); map.setSelected(poiId); queueDraw(); }
      else focusOnLoad = true;
      write('hk-place-type', poi.type === 'station' ? '鐵路地標 / 真座標' : '現地筆記 / FIELD NOTE');
      write('hk-place-name', poi.chinese || poi.name);
      write('hk-place-english', poi.name || '');
      write('hk-place-description', notes[poiId] || poi.description || '位置按隨遊戲附上嘅真實地理資料繪製。');
      byId('hk-place-facts').textContent = '';
      addFact('經緯度', poi.position[1].toFixed(5) + '°N, ' + poi.position[0].toFixed(5) + '°E');
      const origin = pois.find(item => item.id === 'kowloon-tong');
      if (origin && poiId !== origin.id) {
        const a = G.project(origin.position), b = G.project(poi.position);
        const east = b[0] - a[0], north = b[1] - a[1];
        const metres = Math.round(Math.hypot(east, north));
        const angle = (Math.atan2(east, north) * 180 / Math.PI + 360) % 360;
        addFact('距九龍塘', metres + ' m · ' + directions[Math.round(angle / 45) % 8] + '面（直線）');
      }
      if (Number.isFinite(poi.height) && Number.isFinite(poi.topHeight) && Number.isFinite(poi.baseHeight)) {
        addFact('樓宇高度', poi.height.toFixed(1) + ' m ≈ ' + poi.topHeight.toFixed(1) + ' − ' + poi.baseHeight.toFixed(1) + ' mPD');
        addFact('高度解讀', '政府大約高程差；唔係樓頂海拔，亦唔係逐層量度。');
      }
      if (poiId === 'kowloon-tsai-ground') addFact('跑道規格', '400 m · 8 線；康文署場地資料');
      if (poi.positionSource && poi.positionSource.includes('centroid')) addFact('位置定義', '資料多邊形嘅面積質心，唔代表建築物或場地入口。');
      if (poi.source) addFact('記錄編號', (poi.source.dataset === 'osm' ? 'OSM ' : '地政總署 ') + poi.source.featureId);
      addFact('資料性質', '位置／輪廓按資料；顏色、窗格同樹木造型係原創概括。');
      refreshMission();
    }
    for (const [index, poi] of pois.entries()) {
      const pin = element('button', 'hk-map-pin'); pin.type = 'button'; pin.hidden = true;
      pin.dataset.poi = poi.id; pin.setAttribute('aria-pressed', 'false');
      pin.addEventListener('click', () => select(poi.id));
      byId('hk-map-pins').append(pin); pins.set(poi.id, pin);
      const choice = element('button', ''); choice.type = 'button'; choice.dataset.poi = poi.id;
      choice.setAttribute('aria-pressed', 'false'); choice.addEventListener('click', () => select(poi.id));
      byId('hk-location-list').append(choice); choices.set(poi.id, { button: choice, index });
    }

    function refreshMission() {
      const task = F.current(mission);
      write('hk-progress', (mission.active ? mission.step : mission.notes.length) + ' / ' + F.TASKS.length);
      write('hk-mission-title', task ? task.title : mission.completed ? '四站完成，九龍觀察員。' : '睇線索，搵真地標。');
      write('hk-clue', task ? task.clue : mission.completed ? '四張筆記已記低。繼續自由探索、比較樓高同距離，或者換個時段，睇同一街區嘅光線。' : '由車站搵到校園，再認出 400 米跑道。你可以先自由睇地圖，準備好先開始；唔計時，慢慢認路。');
      write('hk-mission-start', mission.completed ? '重玩四站考察' : '開始四站考察');
      byId('hk-mission-start').hidden = mission.active;
      byId('hk-mission-cancel').hidden = !mission.active;
      byId('hk-observe').disabled = !task || !selected;
      for (const poi of pois) {
        const { button, index } = choices.get(poi.id), pin = pins.get(poi.id);
        const number = String(index + 1).padStart(2, '0');
        const label = mission.active ? '考察點 ' + number : (poi.chinese || poi.name);
        button.textContent = number + ' ' + label;
        pin.textContent = ''; pin.append(element('b', '', number), element('span', '', label));
        const on = selected === poi.id;
        button.setAttribute('aria-pressed', String(on)); pin.setAttribute('aria-pressed', String(on));
        pin.setAttribute('aria-label', label);
      }
    }
    byId('hk-mission-start').addEventListener('click', () => {
      stopTour(); F.start(mission); selected = null; map?.setSelected(null);
      if (map) S.reset(camera, map.scene);
      write('hk-feedback', '地標名暫時收起咗。揀啱位置，再按「記低呢個觀察」。');
      refreshMission(); queueDraw();
    });
    byId('hk-mission-cancel').addEventListener('click', () => {
      F.cancel(mission); write('hk-feedback', '已返回自由探索；完成過嘅筆記會保留。'); refreshMission();
    });
    byId('hk-observe').addEventListener('click', () => {
      const result = F.observe(mission, selected);
      write('hk-feedback', result.message + (result.ok ? ' ' + result.task.fact : ''));
      if (result.ok) save(); refreshMission();
    });

    function refreshEnvironment() {
      env = E.sample(preset, minute);
      byId('hk-preset').value = preset; byId('hk-minute').value = String(minute);
      write('hk-date', env.date); write('hk-time', env.timeLabel);
      byId('hk-minute').setAttribute('aria-valuetext', env.timeLabel + ' 香港時間');
      write('hk-sunrise', '日出 ' + env.sunrise); write('hk-sunset', '日落 ' + env.sunset);
      write('hk-sun-position', '太陽高度 ' + env.altitudeDegrees.toFixed(1) + '° · 方位 ' + env.azimuthDegrees.toFixed(0) + '°（正北 0°）');
      const normal = env.normal, container = byId('hk-normal-values'); container.textContent = '';
      for (const [label, value] of [['月均氣溫', normal.meanTemperatureC.toFixed(1) + ' °C'],
        ['月均相對濕度', normal.relativeHumidityPercent + ' %'], ['月平均雨量', normal.monthlyRainfallMM.toFixed(1) + ' mm'],
        ['月均雲量', normal.cloudPercent + ' %']]) {
        const row = element('div', ''); row.append(element('span', '', label), element('strong', '', value)); container.append(row);
      }
      animationStart = null; queueDraw();
    }
    byId('hk-preset').addEventListener('change', () => {
      try { const chosen = E.getPreset(byId('hk-preset').value); preset = chosen.id; minute = chosen.startMinute; refreshEnvironment(); }
      catch { byId('hk-preset').value = preset; }
    });
    byId('hk-minute').addEventListener('input', () => {
      const value = Number(byId('hk-minute').value);
      if (!Number.isFinite(value)) return;
      minute = Math.max(0, Math.min(1439, Math.round(value))); refreshEnvironment();
    });
    byId('hk-apply').addEventListener('click', () => { actions.apply(preset, minute); dismiss(); });

    function updateWalk() {
      const sample = G.routeSample(walkMetres);
      byId('hk-walk-range').value = String(walkMetres);
      byId('hk-walk-range').setAttribute('aria-valuetext', Math.round(walkMetres) + ' 米，' + sample.segment.label);
      write('hk-walk-progress', 'A2 → WYS 附近 · ' + Math.round(walkMetres / walkRoute.lengthMetres * 100) + '%');
      write('hk-walk-segment', sample.segment.label);
      write('hk-walk-distance', Math.round(walkMetres).toLocaleString() + ' / ' + Math.round(walkRoute.lengthMetres).toLocaleString() + ' m');
      byId('hk-walk-toggle').setAttribute('aria-pressed', String(walkPlaying));
      write('hk-walk-toggle', walkPlaying ? '暫停導覽' : walkMetres >= walkRoute.lengthMetres ? '重新導覽' : walkMetres > 0 ? '繼續導覽' : '開始導覽');
    }
    function stopTour() { walkPlaying = false; walkPrevious = null; updateWalk(); }
    function moveAlongRoute() {
      if (map && S.follow) S.follow(camera, map.scene, walkMetres);
      updateWalk();
    }
    byId('hk-walk-range').max = String(walkRoute.lengthMetres);
    byId('hk-walk-toggle').disabled = true;
    byId('hk-walk-toggle').addEventListener('click', () => {
      if (!map || document.hidden) return;
      if (walkPlaying) { stopTour(); return; }
      if (walkMetres >= walkRoute.lengthMetres) walkMetres = 0;
      walkPlaying = true; walkPrevious = null; selected = null; map.setSelected(null);
      moveAlongRoute(); refreshMission(); queueDraw();
    });
    byId('hk-walk-range').addEventListener('input', () => {
      const value = Number(byId('hk-walk-range').value);
      if (!Number.isFinite(value)) return;
      stopTour(); walkMetres = Math.max(0, Math.min(walkRoute.lengthMetres, value));
      selected = null; map?.setSelected(null); moveAlongRoute(); refreshMission(); queueDraw();
    });

    function adjust(fn) { if (!map) return; stopTour(); fn(); queueDraw(); }
    byId('hk-turn-left').addEventListener('click', () => adjust(() => S.orbit(camera, -Math.PI / 10, 0)));
    byId('hk-turn-right').addEventListener('click', () => adjust(() => S.orbit(camera, Math.PI / 10, 0)));
    byId('hk-zoom-in').addEventListener('click', () => adjust(() => S.zoom(camera, 0.8)));
    byId('hk-zoom-out').addEventListener('click', () => adjust(() => S.zoom(camera, 1.25)));
    function resetCamera() { adjust(() => S.reset(camera, map.scene)); }
    byId('hk-reset').addEventListener('click', resetCamera);
    byId('hk-north').addEventListener('click', () => adjust(() => { S.reset(camera, map.scene); camera.yaw = 0; }));
    canvas.addEventListener('wheel', event => {
      if (!map) return; event.preventDefault(); stopTour();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1);
      S.zoom(camera, Math.exp(Math.max(-0.5, Math.min(0.5, delta * 0.0015)))); queueDraw();
    }, { passive: false });
    canvas.addEventListener('pointerdown', event => {
      if (!map || event.button !== 0) return;
      event.preventDefault(); stopTour(); canvas.focus({ preventScroll: true });
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      canvas.setPointerCapture(event.pointerId); canvas.classList.add('dragging');
    });
    canvas.addEventListener('pointermove', event => {
      const before = pointers.get(event.pointerId);
      if (!map || !before) return;
      const after = { x: event.clientX, y: event.clientY };
      if (pointers.size === 2) {
        const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)[1];
        const oldDistance = Math.hypot(before.x - other.x, before.y - other.y);
        const newDistance = Math.hypot(after.x - other.x, after.y - other.y);
        if (oldDistance > 5 && newDistance > 5) S.zoom(camera, oldDistance / newDistance);
      } else if (pointers.size === 1) {
        const dx = after.x - before.x, dy = after.y - before.y;
        if (event.shiftKey) {
          const scale = (camera.distance || 1500) / Math.max(240, canvas.clientHeight);
          S.pan(camera, -dx * scale * Math.cos(camera.yaw) - dy * scale * Math.sin(camera.yaw),
            dx * scale * Math.sin(camera.yaw) - dy * scale * Math.cos(camera.yaw));
        } else S.orbit(camera, -dx * 0.006, dy * 0.004);
      }
      pointers.set(event.pointerId, after); queueDraw();
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type, event => {
      if (!pointers.delete(event.pointerId)) return;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      if (!pointers.size) canvas.classList.remove('dragging');
    });
    window.addEventListener('keydown', event => {
      if (!dialog.open || !map || document.hidden || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
      if (['input','select','textarea','button','summary','a'].some(tag => event.target.closest?.(tag))) return;
      const key = event.code;
      if (key === 'ArrowLeft') S.orbit(camera, -0.12, 0);
      else if (key === 'ArrowRight') S.orbit(camera, 0.12, 0);
      else if (key === 'ArrowUp') S.orbit(camera, 0, -0.07);
      else if (key === 'ArrowDown') S.orbit(camera, 0, 0.07);
      else if (key === 'Equal' || key === 'NumpadAdd') S.zoom(camera, 0.85);
      else if (key === 'Minus' || key === 'NumpadSubtract') S.zoom(camera, 1.18);
      else if (key === 'Home') S.reset(camera, map.scene);
      else return;
      event.preventDefault(); stopTour(); queueDraw();
    });
    window.addEventListener('blur', clearPointers);
    window.addEventListener('resize', queueDraw);
    if (window.ResizeObserver) new ResizeObserver(queueDraw).observe(canvas);
    document.addEventListener('visibilitychange', () => { clearPointers(); stopFrames(); if (!document.hidden) { prepareRenderer(); queueDraw(); } });
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault(); contextLost = true; clearPointers(); stopTour(); stopFrames(); map = null;
      byId('hk-loading').hidden = true;
      byId('hk-walk-toggle').disabled = true;
      byId('hk-error').hidden = false;
      write('hk-error-copy', '圖像連線中斷咗；考察進度會保留，恢復後喺原視角繼續。');
      for (const pin of pins.values()) pin.hidden = true;
      for (const item of roadLabels) item.label.hidden = true;
    });
    canvas.addEventListener('webglcontextrestored', () => { contextLost = false; prepareRenderer(); });

    function refresh() {
      byId('hk-cab-setting').hidden = !ride.clock.hongKong;
      if (!ride.clock.hongKong) return;
      const profile = ride.clock.hongKong;
      write('hk-cab-copy', profile.date + ' · 香港 HKT · ' + E.getPreset(profile.presetId).title +
        ' · ' + (ride.weather.rain ? '模擬雨景' : '模擬乾景') + '；按 N 回原創行車時段。');
    }
    const buildings = G.data.buildings, known = buildings.filter(item => Number.isFinite(item.height)).length;
    write('hk-data-line', G.data.roads.length.toLocaleString() + ' 段真道路／步徑 · ' + buildings.length.toLocaleString() +
      ' 個樓宇輪廓 · ' + known.toLocaleString() + ' 個有政府高程差' +
      (G.data.terrain ? ' · 政府地形約 20 m 格網' : ''));
    refreshMission(); refreshEnvironment(); refresh(); updateWalk();
    return { modalOpen, dismiss, refresh };
  }
  Nightline.hkExperience = { bind };
})();

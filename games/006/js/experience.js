(function () {
  'use strict';
  const { journey: J, ride: R, service, passengers, boarding, signals, shuttle } = Nightline;
  const { byId, write, element } = Nightline.dom;
  const STORAGE_KEY = 'nightline.kowloon.v1';

  function bind(ride, camera, actions) {
    let saved = {}, storageOK = true;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw && raw.length < 8192) {
        const value = JSON.parse(raw);
        if (value && value.version === 1) saved = value;
      }
    } catch { storageOK = false; }
    const state = J.create(saved.journey);
    const coach = { visible: saved.coachDone !== true, stage: 0, startCount: ride.sheet.count };
    const album = byId('album'), resultDialog = byId('journey-result');
    let online = false, stopKey = '', albumKey = '', currentOpportunity = null;

    function save() {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1,
          journey: J.serialize(state), coachDone: !coach.visible }));
        storageOK = true;
      } catch { storageOK = false; }
      write('save-status', storageOK ? '紀錄留喺呢部裝置' : '今次紀錄暫存；關閉頁面後可能清除');
    }
    function open(dialog, focusId) {
      if (dialog.open) return;
      dialog.showModal();
      actions.suspend();
      byId(focusId).focus({ preventScroll: true });
    }
    function close(dialog) { if (dialog.open) dialog.close(); }
    function modalOpen() { return album.open || resultDialog.open; }
    function dismiss() { close(resultDialog.open ? resultDialog : album); }
    for (const dialog of [album, resultDialog]) {
      dialog.addEventListener('close', () => {
        byId('scene').focus({ preventScroll: true });
        actions.resume();
      });
      dialog.addEventListener('click', event => {
        if (event.target !== dialog) return;
        const r = dialog.getBoundingClientRect();
        if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) close(dialog);
      });
    }

    function refreshAlbum() {
      const key = state.stamps.join('|');
      if (key === albumKey && byId('stamp-grid').children.length) return;
      albumKey = key;
      const grid = byId('stamp-grid'); grid.textContent = '';
      J.STAMPS.forEach((stamp, index) => {
        const collected = state.stamps.includes(stamp.id);
        const card = element('article', 'stamp-card' + (collected ? ' collected' : ''));
        card.dataset.stamp = stamp.id;
        const seal = element('div', 'stamp-seal', collected ? '已蓋印' : String(index + 1).padStart(2, '0'));
        seal.setAttribute('aria-hidden', 'true');
        const copy = element('div', 'stamp-copy');
        copy.append(element('h3', '', stamp.title), element('p', '', collected ? stamp.description : stamp.hint),
          element('span', 'stamp-status', collected ? '已收集 ✓' : '未收集'));
        card.append(seal, copy); grid.append(card);
      });
    }
    function start() {
      if (!online || modalOpen()) return;
      const message = J.start(state, ride);
      if (message) { actions.notify(message); return; }
      stopKey = '';
      actions.notify('開工！由' + R.STATIONS[ride.berth].chinese + '開始，行五程返嚟交更。');
      refresh(online);
      byId('scene').focus({ preventScroll: true });
      actions.wake();
    }
    byId('journey-start').addEventListener('click', start);
    byId('journey-cancel').addEventListener('click', () => {
      J.cancel(state); stopKey = '';
      actions.notify('已返回自由駕駛；列車位置同已集嘅印會保留。');
      refresh(online); byId('scene').focus({ preventScroll: true });
    });
    byId('album-open').addEventListener('click', () => { refreshAlbum(); open(album, 'album-close'); });
    byId('album-close').addEventListener('click', () => close(album));
    byId('album-return').addEventListener('click', () => close(album));
    byId('result-close').addEventListener('click', () => close(resultDialog));
    byId('journey-replay').addEventListener('click', () => { close(resultDialog); start(); });

    function result(result) {
      write('result-grade', result.grade + (result.newBest ? ' · 新紀錄！' : ''));
      write('result-score', String(result.score));
      write('result-summary', '五程行車 ' + service.clockLabel(result.seconds) + ' · 淨用電 ' + result.netEnergy.toFixed(2) + ' kWh');
      const box = byId('result-breakdown'); box.textContent = '';
      const totals = { timing: 0, comfort: 0, energy: 0 };
      for (const leg of result.legs) {
        const row = element('div', 'result-leg');
        row.append(element('strong', '', R.STATIONS[leg.to].chinese), element('b', '', leg.score + ' / 100'),
          element('span', '', '準時 ' + leg.points.timing + '/40 · 平穩 ' + leg.points.comfort + '/30 · 慳電 ' + leg.points.energy + '/30'));
        box.append(row);
        Object.keys(totals).forEach(key => { totals[key] += leg.points[key]; });
      }
      const weakest = ['timing', 'comfort', 'energy'].sort((a, b) =>
        totals[a] / (a === 'timing' ? 200 : 150) - totals[b] / (b === 'timing' ? 200 : 150))[0];
      const tips = {
        timing: '下次試吓：留意「Run time / booked」，唔好溜行得太早；冇動力時再按 C。',
        comfort: '下次試吓：喺月台開 Z 彎道限速，盡量用 ↓ 順住減速，少用 Space 強煞。',
        energy: '下次試吓：加速一段之後按 C 收油，用慣性行近月台；留意時間，唔好過早停低。'
      };
      write('result-tip', result.score === J.MAX_SCORE ? '滿分一更！可以試吓手動停站，或者收集齊五個沿線紀念印。' : tips[weakest]);
      save(); open(resultDialog, 'result-title');
    }

    function advanceCoach() {
      if (!coach.visible) return;
      if (ride.sheet.count > coach.startCount) { coach.stage = 4; return; }
      if (coach.stage === 0 && (ride.door > 0.8 || ride.berth === null)) coach.stage = 1;
      if (coach.stage < 2 && ride.berth === null) coach.stage = 2;
      if (coach.stage === 2 && ride.coasting) coach.stage = 3;
    }
    function advance() {
      advanceCoach();
      const event = J.update(state, ride);
      if (!event) return;
      if (event.type === 'finished') result(event.result);
      else actions.notify(R.STATIONS[event.leg.to].chinese + '到站 · 今程 ' + event.leg.score + ' 分 · 已完成 ' + event.count + ' / 5');
    }

    function finishCoach() {
      coach.visible = false; byId('coach').hidden = true;
      save(); byId('scene').focus({ preventScroll: true });
    }
    function exchangePending() {
      const { car } = ride, { call } = car;
      return Boolean(call.crossing || car.destinations[call.station] ||
        (call.boarded < call.queue.length && passengers.load(car) < passengers.CAPACITY));
    }
    function guardLesson() {
      if (coach.stage !== 1 || !ride.guard.enabled || ride.guard.cleared || ride.berth === null) return null;
      if (ride.phase === 'opening' || ride.phase === 'dwell' && exchangePending()) {
        return ['車長模式：先等上落完成。', '你開咗 J 車長模式，車門唔會自動關；等街坊上落完先繼續。', '等街坊上落', null];
      }
      if (ride.phase === 'dwell') return ['街坊上落完，可以關門。', '車長模式要你親自按 D 關門，等車門鎖好先響鐘。', 'D 關門', 'doors'];
      if (ride.phase === 'closing') return ['車門關緊，等一等。', '車門完全鎖好先可以響鐘放行。', '等車門鎖好', null];
      if (boarding.lamp(ride) === 2) return ['車門已鎖好，響鐘放行。', '按 B 響兩下鐘。揀好目標速度，就可以開車。', 'B 響鐘放行', 'bell'];
      return ['先完成月台上落客。', '車長模式要完成開門、上落客同關門程序，之後先可以出發。', 'D 開門', 'doors'];
    }
    byId('coach-skip').addEventListener('click', finishCoach);
    byId('coach-replay').addEventListener('click', () => {
      coach.visible = true; coach.startCount = ride.sheet.count;
      coach.stage = ride.berth === null ? (ride.coasting ? 3 : 2) : ride.door > 0.8 ? 1 : 0;
      save(); refresh(online);
    });
    byId('coach-action').addEventListener('click', () => {
      if (!online || ride.paused || modalOpen()) return;
      if (coach.stage === 0) { actions.view('platform'); actions.command('doors'); }
      else if (coach.stage === 1) {
        const lesson = guardLesson();
        if (lesson) { if (lesson[3]) actions.command(lesson[3]); }
        else { actions.view('front'); actions.command('cruise'); }
      }
      else if (coach.stage === 2) actions.command('coast');
      else if (coach.stage === 3 && ride.coasting && ride.speed < 0.05) actions.command('coast');
      else if (coach.stage === 3) actions.view('platform');
      else finishCoach();
      byId('scene').focus({ preventScroll: true });
    });
    function refreshCoach() {
      byId('coach').hidden = !coach.visible;
      if (!coach.visible) return;
      advanceCoach();
      const stalled = ride.coasting && ride.speed < 0.05 && ride.berth === null;
      const stages = [
        ['先開門，接街坊上車。', ride.guard.enabled ? '按 D 開門。列車會先落客、後上客；車長模式要你親自關門同響鐘。' : '按 D 開門。列車會先落客、後上客，完成後自動關門。', 'D 開門'],
        ['揀好速度，就可以出發。', '↑ 每次加 10 km/h。先試 60；車門完全閂好先會郁。', '設定 60 km/h'],
        ['有咗速度，試吓收油。', '行近 100 m、速度超過 40 km/h 再按 C；靠慣性行，少用啲電。', 'C 收油溜行'],
        [stalled ? '收油太早？唔緊要。' : '下一站，' + R.STATIONS[R.nextStation(ride.last)].chinese + '。',
          stalled ? '溜行停咗，目標速度仲保留住。再按 C 恢復動力，繼續行。' :
          ride.manual ? '你啟用咗手動停車。留意 Brake now，按 Space 煞停；到站會記低停車誤差。' :
          '自動停站會幫你煞車同對位。可以按 V 望月台，睇街坊上落。', stalled ? 'C 恢復動力' : 'V 望月台'],
        ['第一程完成，識揸喇！', '試吓五站夜更，或者按 F 收集沿途風景。進階操作喺駕駛台下面。', '開始自己玩']
      ];
      const guard = guardLesson();
      const [title, copy, button] = guard || stages[coach.stage];
      write('coach-number', coach.stage === 4 ? '✓' : String(coach.stage + 1).padStart(2, '0'));
      write('coach-step', coach.stage === 4 ? '新手第一程 · 完成' : '新手第一程 · ' + (coach.stage + 1) + ' / 4');
      write('coach-title', title); write('coach-copy', copy); write('coach-action', button);
      byId('coach-action').disabled = !online || ride.paused || (coach.stage === 2 && ride.speed < 40 / 3.6) || Boolean(guard && !guard[3]);
      byId('coach').classList.toggle('complete', coach.stage === 4);
    }

    function instruction() {
      if (!online) return '3D 畫面暫時未能啟動；你仍然可以打開按鍵指南。';
      if (ride.paused) return '行車已暫停。按 P 繼續；你仍然可以轉視角同按 F 蓋印。';
      if (ride.alignment) return '正慢慢對準停車位置，車門保持鎖上；完成後會自動開門。';
      if (ride.berth !== null) {
        if (ride.phase === 'opening') return '車門開緊，等街坊先落車。';
        if (ride.phase === 'dwell') {
          if (exchangePending()) {
            return ride.guard.enabled ? '街坊上落緊；等全部交換完成，再按 D 關門。' : '街坊上落緊；乘客交換完成先會自動關門。';
          }
          if (ride.guard.enabled) return '街坊上落完成：按 D 關門，燈號就緒後按 B 響鐘。';
          return ride.target ? '街坊上落完成，關門後會按已選速度開車。' : '揀定目標速度，關門後出發；目標 0 就會留喺月台。';
        }
        if (ride.phase === 'closing') return '車門關緊，未鎖好唔會開車。';
        if (ride.guard.enabled && !ride.guard.cleared) return boarding.lamp(ride) === 2 ? '車門已鎖好，按 B 響鐘出發。' : '車長模式：先按 D 開門完成上落客。';
        return '按 ↑ 加速出發，或者 D 開門上客。' + (ride.manual ? '手動停站已開。' : '自動停站已開。');
      }
      if (signals.secondsToClear(ride) && ride.speed < 0.05) return '紅燈等一等。保持目標速度，綠燈後會繼續；目標 0 要再按 ↑。';
      if (ride.coasting && ride.speed < 0.05) return '溜行停低咗：按 C 恢復動力，或者 ↑ 再加速。';
      if (ride.manual) return R.brakeCue(ride) === 'Brake now' ? '而家煞車！按 Space，目標停喺 S 板前後 1 m。' : '手動停車：留意畫面左下煞車預測，見 Brake now 就按 Space。';
      if (ride.coasting) return '收油慳電中。C 恢復已選目標速度；自動停站照常運作。';
      if (ride.target === 0 && ride.speed < 0.05) return '列車停喺站與站之間。按 ↑ 設定速度，繼續去下一站。';
      return '↑／↓ 調整目標，C 收油慳電。唔使踩盡，留意彎道同到站時間。';
    }

    function refresh(on) {
      online = on;
      write('save-status', storageOK ? '紀錄留喺呢部裝置' : '今次紀錄暫存；關閉頁面後可能清除');
      write('album-count', state.stamps.length + ' / ' + J.STAMPS.length);
      write('journey-best', state.best ? '個人最佳 ' + state.best + ' / 500 分' : '第一個夜更，由你開工。');
      write('journey-mode', state.active ? '五站夜更 / ON DUTY' : '自由駕駛 / FREE RIDE');
      write('journey-title', state.active ? '呢一更，仲有 ' + (J.LEGS - state.legs.length) + ' 程。' : '五個站，一個好夜更。');
      write('journey-description', state.active ? '每程：準時 40 · 平穩 30 · 慳電 30。第五程到站自動交更。' : '試吓準時、平穩又慳電噉揸一圈；或者慢慢睇九龍。');
      byId('journey-start').hidden = state.active;
      byId('journey-start').disabled = !online || ride.paused || ride.berth === null;
      byId('journey-start').title = ride.berth === null ? '返到月台先可以開始；你可以由任何站開工。' : '由目前車站開始五程挑戰';
      byId('journey-live').hidden = !state.active;
      write('journey-score', String(state.score));
      const key = state.startStation + ':' + state.legs.length;
      if (state.active && key !== stopKey) {
        stopKey = key; const stops = byId('journey-stops'); stops.textContent = '';
        for (let i = 0; i < J.LEGS; i++) {
          const index = (state.startStation + i + 1) % R.STATIONS.length;
          const node = element('li', i < state.legs.length ? 'done' : i === state.legs.length ? 'current' : '', R.STATIONS[index].chinese);
          if (i === state.legs.length) node.setAttribute('aria-current', 'step');
          stops.append(node);
        }
      }
      currentOpportunity = J.opportunity(state, ride, camera, shuttle.carsAt(ride.position, ride.time));
      byId('stamp-capture').hidden = !online || !currentOpportunity.ready;
      write('capture-title', currentOpportunity.title);
      write('next-instruction', instruction());
      byId('next-action').classList.toggle('attention', Boolean(ride.manual && R.brakeCue(ride) === 'Brake now' || ride.coasting && ride.speed < 0.05 && ride.berth === null));
      refreshCoach();
    }
    function action(name) {
      if (name !== 'capture') return false;
      const captured = J.capture(state, ride, camera, shuttle.carsAt(ride.position, ride.time));
      actions.notify(captured.message);
      if (captured.ok) { save(); refreshAlbum(); }
      refresh(online); return true;
    }
    return { refresh, advance, action, modalOpen, dismiss };
  }
  Nightline.experience = { bind };
})();

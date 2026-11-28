(function (root, factory) {
  const common = typeof module === 'object' && module.exports;
  const api = factory(common ? require('./bus-run') : root.Rift.busRun, common ? require('./place') : root.Rift.place);
  if (common) module.exports = api;
  else root.Rift.busUI = api;
})(globalThis, function (Bus, Place) {
  'use strict';

  function create(doc, element, getStorage) {
    const byId = id => doc.getElementById(id);
    const duty = byId('bus-duty'), action = byId('bus-action');
    const pins = byId('bus-pins'), best = {};
    let lastFinish = null;
    function readBest(id) {
      try {
        const saved = Number(getStorage().getItem('rift-relay.bus.' + id));
        if (Number.isFinite(saved) && saved > 0) best[id] = Math.min(best[id] ?? Infinity, saved);
      } catch { /* Records also work for the current session. */ }
    }
    for (const [id, rule] of Object.entries(Bus.DUTIES)) {
      const option = element('option', '', rule.label);
      option.value = id;
      duty.append(option);
      readBest(id);
    }
    const stationHouse = Place.LANDMARKS.find(place => place.id === 'rthk-tv-house');
    const roofLabel = element('span', 'bus-landmark', stationHouse.name);
    roofLabel.hidden = true;
    pins.append(roofLabel);
    const rows = Bus.stops.map((stop, i) => {
      const row = element('li'), copy = element('div'), index = element('b', '', i + 1);
      const status = element('em'), pin = element('span', 'bus-stop-pin', String(i + 1));
      pin.hidden = true;
      copy.append(element('strong', '', stop.name), element('small', '', stop.en));
      row.append(index, copy, status);
      byId('bus-stops').append(row);
      pins.append(pin);
      return {row, status, pin};
    });
    const vehicle = element('span', 'bus-vehicle-pin', '208');
    vehicle.hidden = true;
    pins.append(vehicle);
    function text(node, value) { if (node.textContent !== value) node.textContent = value; }
    function clock(seconds) { return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'); }
    function guidance(run, gap, predicted) {
      if (run.phase === 'ready') return ['準備開車 · Ready', '巴士會自動加速。指針入金色格時撳煞車。Tap Space to brake or release.'];
      if (run.phase === 'paused') return ['班次已暫停 · Paused', '撳繼續就會由原位開返。'];
      if (run.phase === 'late') return ['收車時間到 · Time up', '睇住泊位指針提早煞車，再開一班挑戰三站。'];
      if (run.phase === 'missed') return ['過咗站 · Missed stop', '撳重試返到站前，行車時間加 ' + Bus.RETRY_COST + ' 秒。'];
      if (run.phase === 'complete') return ['三站完成 · Complete', '用咗 ' + run.elapsed.toFixed(1) + ' 秒，' +
        run.served.filter(stop => Math.abs(stop.error) <= 2).length + ' 站泊喺站牌兩米內。'];
      if (run.braking && run.speed === 0) {
        if (run.dwell > 0 || Math.abs(gap) <= Bus.DUTIES[run.duty].tolerance) return ['上客中 · Boarding', '保持停車一秒，見到「上客完成」就可以鬆掣。'];
        const justServed = run.served.length && Math.abs(Bus.stops[run.served.length - 1].meters - run.meters) <= Bus.DUTIES[run.duty].tolerance + .01;
        return justServed ? ['上客完成 · Depart', '鬆掣開去下一站。'] : ['早咗停 · Pull forward', '鬆掣行近站牌，泊入金色停車區。'];
      }
      if (run.braking) return ['煞車中 · Braking', '巴士停定先會開門。'];
      if (predicted <= 2) return ['而家煞車 · Brake now', '撳一下 Space 或煞車掣，保持停定上客。'];
      return ['行車中 · Cruising', '指針顯示而家煞車會停喺邊。留意下一站距離。'];
    }
    function update(run, offline, overview, reduced) {
      const rule = Bus.DUTIES[run.duty], count = run.served.length, stop = Bus.stops[count];
      const done = run.phase === 'complete' || run.phase === 'late';
      const gap = stop ? stop.meters - run.meters : 0, predicted = gap - Bus.stoppingDistance(run.speed);
      if (run.phase === 'complete' && lastFinish !== run) {
        lastFinish = run;
        readBest(run.duty);
        if (!best[run.duty] || best[run.duty] > run.elapsed) {
          best[run.duty] = run.elapsed;
          try { getStorage().setItem('rift-relay.bus.' + run.duty, String(run.elapsed)); } catch { /* Session record retained. */ }
        }
      }
      if (duty.value !== run.duty) duty.value = run.duty;
      duty.disabled = offline || !(run.phase === 'ready' || done);
      text(byId('bus-goal'), (rule.limit ? rule.limit + ' 秒內' : '不限時，') + '喺三個站停定一秒上客。泊位容許前後 ' + rule.tolerance + ' 米。');
      text(byId('bus-next-label'), done ? '班次結果 / END OF DUTY' : '下一站 / NEXT STOP');
      text(byId('bus-destination'), stop && !done ? stop.name : run.phase === 'late' ? '時間到' : '全程完成');
      text(byId('bus-destination-en'), stop && !done ? stop.en : count + ' / ' + Bus.stops.length + ' stops served');
      text(byId('bus-clock-label'), rule.limit ? '剩餘時間' : '行車時間');
      text(byId('bus-time'), clock(rule.limit ? Math.max(0, Math.ceil(rule.limit-run.elapsed-1e-8)) : Math.floor(run.elapsed+1e-8)));
      text(byId('bus-speed'), String(Math.round(run.speed * 3.6)));
      text(byId('bus-range'), done ? count + ' / 3 站已上客' : (gap < 0 ? '過站牌 ' : '距站牌 ') + Math.abs(Math.round(gap)) + ' m');
      text(byId('bus-prediction'), done ? '行車時間 ' + run.elapsed.toFixed(1) + ' s' : '煞停距離 ' + Bus.stoppingDistance(run.speed).toFixed(1) + ' m');
      const gauge = byId('bus-gauge');
      gauge.style.setProperty('--zone', rule.tolerance / 40 * 100 + '%');
      gauge.style.setProperty('--predicted', Math.max(0, Math.min(100, 50 - predicted / 40 * 100)) + '%');
      const [title, help] = guidance(run, gap, predicted);
      text(byId('bus-guidance'), title);
      text(byId('bus-help'), help);
      const buttonText = {ready:'開車 Depart', paused:'繼續 Resume', missed:'重試 Retry +3s', complete:'再開班 New run', late:'再開班 New run'};
      text(action.querySelector('span'), buttonText[run.phase] || (run.braking ? '鬆掣 Release' : predicted <= 2 ? '煞車 Brake now' : '煞車 Brake'));
      action.disabled = offline;
      action.dataset.brake = String(run.phase === 'running' && !run.braking);
      byId('bus-reset').hidden = !['missed', 'paused'].includes(run.phase);
      byId('bus-reset').disabled = offline;
      text(byId('bus-best'), best[run.duty] ? '最快班次 · ' + best[run.duty].toFixed(1) + ' s' : '全程約 ' + Math.round(Bus.finishMeters) + ' 米');
      text(byId('bus-view'), overview || reduced ? '全線俯瞰 · 跟車 V' : '跟車視角 · 睇全線 V');
      byId('bus-view').disabled = offline || reduced;
      if (reduced) text(byId('bus-view'), '全線俯瞰');
      rows.forEach(({row, status, pin}, i) => {
        const served = run.served[i], state = served ? 'served' : count === i && !done ? 'next' : 'waiting';
        row.dataset.state = pin.dataset.state = state;
        row.setAttribute('aria-current', state === 'next' ? 'step' : 'false');
        text(status, served ? '已泊 · ' + Math.abs(served.error).toFixed(1) + ' m' : Math.round(Bus.stops[i].meters) + ' m');
      });
      return title;
    }
    function project(renderer, run, width, height) {
      function mark(node, x, y, z) {
        const [u, v] = renderer.project(x, y, z);
        node.hidden = u < .018 || u > .982 || v < .085 || v > .98;
        if (!node.hidden) node.style.transform = 'translate(' + (u*width).toFixed(1) + 'px,' + (v*height).toFixed(1) + 'px) translate(-50%,-100%)';
      }
      if (run.served.length >= 2 && !renderer.busOverview && !renderer.reduced) {
        mark(roofLabel, stationHouse.x, stationHouse.y, stationHouse.z);
      } else roofLabel.hidden = true;
      rows.forEach(({pin}, i) => mark(pin, Bus.stops[i].x, Place.GROUND_Y + .20, Bus.stops[i].z));
      const p = renderer.busPose || Bus.poseAt(run.meters);
      mark(vehicle, p.x, Place.GROUND_Y + .31, p.z);
    }
    return {update, project};
  }
  return {create};
});

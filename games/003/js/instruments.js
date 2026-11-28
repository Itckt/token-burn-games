(function (root, factory) {
  const common = typeof module === 'object' && module.exports;
  const load = name => common ? require('./' + name + '.js') : root.Rift[name];
  const api = factory(load('battle'), load('signal'), load('drills'), load('freight'), load('salvage'), load('transit'),
    common ? require('./bridge-relay') : root.Rift.bridgeRelay);
  if (common) module.exports = api;
  else root.Rift.instruments = api;
})(globalThis, function (B, Signal, Drills, Freight, Salvage, Transit, Bridge) {
  'use strict';

  const secondsLeft = seconds => Math.max(0, Math.ceil(seconds - 1e-8));
  function create(doc, setText) {
    const byId = id => doc.getElementById(id);
    const guardButtons = [byId('guard-a'), byId('guard-b')];
    const raceRows = ['你', 'Vanta'].map((label,team) => {
      const row=doc.createElement('div'), name=doc.createElement('b'), track=doc.createElement('span');
      const fill=doc.createElement('i'), value=doc.createElement('strong');
      row.dataset.team=String(team);
      name.textContent=label;
      track.append(fill);
      for (const gate of Bridge.gates.slice(0,-1)) {
        const tick=doc.createElement('em');
        tick.style.left=100*gate.meters/Bridge.finishMeters+'%';
        track.append(tick);
      }
      row.append(name,track,value);
      byId('bridge-distances').append(row);
      return {fill,value};
    });
    const gateRows = Bridge.gates.map(gate => {
      const row=doc.createElement('li'), lane=doc.createElement('b'), name=doc.createElement('strong'), split=doc.createElement('small');
      row.title=gate.landmark.en;
      lane.textContent=B.laneName(gate.lane);
      name.textContent=gate.landmark.name;
      row.append(lane,name,split);
      byId('bridge-gates').append(row);
      return {row,split};
    });
    function updateRace(race) {
      raceRows.forEach(({fill,value},team) => {
        setText(value,race.meters[team].toFixed(1)+' m');
        fill.style.transform='scaleX('+race.meters[team]/Bridge.finishMeters+')';
      });
      gateRows.forEach(({row,split},i) => {
        const next=race.score[0]===i, at=race.splits[0][i], rival=race.splits[1][i];
        row.dataset.state=next?'next':at===undefined?'waiting':'passed';
        row.setAttribute('aria-current',next?'step':'false');
        setText(split,at===undefined ? Math.round(Bridge.gates[i].meters)+' m' : '✓ '+at.toFixed(1)+' s');
        row.title=Bridge.gates[i].landmark.en+' · '+Math.round(Bridge.gates[i].meters)+' m'+
          (rival===undefined?'':' · Vanta '+rival.toFixed(1)+' s');
      });
    }
    const transferButtons = [byId('transfer-a'), byId('transfer-b')];
    const laneReadouts = ['a', 'b'].map(suffix => ({
      row:byId('lane-readout-' + suffix), count:byId('lane-count-' + suffix),
      health:byId('lane-health-' + suffix), threat:byId('lane-threat-' + suffix)
    }));
    const tracks = B.LANES.map((_, lane) => {
      const row = doc.createElement('div'), name = doc.createElement('strong'), rail = doc.createElement('span');
      const pin = doc.createElement('i'), state = doc.createElement('small');
      name.textContent = 'Lane ' + B.laneName(lane);
      rail.className = 'freight-meter';
      rail.setAttribute('role', 'meter');
      rail.setAttribute('aria-label', name.textContent + ' cart position');
      rail.setAttribute('aria-valuemin', '-100');
      rail.setAttribute('aria-valuemax', '100');
      rail.append(pin);
      row.append(name, rail, state);
      byId('freight-strip').append(row);
      return {row, rail, pin, state};
    });
    function updateFreight(s) {
      s.objective.carts.forEach((cart, lane) => {
        const {row, rail, pin, state} = tracks[lane];
        const position = Math.round(100 * cart.x / Freight.DOCK), status = Freight.status(cart, s.age);
        const location = position === 0 ? 'At center' : Math.abs(position) + '% toward ' + (position > 0 ? 'Vanta' : 'your dock');
        setText(state, status);
        row.dataset.push = String(Math.sign(cart.escorts[0] - cart.escorts[1]));
        pin.style.left = (50 + position / 2) + '%';
        rail.setAttribute('aria-valuenow', String(position));
        rail.setAttribute('aria-valuetext', location + ' · ' + status);
        rail.title = location;
      });
    }
    function updateSignal(s) {
      const cache = s.cache;
      let status;
      if (cache.phase === 'incoming') status = 'Arrives in ' + secondsLeft(cache.opensAt - s.age) + 's';
      else if (cache.phase === 'done') status = 'Deliveries complete';
      else if (cache.phase === 'claimed') status = cache.holder === 0 ? 'Secured by you' : 'Secured by Vanta';
      else {
        const hold = cache.contested ? 'Contested' : cache.holder === 0 ? 'Your link' : cache.holder === 1 ? 'Vanta linking' : 'Hold center';
        const closing = Math.min(cache.opensAt + Signal.WINDOW, s.duration);
        status = hold + ' · ' + secondsLeft(closing - s.age) + 's left';
      }
      setText(byId('signal-status'), status);
      setText(byId('signal-lane'), 'Lane ' + B.laneName(cache.lane));
      byId('signal-lane').hidden = cache.phase === 'done';
      byId('signal-strip').dataset.side = String(cache.holder);
      const meter = byId('signal-meter');
      meter.hidden = cache.phase !== 'open';
      meter.setAttribute('aria-valuenow', String(Math.round(100 * cache.held / Signal.HOLD)));
      byId('signal-fill').style.transform = 'scaleX(' + cache.held / Signal.HOLD + ')';
    }
    function updateGuard(s, blocked) {
      const guard = s.guards[0], active = B.isGuarded(s, 0, guard.lane);
      const cooldown = secondsLeft(guard.readyAt - s.age);
      let status = 'Ready';
      if (active) status = 'Guarding ' + B.laneName(guard.lane) + ' · ' + secondsLeft(guard.until - s.age) + 's';
      else if (cooldown) status = 'Ready in ' + cooldown + 's';
      else if (s.phase === 'ready') status = 'Deploy first';
      setText(byId('guard-status'), status);
      guardButtons.forEach((button, lane) => {
        button.disabled = Boolean(blocked || B.canGuard(s, 0, lane));
        button.dataset.active = String(active && guard.lane === lane);
      });
    }
    function updateTransfer(s, blocked) {
      const cooldown = secondsLeft(s.transit.readyAt[0] - s.age);
      let status = '可轉線';
      if (s.phase === 'ready') status = '出兵後開放';
      else if (s.phase === 'paused') status = '已暫停';
      else if (s.phase === 'ended') status = '今場完成';
      else if (cooldown) status = '冷卻 ' + cooldown + 's';
      else if (s.energy[0] + 1e-8 < Transit.COST) status = '需要 1 能量';
      else if (!Transit.candidate(s, 0, 0) && !Transit.candidate(s, 0, 1)) status = '等機械到橋心';
      setText(byId('transfer-status'), status);
      byId('transfer-panel').hidden = Boolean(blocked);
      transferButtons.forEach((button, lane) => {
        const candidate = Transit.candidate(s, 0, lane), error = Transit.canTransfer(s, 0, lane);
        button.disabled = Boolean(blocked || error);
        button.title = error || '將 ' + (B.CARD[candidate.cardId].localName || B.CARD[candidate.cardId].name) + ' 轉去 ' + B.laneName(1 - lane) + ' 線';
      });
    }
    function updateLanes(s, blocked) {
      const green = Transit.activeLane(s);
      laneReadouts.forEach((display, lane) => {
        const units = s.units.filter(unit => unit.lane === lane && unit.hp > 0);
        const counts = [0, 0];
        units.forEach(unit => counts[unit.team]++);
        const towers = [0, 1].map(team => s.towers.find(tower => tower.team === team && tower.lane === lane));
        const threat = towers[0].hp > 0 && units.some(unit => unit.team === 1 && unit.x < -3);
        setText(display.count, '我 ' + counts[0] + ' · 敵 ' + counts[1]);
        setText(display.health, '塔 ' + towers[0].hp + ' / ' + towers[1].hp + '（我／敵）');
        display.row.style.setProperty('--ally-hp', 100 * towers[0].hp / towers[0].maxHp + '%');
        display.row.style.setProperty('--enemy-hp', 100 * towers[1].hp / towers[1].maxHp + '%');
        const guarded = B.isGuarded(s, 0, lane);
        const guardCue = !blocked && threat && !B.canGuard(s, 0, lane);
        const state = towers[0].hp === 0 ? '己塔已毀' : guarded ? '護盾 ' + secondsLeft(s.guards[0].until-s.age) + 's' :
          guardCue ? '開盾 ' + (lane === 0 ? 'Z' : 'X') : threat ? '敵人壓境' : green === lane ? '綠燈快線' :
          s.phase === 'ready' ? '準備出發' : !counts[0] ? '待增援' : counts[1] ? '兩軍交鋒' : '向前推進';
        setText(display.threat, state);
        display.row.dataset.threat = String(threat);
        display.row.dataset.green = String(green === lane);
      });
    }
    function rushText(s) {
      const route = s.objective, lane = B.laneName(route.lane);
      if (s.phase === 'ended') return '連線完成 · 你 ' + route.score[0] + ' : ' + route.score[1] + ' Vanta';
      if (route.phase === 'incoming') return lane + ' 線 ' + secondsLeft(route.opensAt - s.age) + ' 秒後轉綠燈 · 先 3 分勝';
      const state = route.phase === 'claimed' ? (route.claimedBy === 0 ? '今輪你已連線' : '今輪敵方已連線') :
        route.contested ? '中心爭奪中' : route.holder === null ? '獨佔中心 2 秒得分' :
          (route.holder === 0 ? '我方' : '敵方') + '連線 ' + Math.round(route.held / Transit.HOLD * 100) + '%';
      return lane + ' 線綠燈 · ' + state + ' · 餘 ' + secondsLeft(route.closesAt - s.age) + 's · 移速 +30%';
    }
    return function update(s, blocked) {
      const freight = s.mode === 'freight', salvage = s.mode === 'salvage', format = Drills.FORMATS[s.mode];
      byId('bridge-race').hidden = s.mode !== 'bridge';
      if (s.mode === 'bridge') updateRace(s.objective);
      const score = format.scoreTitles ? s.objective.score : s.destroyed;
      setText(byId('score-player'), score[0]);
      setText(byId('score-rival'), score[1]);
      byId('score-player').title = format.scoreTitles?.[0] ?? 'Enemy relays destroyed';
      byId('score-rival').title = format.scoreTitles?.[1] ?? 'Your relays destroyed';
      const verdict = byId('time-verdict');
      verdict.hidden = s.mode !== 'standard' || s.time > 30 || s.phase === 'ended';
      if (!verdict.hidden) {
        const {towerLead, hpLead, lead} = B.relayTotals(s);
        const margin = towerLead ? Math.abs(towerLead) + ' 座塔' : Math.abs(hpLead) + ' HP';
        setText(byId('verdict-lead'), lead ? (lead > 0 ? '你領先 ' : 'Vanta 領先 ') + margin : '平手 · Draw');
        verdict.dataset.side = lead > 0 ? 'ally' : lead < 0 ? 'rival' : 'even';
      }
      const objective = Drills.readout(s);
      byId('objective-strip').hidden = !objective;
      if (objective) {
        setText(byId('objective-name'), format.name);
        setText(byId('objective-detail'), s.mode === 'rush' ? rushText(s) : objective.text);
        byId('objective-meter').hidden = objective.progress === undefined;
        if (objective.progress !== undefined) byId('objective-fill').style.transform = 'scaleX(' + objective.progress + ')';
      }
      byId('salvage-cargo').hidden = !salvage;
      byId('freight-strip').hidden = !freight;
      byId('signal-strip').hidden = Boolean(format.scoreTitles);
      if (freight) updateFreight(s);
      else if (salvage) {
        const [you, rival] = Salvage.carried(s);
        setText(byId('cargo-player'), you);
        setText(byId('cargo-rival'), rival);
      }
      else updateSignal(s);
      updateGuard(s, blocked);
      updateTransfer(s, blocked);
      updateLanes(s, blocked);
    };
  }
  return {create};
});

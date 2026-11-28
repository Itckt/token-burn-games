(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(
    require('./math.js'), require('./flight.js'), require('./lookouts.js'), require('./quay.js'),
    require('./lanterns.js'), require('./cargo.js'), require('./timehouse.js'), require('./weather.js'));
  else root.HarbourJourney = factory(root.HarbourMath, root.HarbourFlight, root.HarbourLookouts, root.HarbourQuay,
    root.HarbourLanterns, root.HarbourCargo, root.HarbourTimehouse, root.HarbourWeather);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (M, Flight, Lookouts, Quay, Lanterns, Cargo, Timehouse, Weather) {
  'use strict';

  const storageKey = 'nightferry.journey.v1';
  const challengeSeconds = 90;
  const subjects = Object.freeze({
    junk: {name: '紅帆帆船', route: 0},
    wheel: {name: '碼頭摩天輪', route: 0},
    tram: {name: '海旁電車', route: 1},
    lanterns: {name: '海上燈陣', route: 2},
    beacon: {name: '海港燈塔', route: 1},
    cargo: {name: '貨運吊機', route: 0},
    cableway: {name: '山腰纜車', route: 1},
    timehouse: {name: '報時鐘樓', route: 0}
  });
  const missions = Object.freeze([
    {id: 'red-sail', title: '一帆夜色', subject: 'junk', route: 0,
      tip: '望向紅帆帆船，等鏡頭企定，將船放喺取景框中間，再按 C 影相。',
      about: '紅帆、渡輪同霓虹倒影，組成呢個原創香港海港夜景。帆船同航線都係遊戲創作。'},
    {id: 'tram-stop', title: '叮叮到站', subject: 'tram', route: 1,
      tip: '跟住海旁電車，等佢停站先影。自由集印時可按 N 跳到下一站。',
      about: '呢條虛構海旁電車線會停五秒，再沿碼頭行。留意到站時嘅車頭燈同車尾燈。'},
    {id: 'night-bloom', title: '夜空開花', subject: 'lanterns', route: 2,
      tip: '望向海上燈陣，等「Night Bloom」成形先影；未成形唔計。N 可切換下一個圖案。',
      about: '七十二點燈光喺空中砌出三個原創圖案；「夜空開花」要影低完整花形。'},
    {id: 'mist-beacon', title: '霧裏引航', subject: 'beacon', route: 1,
      tip: '天氣揀「海霧 / Sea mist」，望向海港燈塔，等霧色轉換完成，再影低燈塔。',
      about: '呢座原創燈塔每三十二個海港秒轉一圈。海霧令光束更易睇到，燈光亦會掃過水面。'},
    {id: 'cargo-landing', title: '穩穩落貨', subject: 'cargo', route: 0,
      tip: '望向貨運吊機，等貨櫃落到躉船或岸邊先影。N 可跳到下一次落貨。',
      about: '躉船會隨遊戲潮汐升降；吊機要跟住水位，將貨櫃放穩先鬆開。'},
    {id: 'time-signal', title: '準點一瞬', subject: 'timehouse', route: 0,
      tip: '望向報時鐘樓，影低紅色報時球落緊嗰一刻。N 跳到落球開始；暫停都可以集印。',
      about: '遊戲鐘樓嘅紅球會定時升起再落下。呢座鐘樓係原創設計，唔係真實地標嘅精確重建。'}
  ].map(Object.freeze));
  const byId = new Map(missions.map(mission => [mission.id, mission]));

  function recordIsValid(record) {
    return record && Number.isInteger(record.points) && record.points >= 1 && record.points <= 100 &&
      Number.isInteger(record.stars) && record.stars >= 1 && record.stars <= 3 &&
      Number.isInteger(record.seed) && record.seed >= 0 && record.seed <= 0xffffffff;
  }
  function create(storage = null) {
    const game = {stamps: {}, activeId: missions[0].id, bestScore: 0, challenge: null, storageOK: false, storage};
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') return game;
    try {
      const text = storage.getItem(storageKey);
      game.storageOK = true;
      if (!text) return game;
      const saved = JSON.parse(text);
      if (!saved || saved.version !== 1 || !saved.stamps || typeof saved.stamps !== 'object') return game;
      for (const mission of missions) {
        const record = saved.stamps[mission.id];
        if (recordIsValid(record)) game.stamps[mission.id] = {points: record.points, stars: record.stars, seed: record.seed};
      }
      if (Number.isInteger(saved.bestScore) && saved.bestScore >= 0 && saved.bestScore <= 480) game.bestScore = saved.bestScore;
      game.activeId = byId.has(saved.activeId) ? saved.activeId : (missions.find(m => !game.stamps[m.id]) || missions[0]).id;
    } catch (_) {
      // A denied file:// storage area or a damaged save must never stop the harbour.
      game.storageOK = false;
    }
    return game;
  }
  function save(game) {
    if (!game.storage || typeof game.storage.setItem !== 'function') { game.storageOK = false; return false; }
    try {
      game.storage.setItem(storageKey, JSON.stringify({version: 1, activeId: game.activeId,
        stamps: game.stamps, bestScore: game.bestScore}));
      game.storageOK = true;
      return true;
    } catch (_) { game.storageOK = false; return false; }
  }
  function select(game, id) {
    if (!byId.has(id) || game.challenge) return false;
    game.activeId = id;
    save(game);
    return true;
  }
  function current(game) {
    if (!game.challenge) return byId.get(game.activeId) || missions[0];
    const challenge = game.challenge;
    const subject = challenge.order[Math.min(challenge.step, challenge.order.length - 1)];
    const detail = subjects[subject];
    return {id: 'challenge-' + subject, title: detail.name, subject, route: detail.route,
      tip: '喺望向選單或海圖搵到' + detail.name + '，對準、企定，再按 C。挑戰期間要保持播放。',
      about: '九十秒內交齊三張不同主題嘅相；構圖同剩餘時間會影響分數。'};
  }
  function finitePoint(point) { return Array.isArray(point) && point.length === 3 && point.every(Number.isFinite); }

  // Major city blocks can hide a target. Test the segment, not an infinite ray,
  // so a building behind the photographed subject never rejects a clear shot.
  function crossesBox(eye, point, low, high) {
    let entry = 0, exit = 1;
    for (let axis = 0; axis < 3; axis++) {
      const direction = point[axis] - eye[axis];
      if (Math.abs(direction) < 1e-9) {
        if (eye[axis] < low[axis] || eye[axis] > high[axis]) return false;
      } else {
        let near = (low[axis] - eye[axis]) / direction, far = (high[axis] - eye[axis]) / direction;
        if (near > far) [near, far] = [far, near];
        entry = Math.max(entry, near); exit = Math.min(exit, far);
        if (entry > exit) return false;
      }
    }
    return exit > 0.001 && entry < 0.995;
  }
  function blockedByCity(eye, point, city) {
    if (!city) return false;
    for (const block of [...(city.buildings || []), ...(city.landmarks || [])]) {
      const {x, z, width, depth, height} = block;
      if (![x, z, width, depth, height].every(Number.isFinite)) continue;
      if (crossesBox(eye, point, [x - width / 2, 1.28, z - depth / 2],
        [x + width / 2, height, z + depth / 2])) return true;
      if (block.setback && crossesBox(eye, point,
        [x - width * 0.435, height, z - depth * 0.415],
        [x + width * 0.315, height * 1.16, z + depth * 0.415])) return true;
    }
    return false;
  }
  function condition(mission, flight) {
    const time = flight.worldTime;
    if (mission.id === 'tram-stop' && !Quay.tramPose(time).at) return '電車仲行緊；等停站，或者按 N 跳到下一站。';
    if (mission.id === 'night-bloom') {
      const cue = Lanterns.cue(time);
      if (cue.weights[2] !== 1) return '等燈陣砌好 Night Bloom 花形先影；可按 N 睇下一個圖案。';
    }
    if (mission.id === 'mist-beacon') {
      if (flight.weather?.id !== 'mist') return '先將天氣轉做海霧 / Sea mist，令燈塔光束更清楚。';
      if (!Array.isArray(flight.weather.values) || flight.weather.values.length !== 3 || flight.weather.values.some((v, i) =>
        !Number.isFinite(v) || Math.abs(v - Weather.profiles.mist[i]) > 0.006)) return flight.playing ?
        '海霧仲轉緊，等霧色穩定再影。' : '海霧轉換停咗；按 Space 繼續播放，等霧色穩定再影。';
    }
    if (mission.id === 'cargo-landing' && !Cargo.transfer(time).label.startsWith('Landed on ')) return '貨櫃未放穩；等落到躉船或岸邊，或者按 N 跳到落貨。';
    if (mission.id === 'time-signal' && Timehouse.reading(time).signal !== 'Dropping') return '等紅色報時球落緊先影；按 N 可以跳到落球開始。';
    return '';
  }
  function inspect(game, snapshot) {
    const mission = current(game);
    const frame = {x: 0, y: 0, coverage: 0, visible: false};
    const result = {mission, ready: false, reason: '', frame, points: 0, stars: 0};
    const reject = reason => { result.reason = reason; return result; };
    if (game.challenge && game.challenge.status !== 'running') return reject('呢轉挑戰已經完咗；睇完成績可以再玩，或者返去集印。');
    const {flight, shot, aspect, city} = snapshot || {};
    if (!flight || !shot || !finitePoint(shot.eye) || !finitePoint(shot.aim) ||
      !Number.isFinite(flight.worldTime) || !Number.isFinite(aspect) || aspect <= 0 ||
      !Number.isFinite(shot.fov) || shot.fov <= 0 || shot.fov >= 145) return reject('鏡頭仲未準備好，等畫面出現再試。');
    if (game.challenge && !flight.playing) return reject('挑戰暫停中；按繼續播放，先可以交相。');
    if (flight.lookout !== mission.subject) return reject('喺望向選單或海圖揀「' + subjects[mission.subject].name + '」。');
    if (flight.transition) return reject('鏡頭轉緊位，等佢停定先影。');
    const instability = Math.abs((flight.targetYaw || 0) - (flight.yaw || 0)) +
      Math.abs((flight.targetPitch || 0) - (flight.pitch || 0));
    if (instability > 0.025 || Math.abs((flight.magnification || 1) - (flight.glass || 1)) > 0.025)
      return reject('手勢放鬆少少，等取景穩定再影。');
    const point = Lookouts.point(mission.subject, flight.worldTime), vector = M.subtract(point, shot.eye);
    const basis = M.cameraBasis(shot.eye, shot.aim, shot.up), forward = M.dot(vector, basis.forward);
    if (!(forward > 0.5)) return reject('目標喺鏡頭後面；按 R 回中，或者換一條觀景路線。');
    const lens = Flight.lensFor(shot.fov, aspect, flight.magnification || 1);
    frame.x = M.dot(vector, basis.right) / (forward * lens[0]);
    frame.y = M.dot(vector, basis.up) / (forward * lens[1]);
    // A subject's existing framing size is its intentional photo envelope.
    // Centre bounds remain the same in portrait; do not require a landscape
    // object to fit a fictitious circular bounding sphere on a narrow screen.
    frame.coverage = Lookouts.subject(mission.subject).framing * 0.42 / (forward * lens[1]);
    frame.visible = Math.abs(frame.x) <= 1 && Math.abs(frame.y) <= 1;
    if (Math.abs(frame.x) > 0.64 || Math.abs(frame.y) > 0.64) return reject('目標偏咗；拖動畫面對返中間，或者按 R 回中。');
    if (frame.coverage < 0.06) return reject('目標太細；按 B 放大少少，或者換近啲嘅路線。');
    if (frame.coverage > 1.45) return reject('鏡頭太貼；按 B 換細一級放大倍率，留返啲環境。');
    if (blockedByCity(shot.eye, point, city)) { frame.visible = false; return reject('目標俾樓宇遮住咗；換條路線或者等鏡頭行前少少。'); }
    const missing = condition(mission, flight);
    if (missing) return reject(missing);
    const centre = M.clamp(1 - Math.hypot(frame.x, frame.y) / 0.9, 0, 1);
    const size = M.clamp(1 - Math.abs(Math.log(frame.coverage / 0.48)) / 2.4, 0, 1);
    const steadiness = M.clamp(1 - instability / 0.025, 0, 1);
    result.points = Math.round(50 + centre * 30 + size * 15 + steadiness * 5);
    result.stars = result.points >= 90 ? 3 : result.points >= 75 ? 2 : 1;
    result.ready = true;
    result.reason = '構圖就緒 · 按 C 影相';
    return result;
  }
  function finishChallenge(game, status) {
    const challenge = game.challenge;
    if (!challenge || challenge.status !== 'running') return false;
    challenge.status = status;
    challenge.bonus = status === 'complete' ? Math.floor(challenge.remaining * 2) : 0;
    challenge.score += challenge.bonus;
    challenge.newBest = challenge.score > game.bestScore;
    if (challenge.newBest) game.bestScore = challenge.score;
    save(game);
    return true;
  }
  function capture(game, snapshot) {
    const check = inspect(game, snapshot);
    const result = {ok: check.ready, newStamp: false, duplicate: false, improved: false,
      points: check.points, stars: check.stars, message: check.reason,
      challengeFinished: false, complete: missions.every(mission => !!game.stamps[mission.id])};
    if (!check.ready) return result;
    if (game.challenge) {
      const challenge = game.challenge;
      // Each successful shutter advances once. A repeated shutter keeps the
      // old lookout, so inspect rejects it against the next distinct subject.
      challenge.photos.push({subject: check.mission.subject, points: check.points, stars: check.stars});
      challenge.score += check.points;
      challenge.step++;
      result.message = '交相成功 · ' + check.points + ' 分 · ' + challenge.step + '/3';
      if (challenge.step === challenge.order.length) {
        finishChallenge(game, 'complete');
        result.challengeFinished = true;
        result.message = '三張交齊！' + challenge.score + ' 分，時間獎勵 +' + challenge.bonus + '。';
      }
      return result;
    }
    const previous = game.stamps[check.mission.id];
    result.newStamp = !previous;
    result.duplicate = !!previous;
    result.improved = !!previous && previous.points < check.points;
    if (!previous || result.improved) {
      game.stamps[check.mission.id] = {points: check.points, stars: check.stars, seed: (snapshot.city?.seed || 0) >>> 0};
      save(game);
    }
    result.complete = missions.every(mission => !!game.stamps[mission.id]);
    result.message = result.newStamp ? '蓋印成功 · ' + check.mission.title + ' · ' + check.stars + ' 星' :
      result.improved ? '構圖進步咗！呢枚印更新為 ' + check.stars + ' 星。' : '呢枚印已經儲到；可以揀下一個主題繼續。';
    if (result.newStamp && result.complete) result.message = '六枚集齊！你完成咗夜渡集印之旅。';
    return result;
  }
  function startChallenge(game, seed = 852) {
    const order = Object.keys(subjects), random = M.random(Number.isFinite(seed) ? seed >>> 0 : 852);
    for (let i = order.length - 1; i > 0; i--) {
      const pick = Math.floor(random() * (i + 1));
      [order[i], order[pick]] = [order[pick], order[i]];
    }
    game.challenge = {status: 'running', order: order.slice(0, 3), step: 0,
      remaining: challengeSeconds, score: 0, bonus: 0, photos: [], newBest: false};
    return game.challenge;
  }
  function advanceChallenge(game, seconds, playing = true) {
    const challenge = game.challenge;
    if (!challenge || challenge.status !== 'running' || !playing || !Number.isFinite(seconds) || seconds <= 0) return false;
    challenge.remaining = Math.max(0, challenge.remaining - seconds);
    return challenge.remaining === 0 ? finishChallenge(game, 'timeout') : false;
  }
  function abandonChallenge(game) {
    const previous = game.challenge;
    if (previous?.status === 'running') previous.status = 'abandoned';
    game.challenge = null;
    return previous;
  }
  return {missions, subjects, storageKey, challengeSeconds, create, save, select, current, inspect,
    capture, startChallenge, advanceChallenge, abandonChallenge};
});

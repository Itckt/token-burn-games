(function (root) {
  'use strict';
  const J = root.HarbourJourney;
  const tutorialKey = 'nightferry.tutorial.v1';
  const byId = id => document.getElementById(id);
  const write = (id, text) => { const el = byId(id); if (el.textContent !== text) el.textContent = text; };

  function create(actions) {
    let storage = null;
    try { storage = root.localStorage || null; } catch (_) { /* file origins can deny storage */ }
    const game = J.create(storage);
    let tutorialStep = 0, toastTimer = null, flashTimer = null, snapshot = null, enabled = false;
    let tutorialSeen = false;
    try { tutorialSeen = storage?.getItem(tutorialKey) === 'done'; } catch (_) { /* use the welcome card */ }
    const tutorial = byId('tutorial');
    const running = () => game.challenge?.status === 'running';
    const on = (id, fn) => byId(id).addEventListener('click', fn);

    function toast(message, success = false) {
      const el = byId('toast');
      if (toastTimer !== null) clearTimeout(toastTimer);
      el.textContent = message;
      el.hidden = false;
      el.classList.toggle('success', success);
      toastTimer = setTimeout(() => { el.hidden = true; toastTimer = null; }, 4600);
    }
    function rememberTutorial() {
      tutorialSeen = true;
      try { storage?.setItem(tutorialKey, 'done'); } catch (_) { /* still dismiss for this visit */ }
    }
    function closeTutorial() {
      const wasOpen = !tutorial.hidden;
      tutorial.hidden = true;
      document.body.classList.remove('learning');
      rememberTutorial();
      if (wasOpen) {
        actions.onTutorialClose?.();
        byId('harbour').focus({preventScroll:true});
      }
    }
    function paintTutorial() {
      const steps = [
        ['初次夜遊', '今晚，影低你嘅香港。', '三個小步驟，學識轉鏡、追蹤景物同拍照集印。冇限時，慢慢嚟。', '開始教學'],
        ['01 / 03 · 望一望', '按住畫面，輕輕拖。', '試吓左右拖動畫面。鍵盤方向鍵都得；按 R 會回中。試完就進入下一步。', '我用按鈕操作 →'],
        ['02 / 03 · 搵主角', '跟住紅帆，去遊海。', '撳下面「帶我追蹤紅帆」。平時亦可喺海圖點紅帆船，或者用 Look at 選單追蹤。', '帶我追蹤紅帆 →'],
        ['03 / 03 · 留一刻', '綠框就緒，按下快門。', '等鏡頭企定，按 C 或「快門」儲第一枚印。自由集印可以暫停。P 另外匯出明信片。', '試影一張 →']
      ];
      const row = steps[tutorialStep];
      write('tutorial-step', row[0]); write('tutorial-title', row[1]);
      write('tutorial-copy', row[2]); write('tutorial-next', row[3]);
      write('tutorial-skip', tutorialStep ? '我識啦，收起' : '直接探索');
    }
    function openTutorial() {
      if (!enabled) return;
      tutorialStep = 0; tutorial.hidden = false;
      document.body.classList.add('learning');
      actions.onTutorialOpen?.();
      paintTutorial();
      byId('tutorial-next').focus({preventScroll:true});
    }
    function signal(action) {
      if (tutorial.hidden || running()) return;
      if (tutorialStep === 1 && action === 'look') tutorialStep = 2;
      else if (tutorialStep === 2 && action === 'junk') tutorialStep = 3;
      else return;
      paintTutorial();
    }
    on('tutorial-next', () => {
      if (running()) { closeTutorial(); return; }
      if (tutorialStep === 0) {
        J.select(game, J.missions[0].id); tutorialStep = 1; actions.onTutorialStart?.();
      } else if (tutorialStep === 1) tutorialStep = 2;
      else if (tutorialStep === 2) {
        J.select(game, J.missions[0].id); actions.onGuide(J.missions[0]); tutorialStep = 3;
      } else actions.onShutter();
      paintTutorial();
      if (snapshot) update(snapshot);
    });
    on('tutorial-skip', closeTutorial); on('tutorial-close', closeTutorial);
    on('help-button', openTutorial);
    byId('mission-select').addEventListener('change', () => {
      if (J.select(game, byId('mission-select').value) && snapshot) update(snapshot);
      actions.invalidate();
    });
    on('guide-target', () => {
      if (!enabled) return;
      if (running()) {
        toast('今次要自己搵景：喺 Look at 揀「' + J.subjects[J.current(game).subject].name + '」，再用 R 回中。');
        return;
      }
      if (game.challenge) return;
      actions.onGuide(J.current(game));
      if (snapshot) update(snapshot);
    });
    on('shutter', () => actions.onShutter());
    function endChallenge(message) {
      if (!game.challenge) return;
      J.abandonChallenge(game);
      actions.onChallengeEnd();
      if (snapshot) update(snapshot);
      if (message) toast(message);
    }
    on('start-challenge', () => {
      if (!enabled || running()) return;
      closeTutorial();
      if (game.challenge) J.abandonChallenge(game);
      J.startChallenge(game, actions.getSeed());
      actions.onChallengeStart();
      toast('夜更開工！自己揀目標、對準再影。暫停時唔可以調鏡或交相。');
      if (snapshot) update(snapshot);
    });
    on('end-challenge', () => endChallenge('已結束挑戰；你嘅集印同最高紀錄仲喺度。'));
    on('back-passport', () => endChallenge());
    on('journey-expand', () => {
      const el = byId('journey-panel');
      const expand = !el.classList.contains('expanded');
      el.classList.toggle('expanded', expand);
      byId('journey-expand').setAttribute('aria-expanded', String(expand));
      write('journey-expand', expand ? '收起詳情 −' : '任務詳情 ＋');
    });

    function update(nextSnapshot) {
      snapshot = nextSnapshot;
      const mission = J.current(game), check = J.inspect(game, snapshot);
      const challenge = game.challenge, active = running(), complete = !!challenge && !active;
      const count = J.missions.filter(m => game.stamps[m.id]).length;
      write('passport-count', count + ' / ' + J.missions.length);
      byId('passport-count').setAttribute('aria-label', '已收集 ' + count + ' / ' + J.missions.length + ' 枚印章');
      write('journey-title', challenge ? '夜更攝影挑戰' : count === J.missions.length ? '夜渡集印 · 完成' : '夜渡集印');
      write('mission-title', mission.title); write('mission-tip', mission.tip); write('mission-about', mission.about);
      write('mission-number', challenge ? 'NIGHT SHIFT / ' + Math.min(challenge.step + 1, 3) + ' OF 3' :
        'PHOTO COMMISSION / ' + String(J.missions.indexOf(mission) + 1).padStart(2, '0'));
      const stamp = game.stamps[mission.id];
      write('mission-stars', stamp ? '★'.repeat(stamp.stars) + ' · ' + stamp.points : '');
      byId('mission-select').value = game.activeId;
      for (const m of J.missions) {
        const el = byId('stamp-' + m.subject), record = game.stamps[m.id];
        el.classList.toggle('collected', !!record);
        el.classList.toggle('selected', !challenge && mission.id === m.id);
        el.setAttribute('aria-label', m.title + (record ? '，已收集，' + record.stars + ' 星' : '，未收集'));
        el.title = m.title + (record ? ' · ' + record.stars + ' 星' : ' · 未收集');
      }
      byId('passport-view').hidden = !!challenge;
      byId('challenge-view').hidden = !challenge;
      byId('end-challenge').hidden = !active;
      byId('start-challenge').disabled = !enabled || active;
      byId('guide-target').disabled = !enabled || complete || (active && !snapshot.flight.playing);
      write('guide-target', active ? '睇搵景提示 ↗' : '帶我搵景 ↗');
      byId('challenge-result').hidden = !complete;
      write('shot-status', check.reason);
      byId('shot-status').classList.toggle('ready', check.ready);
      byId('shutter').classList.toggle('ready', check.ready);
      byId('shutter').disabled = !enabled || complete || (active && !snapshot.flight.playing);
      byId('viewfinder').classList.toggle('ready', check.ready);
      byId('viewfinder').hidden = snapshot.flight.lookout !== mission.subject || complete;
      write('focus-tag', check.ready ? '構圖就緒 · C 快門' : '對準 · 企定 · 留一刻');
      write('record-label', '最高紀錄 ' + game.bestScore + ' 分');
      write('save-state', game.storageOK ? '進度只存喺呢個瀏覽器' : '儲存未可用 · 今次仍可照玩');
      document.body.classList.toggle('challenge-running', active);
      if (challenge) {
        const seconds = Math.ceil(challenge.remaining);
        write('challenge-clock', String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0'));
        write('challenge-count', (active && !snapshot.flight.playing ? '已暫停 · ' : '') + '已交 ' + challenge.step + ' / 3 張');
        write('challenge-score', challenge.score + ' 分');
        byId('challenge-progress').value = challenge.remaining;
        if (complete) {
          write('result-title', challenge.status === 'complete' ? '收工！三張相交齊。' : '夠鐘，辛苦晒。');
          write('result-copy', challenge.score + ' 分 · 交咗 ' + challenge.step + ' 張' +
            (challenge.bonus ? ' · 時間獎勵 +' + challenge.bonus : '') + (challenge.newBest ? ' · 新紀錄！' : ''));
        }
      }
      return check;
    }
    function capture(nextSnapshot) {
      if (!enabled) return null;
      const result = J.capture(game, nextSnapshot);
      toast(result.message, result.ok);
      if (result.ok) {
        const flash = byId('photo-flash');
        if (flashTimer !== null) clearTimeout(flashTimer);
        flash.classList.add('fired');
        flashTimer = setTimeout(() => { flash.classList.remove('fired'); flashTimer = null; }, 160);
        if (!tutorial.hidden && tutorialStep === 3 && !game.challenge) closeTutorial();
      }
      if (result.challengeFinished) actions.onChallengeEnd();
      update(nextSnapshot);
      return result;
    }
    function advance(seconds, playing) {
      if (J.advanceChallenge(game, seconds, playing && tutorial.hidden)) {
        actions.onChallengeEnd();
        toast('夠鐘！今次 ' + game.challenge.score + ' 分。下次再試高啲。');
      }
    }
    function setAvailable(available) {
      enabled = available;
      for (const id of ['shutter', 'guide-target', 'start-challenge', 'help-button', 'mission-select']) byId(id).disabled = !available;
      if (!available) {
        tutorial.hidden = true; byId('viewfinder').hidden = true;
        document.body.classList.remove('learning');
      } else if (!tutorialSeen && !game.challenge) openTutorial();
    }
    return {update, capture, advance, signal, setAvailable, openTutorial, closeTutorial, toast,
      get running() { return running(); }, get tutorialOpen() { return !tutorial.hidden; }};
  }
  root.HarbourExperience = {create};
})(globalThis);

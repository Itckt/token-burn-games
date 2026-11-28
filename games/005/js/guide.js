(function (root) {
  'use strict';

  // A new key lets a later guide introduce genuinely new steps. Storage is
  // optional: private browsing and local file URLs may deny access entirely.
  const storageKey = 'hk-cup-noodle.guide.v1';
  const steps = Object.freeze([
    Object.freeze({
      title: '睇杯底點解留空',
      copy: '打開剖面，試下拖個杯轉角度。留意麵餅下面嘅空隙：杯底受壓時，呢度畀佢留咗活動空間。',
      action: '睇杯底', kind: 'lesson', progress: '睇一眼'
    }),
    Object.freeze({
      title: '拉闊麵餅，睇佢升高',
      copy: '打開配麵檯，將直徑拉桿由 88 拉到 94 mm。留意斜杯壁點樣托住麵餅，同埋杯底空間有咩改變。',
      action: '試吓配麵', kind: 'bench', progress: '試一試'
    }),
    Object.freeze({
      title: '開檔接第一張單',
      copy: '第一張單會列出目標。調整杯麵，再撳交單睇結果；未達標都可以即刻再試，慢慢摸熟先。',
      action: '開檔接單', kind: 'challenge', progress: '開檔玩'
    })
  ]);

  function remembered() {
    try {
      const value = root.localStorage.getItem(storageKey);
      return value === 'complete' || value === 'dismissed';
    } catch (_) { return false; }
  }

  function remember(value) {
    try { root.localStorage.setItem(storageKey, value); }
    catch (_) { /* The guide remains usable without persistent storage. */ }
  }

  function mount({onLesson, onBench, onChallenge} = {}) {
    const byId = id => document.getElementById(id);
    const panel = byId('quick-start'), title = byId('guide-title');
    const copy = byId('guide-copy'), progress = byId('guide-progress');
    const action = byId('guide-action'), next = byId('guide-next');
    const skip = byId('guide-skip'), reopen = byId('guide-open');
    // This is an optional front layer; missing guide markup must not stop the
    // original lesson or experiments from opening.
    if (![panel,title,copy,progress,action,next,skip,reopen].every(Boolean)) return null;

    let index = 0;
    const callbacks = {lesson:onLesson, bench:onBench, challenge:onChallenge};
    reopen.setAttribute('aria-controls','quick-start');
    progress.setAttribute('aria-live','polite');

    function render() {
      const step = steps[index];
      title.textContent = step.title;
      copy.textContent = step.copy;
      progress.textContent = (index + 1)+' / '+steps.length+' · '+step.progress;
      action.textContent = step.action;
      action.disabled = typeof callbacks[step.kind] !== 'function';
      next.textContent = index === steps.length - 1 ? '完成教學' : '下一步';
      skip.textContent = '遲啲先';
      panel.dataset.step = String(index + 1);
      reopen.setAttribute('aria-expanded',String(!panel.hidden));
    }

    function open(focus = false) {
      index = 0;
      panel.hidden = false;
      render();
      if (focus) (action.disabled ? next : action).focus();
    }

    function finish(value, focus = false) {
      panel.hidden = true;
      reopen.setAttribute('aria-expanded','false');
      remember(value);
      if (focus) reopen.focus();
    }

    function close() { finish('dismissed'); }

    action.addEventListener('click', () => {
      if (panel.hidden) return;
      const step = steps[index], callback = callbacks[step.kind];
      if (typeof callback !== 'function') return;
      if (step.kind === 'challenge') {
        callback('orders');
        // The challenge chooses its own focus, so do not pull it back here.
        finish('complete');
      } else callback();
    });
    next.addEventListener('click', () => {
      if (panel.hidden) return;
      if (index === steps.length - 1) { finish('complete',true); return; }
      index++;
      render();
      (action.disabled ? next : action).focus();
    });
    skip.addEventListener('click', () => { if (!panel.hidden) finish('dismissed',true); });
    reopen.addEventListener('click', () => open(true));

    panel.hidden = remembered();
    render();
    return {open, close, get active() { return !panel.hidden; }, get step() { return index; }};
  }

  root.CupGuide = {mount};
})(globalThis);

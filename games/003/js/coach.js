(function (root, factory) {
  const common = typeof module === 'object' && module.exports;
  const api = factory(common ? require('./drills.js') : root.Rift.drills);
  if (common) module.exports = api;
  else root.Rift.coach = api;
})(globalThis, function (Drills) {
  'use strict';

  const KEY = 'rift-relay.coach.v1';
  const GOALS = Object.freeze({
    bridge: '先把訊號送到伍宜孫博士大樓即贏。第一棒揀 A（Q），第二棒 B（E），尾棒返 A。每棒派一至兩部機械過發光標線；85 秒到時比里程。',
    standard: '拆晒對面兩座訊號塔即贏。3 分鐘到時，比存活塔數，再比總耐久；同時全滅或者完全同分就和局。',
    escort: '護送 A 線綠色運貨機穿過送貨門；到達嗰刻仍然生存先算完成。55 秒內送唔到，或者運貨機被毀就輸。',
    watch: '守住 B 線標記訊號塔 45 秒。第 5、16、28 秒有敵人增援，留返能量迎擊。',
    freight: '機械人喺推車附近以多打少就推得郁。先送到兩架車即贏，75 秒到時比送貨數；同時達標或者到時同分就和局。',
    salvage: '執保險絲、保住帶貨機械人；每 12 秒自動入庫。先到 8 分兼領先即贏，72 秒最後一次入庫後同分就和局。',
    rush: '追住綠燈線，獨佔橋心 2 秒完成一次連線，每輪只可得 1 分。先得 3 分即贏；90 秒到時比連線數，同分和局。'
  });
  const STEPS = Object.freeze([
    {title: '① 揀一張機械人卡', copy: '撳卡，或者按 1–4。先睇消耗同角色：前排坦克頂住，後排射手跟住打；平價快兵可以補線。'},
    {title: '② 揀條線，落第一隻兵', copy: '撳 A / B 線，或者按 Q / E。第一張卡落場先開始計時，機械人會自動行同打。'},
    {title: '③ 試吓幫條線開防護', copy: '撳 Guard A / B，或者按 Z / X。免費減傷 50%，維持 5 秒；兩條線共用 22 秒冷卻。'}
  ]);

  function goal(mode) { return GOALS[mode] || Drills.FORMATS[mode]?.brief || GOALS.standard; }

  function create(doc, getStorage) {
    const byId = id => doc.getElementById(id);
    const panel = byId('coach-panel'), steps = byId('coach-steps');
    let storage = null, complete = false, step = 0, match = null, options = {};
    try {
      storage = getStorage?.();
      const saved = storage?.getItem(KEY);
      complete = saved === 'complete' || saved === 'skipped';
    } catch { storage = null; }

    const items = STEPS.map((item, index) => {
      const node = doc.createElement('li');
      node.className = 'coach-step';
      node.textContent = ['揀卡', '出兵', '開防護'][index];
      steps.append(node);
      return node;
    });
    function save(value) {
      try { storage?.setItem(KEY, value); } catch { storage = null; }
    }
    function text(id, value) {
      const node = byId(id);
      if (node.textContent !== value) node.textContent = value;
    }
    function render() {
      if (!match) return;
      panel.hidden = Boolean(options.replay || options.offline);
      panel.classList.toggle('coach-complete', complete);
      const mode = Drills.FORMATS[match.mode];
      text('coach-kicker', complete ? '街坊戰術提示 · ' + mode.name : '新手上路 · ' + (step + 1) + ' / 3');
      text('coach-title', complete ? '今場點先算贏？' : STEPS[step].title);
      text('coach-copy', complete ? goal(match.mode) : STEPS[step].copy);
      text('coach-goal', '勝出條件：' + goal(match.mode));
      byId('coach-goal').hidden = complete;
      panel.setAttribute('aria-label', complete ? '今場目標' : '新手教學，第 ' + (step + 1) + ' 步');
      byId('coach-skip').hidden = complete;
      byId('coach-restart').hidden = !complete;
      steps.hidden = complete;
      items.forEach((node, index) => {
        node.dataset.active = String(!complete && index === step);
        node.dataset.done = String(complete || index < step);
        node.setAttribute('aria-current', !complete && index === step ? 'step' : 'false');
      });
      panel.title = goal(match.mode);
    }
    byId('coach-skip').addEventListener('click', () => {
      complete = true;
      save('skipped');
      render();
    });
    byId('coach-restart').addEventListener('click', () => {
      complete = false;
      step = 0;
      save('active');
      render();
    });
    return {
      update(next, state = {}) { match = next; options = state; render(); },
      action(kind) {
        if (!match || complete || options.replay || options.offline || !['ready', 'playing'].includes(match.phase)) return;
        if (kind === 'select' && step === 0) step = 1;
        // Deploying the default selected card is also a valid first selection.
        else if (kind === 'deploy' && step < 2) step = 2;
        else if (kind === 'guard' && step === 2) {
          complete = true;
          save('complete');
        }
        render();
      },
      reset() { if (!complete) step = 0; render(); }
    };
  }
  return {KEY, GOALS, goal, create};
});

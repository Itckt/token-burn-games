(function () {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  // These tasks refer to real features in the bundled geographic extract.
  // A wrong observation never erases an earlier correct one.
  const TASKS = Object.freeze([
    Object.freeze({ id: 'interchange', poi: 'kowloon-tong', title: '01 / 搵返出發點',
      clue: '觀塘綫同東鐵綫喺呢度交會。佢喺浸大西面，旁邊有沙福道。搵到呢個真車站，再記低觀察。',
      fact: '真實九龍塘係兩綫交匯站；遊戲原創環線嘅「校園站」唔係真實港鐵車站。' }),
    Object.freeze({ id: 'campus', poi: 'hkbu-wys', title: '02 / 校園換咗新名',
      clue: '去九龍塘站東面，搵浸會大學道校園嗰座 13 層大樓。2026 年 5 月，佢由 AAB 改用 WYS 呢個縮寫。',
      fact: '伍宜孫博士大樓於 2026 年 5 月 4 日命名。樓高用政府頂部高程減底部高程；唔會將海拔當樓高。' }),
    Object.freeze({ id: 'lokfu', poi: 'lok-fu', title: '03 / 東面稍為偏北',
      clue: '由 WYS 向東面、稍為偏北望，聯合道附近有另一個觀塘綫車站。佢喺真實港鐵線上，正好係九龍塘嘅下一站。',
      fact: '樂富同九龍塘嘅相對位置來自真座標；兩站之間嘅直線距離唔等於鐵路里程。' }),
    Object.freeze({ id: 'track', poi: 'kowloon-tsai-ground', title: '04 / 認出 400 米',
      clue: '去街區南面搵一個田徑場：8 線、400 米跑道，中間有天然草地足球場。留意佢真實嘅長軸方向。',
      fact: '九龍仔運動場位於延文禮士道 13 號。康文署列為 400 米標準跑道；400 米唔係場地長度或闊度。' })
  ]);

  function create(saved) {
    const known = new Set(TASKS.map(task => task.id));
    const notes = saved && Array.isArray(saved.notes) ? [...new Set(saved.notes.filter(id => known.has(id)))] : [];
    return { active: false, step: 0, notes, completed: Boolean(saved && saved.completed === true && notes.length === TASKS.length), attempts: 0 };
  }
  function start(state) { state.active = true; state.step = 0; state.attempts = 0; }
  function cancel(state) { state.active = false; }
  function current(state) { return state.active ? TASKS[state.step] || null : null; }
  function observe(state, poiId) {
    const task = current(state);
    if (!task) return { ok: false, message: '先開始四站考察，再按線索搵地標。' };
    if (typeof poiId !== 'string' || !poiId) return { ok: false, message: '先喺立體街區揀一個地標。' };
    state.attempts++;
    if (poiId !== task.poi) return { ok: false, message: '再望清楚方位同線索，呢個未係目標。已完成嘅觀察會保留。' };
    if (!state.notes.includes(task.id)) state.notes.push(task.id);
    state.step++;
    const finished = state.step === TASKS.length;
    if (finished) { state.active = false; state.completed = true; }
    return { ok: true, finished, task, message: finished ? '四站考察完成！你已經認得呢個街區嘅真位置。' : '觀察已記低。下一站，跟住新線索繼續。' };
  }
  function serialize(state) { return { version: 1, notes: state.notes.slice(), completed: state.completed }; }
  const api = { TASKS, create, start, cancel, current, observe, serialize };
  if (node) module.exports = api;
  else Nightline.hkFieldwork = api;
})();

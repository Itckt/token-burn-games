/* One afternoon shift, three customers, three real jobs per customer.
   Time is supplied by the app only while the player is actively serving. */
(function () {
  'use strict';
  const modes = ['relaxed','rush'];
  const kinds = ['tea','toast','till'];
  const duration = 180;
  const customers = [
    {name:'阿玲', intro:'三點三喇，畀我一杯招牌奶茶，同埋切角糖漿西多士。',
      tea:0, toast:0, payment:'一張 $50',
      bill:{name:'阿玲 · 下午茶',items:[1,0,1],cash:50}},
    {name:'趕堂同學', intro:'趕住返堂，想飲奶味重啲嗰杯，西多士唔切，加煉奶呀！',
      tea:2, toast:1, payment:'$50 + $10',
      bill:{name:'趕堂同學 · 補充精神',items:[1,0,1],cash:60}},
    {name:'小巴司機', intro:'落更食返個茶餐。茶奶各半，西多士切角，淨牛油就得。',
      tea:1, toast:2, payment:'$50 + $20',
      bill:{name:'小巴司機 · 落更茶餐',items:[1,0,1],cash:70}}
  ];
  const emptyJobs = () => ({tea:false,toast:false,till:false});
  function fresh(mode = 'relaxed') {
    mode = modes.includes(mode) ? mode : 'relaxed';
    return {mode,phase:'playing',customer:0,done:emptyJobs(),paused:false,
      score:0,combo:0,bestCombo:0,correct:0,attempts:0,mistakes:0,
      customerMistakes:0,tips:0,elapsed:0,remaining:mode==='rush' ? duration : null,timeBonus:0};
  }
  const current = state => customers[state.customer];
  const task = state => kinds.find(kind=>!state.done[kind]) || null;
  function report(state, result) {
    if (state.phase!=='playing' || state.paused || !result ||
      !kinds.includes(result.kind) || state.done[result.kind] || typeof result.success!=='boolean') return state;
    if (!result.success) return {...state,attempts:state.attempts+1,mistakes:state.mistakes+1,
      customerMistakes:state.customerMistakes+1,combo:0};
    const combo=state.combo+1, done={...state.done,[result.kind]:true};
    let next={...state,done,attempts:state.attempts+1,correct:state.correct+1,combo,
      bestCombo:Math.max(state.bestCombo,combo),score:state.score+100+20*Math.min(4,combo-1)};
    if (kinds.every(kind=>done[kind])) {
      const tip=Math.max(0,6-2*state.customerMistakes);
      const finished=state.customer===customers.length-1;
      const timeBonus=finished && state.mode==='rush' ? 2*Math.floor(state.remaining) : 0;
      next={...next,phase:finished ? 'complete' : 'customer-done',
        tips:state.tips+tip,timeBonus,score:next.score+tip*10+timeBonus};
    }
    return next;
  }
  function next(state) {
    if (state.phase!=='customer-done' || state.customer>=customers.length-1) return state;
    return {...state,phase:'playing',customer:state.customer+1,done:emptyJobs(),paused:false,customerMistakes:0};
  }
  function tick(state, seconds) {
    if (state.phase!=='playing' || state.paused || !Number.isFinite(seconds) || seconds<=0) return state;
    return {...state,elapsed:state.elapsed+seconds,
      remaining:state.mode==='rush' ? Math.max(0,state.remaining-seconds) : null};
  }
  function pause(state, paused = true) {
    paused=Boolean(paused);
    return state.phase==='complete' || state.paused===paused ? state : {...state,paused};
  }
  function summary(state) {
    const accuracy=state.attempts ? Math.round(100*state.correct/state.attempts) : 0;
    const finished=state.phase==='complete';
    const overtime=state.mode==='rush' && state.remaining===0;
    const stars=!finished ? 0 : accuracy===100 && !overtime ? 3 : accuracy>=75 ? 2 : 1;
    return {score:state.score,accuracy,stars,correct:state.correct,attempts:state.attempts,
      mistakes:state.mistakes,bestCombo:state.bestCombo,tips:state.tips,timeBonus:state.timeBonus,
      elapsed:state.elapsed,remaining:state.remaining,overtime,finished,
      served:state.customer+(state.phase==='playing' ? 0 : 1),total:customers.length};
  }
  const api={modes,kinds,duration,customers,fresh,current,task,report,next,tick,pause,summary};
  if (typeof module==='object' && module.exports) module.exports=api;
  else PocketPlaces.shift=api;
})();

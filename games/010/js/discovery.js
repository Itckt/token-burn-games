/* A neighbourhood stamp card. Only deliberate exploration earns a stamp.
   This module is independent of the scene, timers and storage availability. */
(function () {
  'use strict';
  const ids=Object.freeze([1,2,3,4,5,6,7,8,9,10]);
  const milestones=Object.freeze([
    Object.freeze({id:'first-tea',title:'第一杯靚茶',description:'成功沖好一杯奶茶。'}),
    Object.freeze({id:'first-shift',title:'新伙記上手',description:'完成一更茶餐廳服務。'}),
    Object.freeze({id:'perfect-shift',title:'金牌伙記',description:'一更服務全部一次過做啱。'}),
    Object.freeze({id:'tea-courier',title:'街坊送茶員',description:'沿街市街、上海街同眾坊街送齊三杯奶茶。'})
  ]);
  const awardIds=milestones.map(item=>item.id);
  const fresh=()=>({visited:[],awards:[]});
  const has=(state,id)=>state.visited.includes(id);
  const count=state=>state.visited.length;
  const reached=state=>count(state)===ids.length;

  function visit(state,id) {
    if (!ids.includes(id) || has(state,id)) return state;
    return {...state,visited:[...state.visited,id].sort((a,b)=>a-b)};
  }
  function award(state,id) {
    if (!awardIds.includes(id) || state.awards.includes(id)) return state;
    const wanted=id==='perfect-shift' ? ['first-shift','perfect-shift'] : [id];
    return {...state,awards:awardIds.filter(name=>state.awards.includes(name) || wanted.includes(name))};
  }
  function valid(state) {
    return Boolean(state && Array.isArray(state.visited) && Array.isArray(state.awards) &&
      state.visited.length<=ids.length && state.visited.every(id=>ids.includes(id)) &&
      new Set(state.visited).size===state.visited.length &&
      state.awards.length<=awardIds.length && state.awards.every(id=>awardIds.includes(id)) &&
      new Set(state.awards).size===state.awards.length &&
      (!state.awards.includes('perfect-shift') || state.awards.includes('first-shift')));
  }
  function pack(state) {
    if (!valid(state)) throw new RangeError('Invalid neighbourhood stamp card');
    return JSON.stringify({version:1,visited:state.visited,awards:state.awards});
  }
  function unpack(raw) {
    if (typeof raw!=='string') return null;
    let value;
    try { value=JSON.parse(raw); } catch { return null; }
    if (value?.version!==1 || !valid(value)) return null;
    return {
      visited:[...value.visited].sort((a,b)=>a-b),
      awards:awardIds.filter(id=>value.awards.includes(id))
    };
  }

  const api={ids,milestones,fresh,visit,award,has,count,reached,pack,unpack};
  if (typeof module==='object' && module.exports) module.exports=api;
  else PocketPlaces.discovery=api;
})();

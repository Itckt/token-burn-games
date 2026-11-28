(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./notebook.js'));
  else root.Atlas.challenges = factory(root.Atlas.notebook);
})(globalThis, function (notebook) {
  'use strict';

  const PREFIX = 'campus-atlas.challenge.v1.';
  const DELIVERY_TARGET = 150;
  // Fullness follows distance actually covered at a run, not held Shift or frame count.
  const SPILL_PER_METRE = .55;
  const names = {
    court:'榕樹庭', library:'翡翠圖書館', tower:'子午鐘樓',
    arcade:'燈籠長廊', garden:'蕨影花園', terrace:'紙鳶台', pool:'月門水池'
  };
  const catalogue = [
    {id:'delivery', title:'奶茶跑腿', subtitle:'外賣到喇！',
      description:'去燈籠長廊拎奶茶，再順路送去圖書館同蕨影花園。行穩啲唔會灑；跑得快啲就會少啲。',
      stops:['arcade','library','garden']},
    {id:'trail', title:'九龍尋景', subtitle:'你認唔認得呢度？',
      description:'睇三條廣東話謎語，喺校園搵答案。去到蓋章台按 E；想要方向可以開提示。',
      stops:['court','pool','terrace']}
  ];
  const clues = [
    '好似一把大遮，落地生根唔會走。兩條紅磚線，帶你行入樹蔭裡。',
    '一道圓門冇門鉸，水入面仲有半個影。行過石橋，搵西邊嘅蓋章台。',
    '唔使條線都企得穩，四摺銅片扮紙鳶。行上木斜路，喺高處搵答案。'
  ];
  const deliveryClues = [
    '拱廊小店出咗兩杯凍奶茶。去燈籠長廊嘅蓋章台按 E 拎餐，拎到先開始計時。',
    '第一站：翡翠圖書館。行到蓋章台按 E 交收。Shift 跑步會灑茶，自己揀快定穩。',
    '最後一站：蕨影花園涼亭。去蓋章台按 E 送到同學手上。超過目標時間都可以完成。'
  ];
  const copyResult = result => result ? {...result} : null;
  const validPosition = state => state && Number.isFinite(state.x) && Number.isFinite(state.z);
  const numeric = (value, low, high) => Number.isFinite(value) && value >= low && value <= high;

  function validRecord(record, mode) {
    return record && typeof record === 'object' && record.mode === mode &&
      Number.isInteger(record.stars) && numeric(record.stars,1,3) &&
      Number.isInteger(record.score) && numeric(record.score,0,100000) &&
      numeric(record.elapsed,0,10000000) && numeric(record.fullness,0,100) &&
      Number.isInteger(record.hints) && numeric(record.hints,0,3);
  }
  function grade(mode, elapsed, fullness, hints, targetSeconds=DELIVERY_TARGET) {
    if (mode === 'trail') {
      const stars = hints === 0 ? 3 : hints === 1 ? 2 : 1;
      return {stars,score:Math.max(0,1000-hints*250),elapsed,fullness:100,hints};
    }
    const stars = fullness >= 90 && elapsed <= targetSeconds ? 3 :
      fullness >= 65 && elapsed <= targetSeconds*1.5 ? 2 : 1;
    const score = Math.max(0,Math.round(fullness*10 + Math.max(0,targetSeconds-elapsed)*4));
    return {stars,score,elapsed,fullness,hints:0};
  }
  function better(next, previous) {
    return !previous || next.stars > previous.stars ||
      (next.stars === previous.stars && (next.score > previous.score ||
        (next.score === previous.score && next.elapsed < previous.elapsed)));
  }

  class Challenges {
    constructor(world, getStorage = () => null) {
      this.world = world;
      this.config = world.challengeConfig || {};
      this.catalogue = this.config.catalogue || catalogue;
      this.prefix = this.config.prefix || PREFIX+(world.storageNamespace ? world.storageNamespace+'.' : '');
      this.deliveryTarget = Number.isFinite(this.config.deliveryTarget) && this.config.deliveryTarget>0 ? this.config.deliveryTarget : DELIVERY_TARGET;
      this.spillPerMetre = Number.isFinite(this.config.spillPerMetre) && this.config.spillPerMetre>=0 ? this.config.spillPerMetre : SPILL_PER_METRE;
      this.places = new Map(world.places.map(place=>[place.id,place]));
      this.records = new Map();
      this.unsaved = new Set();
      try { this.storage = getStorage(); } catch { this.storage = null; }
      this.storageReady = !!this.storage;
      this.read();
      this.run = null;
      this.lastPosition = null;
    }
    read() {
      if (!this.storage) return;
      for (const {id} of this.catalogue) {
        try {
          const raw = this.storage.getItem(this.prefix+id);
          let record = null;
          try { record = raw ? JSON.parse(raw) : null; } catch { /* Ignore damaged saves. */ }
          if (!validRecord(record,id)) continue;
          const known = this.records.get(id);
          if (better(record,known)) this.records.set(id,{...record});
          const kept = this.records.get(id);
          if (kept && !better(kept,record)) this.unsaved.delete(id);
        } catch { this.storageReady = false; }
      }
    }
    get active() { return !!this.run && !['complete','cancelled'].includes(this.run.phase); }
    get target() {
      if (!this.active) return null;
      return this.places.get(this.run.definition.stops[this.run.index]) || null;
    }
    get status() {
      const run=this.run, target=this.target;
      if (!run) return {
        mode:null,phase:'idle',step:0,completed:0,total:3,title:this.config.idleTitle || '校園小任務',clue:'',goal:'',
        targetId:null,targetName:'',revealed:false,elapsed:0,fullness:100,hints:0,
        result:null,best:null,saved:this.storageReady,targetSeconds:this.deliveryTarget
      };
      const localized = target ? (target.localName || names[target.id] || target.name) : '';
      const clue = (run.definition.clues || (run.mode === 'trail' ? clues : deliveryClues))[run.index];
      return {
        mode:run.mode,phase:run.phase,step:run.index,completed:run.completed,total:run.definition.stops.length,
        title:run.definition.title,clue:this.active ? clue : run.message,
        goal:!this.active ? run.message : run.mode === 'delivery' ?
          (run.index === 0 ? '去'+localized+'拎餐' : '送奶茶去'+localized) :
          (run.revealed ? '答案喺'+localized : '跟住謎語搵蓋章台'),
        targetId:target?.id || null,targetName:localized,
        revealed:run.mode === 'delivery' || run.revealed,elapsed:run.elapsed,
        fullness:run.fullness,hints:run.hints,result:copyResult(run.result),
        best:copyResult(this.records.get(run.mode)),
        saved:this.storageReady && !this.unsaved.has(run.mode),targetSeconds:this.deliveryTarget
      };
    }
    start(mode, state) {
      const definition=this.catalogue.find(item=>item.id===mode);
      if (!definition || !validPosition(state) || definition.stops.some(id=>!this.places.has(id))) return null;
      this.run = {
        mode,definition,index:0,completed:0,phase:mode==='delivery'?'pickup':'search',
        revealed:false,hints:0,elapsed:0,fullness:100,result:null,message:'',late:false
      };
      this.lastPosition=[state.x,state.z];
      return {type:'start',message:definition.startMessage || (mode==='delivery'?'奶茶跑腿開始：先去燈籠長廊拎餐。':'九龍尋景開始：睇第一條謎語，去蓋章台試下答案。')};
    }
    step(state, dt, {paused=false, fast=false}={}) {
      if (!validPosition(state)) return null;
      const previous=this.lastPosition;
      this.lastPosition=[state.x,state.z];
      if (!this.active || paused || !Number.isFinite(dt) || dt<=0) return null;
      const run=this.run;
      if (run.mode==='delivery' && run.phase==='pickup') return null;
      run.elapsed+=dt;
      if (run.mode==='delivery' && fast && previous) {
        const distance=Math.hypot(state.x-previous[0],state.z-previous[1]);
        run.fullness=Math.max(0,run.fullness-distance*this.spillPerMetre);
      }
      if (run.mode==='delivery' && !run.late && run.elapsed>=this.deliveryTarget) {
        run.late=true;
        return {type:'late',message:'過咗目標時間都唔緊要，繼續送到同學手上！'};
      }
      return null;
    }
    interact(state) {
      if (!this.active || !validPosition(state)) return null;
      const target=this.target;
      if (!target || notebook.pressAt(state.x,state.z,this.world)!==target) return null;
      const run=this.run;
      this.lastPosition=[state.x,state.z];
      run.completed++;
      if (run.index===run.definition.stops.length-1) return this.finish();
      run.index++;
      run.revealed=false;
      if (run.mode==='delivery') {
        const pickup=run.phase==='pickup';
        run.phase='delivery';
        return {type:pickup?'pickup':'progress',message:pickup ?
          (run.definition.pickupMessage || '奶茶拎好喇！先送去翡翠圖書館。計時開始，行穩啲呀。') :
          (run.definition.progressMessage || '圖書館交收完成！最後一站去蕨影花園涼亭。')};
      }
      return {type:'progress',message:'搵啱喇！'+run.completed+' / '+run.definition.stops.length+'，睇下一條謎語。'};
    }
    hint() {
      if (!this.active || this.run.mode!=='trail') return null;
      const run=this.run;
      if (!run.revealed) { run.revealed=true; run.hints++; }
      return {type:'hint',message:'提示：去'+(this.target.localName || names[this.target.id] || this.target.name)+'嘅蓋章台。'};
    }
    finish() {
      const run=this.run;
      run.phase='complete';
      run.result=grade(run.mode,run.elapsed,run.fullness,run.hints,this.deliveryTarget);
      run.message=run.definition.completeMessage || (run.mode==='delivery' ? '外賣到喇！兩站奶茶都送到，辛苦晒。' : '三個角落都搵齊喇，你都幾熟路喎！');
      const next={mode:run.mode,...run.result};
      // Re-read before writing so a slower run does not overwrite a better open-tab result.
      this.read();
      if (better(next,this.records.get(run.mode))) {
        this.records.set(run.mode,next);
        if (this.storage) {
          try { this.storage.setItem(this.prefix+run.mode,JSON.stringify(next)); this.unsaved.delete(run.mode); this.storageReady=true; }
          catch { this.unsaved.add(run.mode); this.storageReady=false; }
        } else this.unsaved.add(run.mode);
      }
      return {type:'complete',message:run.message, result:copyResult(run.result)};
    }
    cancel(reason='任務已收起，隨時可以再玩。') {
      if (!this.run) return null;
      const wasActive=this.active;
      this.run.phase='cancelled';
      this.run.message=String(reason);
      this.lastPosition=null;
      return wasActive ? {type:'cancel',message:this.run.message} : null;
    }
  }
  return {PREFIX,DELIVERY_TARGET,SPILL_PER_METRE,names,catalogue,clues,grade,Challenges};
});

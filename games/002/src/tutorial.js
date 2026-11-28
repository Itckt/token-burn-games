(() => {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const G = node ? require("./game.js") : Slipwake.game;
  const Deck = node ? require("./deck.js") : Slipwake.deck;
  const steps = [
    {key:"move", title:"先行兩步，認住自己", bind:"W A S D", goal:3,
      text:"你係有金圈同 YOU 標記嘅青綠色隊員。按住 WASD 行 3 米；方向跟畫面，唔使跟角色轉身。"},
    {key:"shoot", title:"準星對靶，先試兩發", bind:"滑鼠 + 左鍵", goal:2,
      text:"指住珊瑚色練習靶，左鍵命中兩次。按住會連射；金色叉表示貨物擋住射線，要先行出掩體。"},
    {key:"dash", title:"衝出去，再揀位", bind:"W A S D + Space", goal:1,
      text:"一邊移動一邊按 Space 衝刺。冇按方向時會向準星衝；可以避開子彈，但穿唔過貨櫃。"},
    {key:"pulse", title:"近身先用震波", bind:"行近 + E", goal:1,
      text:"行近練習靶，再按 E，震中一次就過關。震波有距離限制，貨櫃亦會擋住。"},
    {key:"card", title:"戰術卡，幫你打開缺口", bind:"1 或點第一張卡", goal:1,
      text:"對住練習靶按 1，用 Fork coil 打出三發。卡牌會消耗能量，用過嘅卡會換入後備牌。"},
    {key:"vane", title:"接住來彈，借力打力", bind:"子彈到身前按 F", goal:1,
      text:"練習靶會慢慢向你射擊。等子彈快到身邊先按 F，成功回彈一發就完成。呢步有難度，可以略過再練。"}
  ];

  // Practice uses the same movement, damage, collisions and events as a real round.
  // Only the drill setup and safe health recovery are special; no simulated button successes.
  class Coach {
    constructor(match) {
      this.index = 0;
      this.completed = 0;
      this.skipped = 0;
      match.practice = true;
      match.bots = false;
      this.enter(match);
    }
    get lesson() { return steps[this.index]; }
    get finished() { return this.index >= steps.length; }
    enter(g) {
      this.progress = 0;
      this.done = false;
      this.startSequence = g.sequence;
      this.nextShot = g.elapsed + 2.4;
      g.shots.length = 0;
      g.net = g.rally = g.focus = null;
      g.deck = Deck.create();
      g.supply.nextAt = g.elapsed + 3600;
      for (const a of g.actors) {
        Object.assign(a,{hp:0,respawn:3600,reviveAt:g.elapsed+3600,shield:0,shieldAtStart:0,
          dashLeft:0,dashCd:0,pulseCd:0,vaneLeft:0,vaneCd:0,fireCd:0,boostLeft:0,speed:0});
      }
      const p = g.actors[0], target = g.actors[3];
      Object.assign(p,{hp:G.RULES.hp,x:-3.5,z:0,yaw:Math.PI/2,respawn:0,reviveAt:0});
      const visible = !["move","dash"].includes(this.lesson.key);
      Object.assign(target,{hp:visible ? G.RULES.hp : 0,x:this.lesson.key==="pulse" ? 1 : 3.5,z:0,
        yaw:-Math.PI/2,respawn:visible ? 0 : 3600});
      this.lastPosition = {x:p.x,z:p.z};
    }
    consume(g,e) {
      if (this.finished || this.done || e.id <= this.startSequence || e.source !== 0) return;
      const key = this.lesson.key;
      if ((key==="shoot" && e.type==="hit" && e.victim===3 && e.damage===G.RULES.shotDamage) ||
          (key==="dash" && e.type==="dash") ||
          (key==="pulse" && e.type==="hit" && e.victim===3 && e.damage===G.RULES.pulseDamage) ||
          (key==="card" && e.type==="fork") ||
          (key==="vane" && e.type==="boltReturn")) this.progress++;
      this.check();
    }
    check() { this.done = this.progress >= this.lesson.goal; }
    beforeStep(g) {
      if (this.finished || this.done || this.lesson.key!=="vane" || g.elapsed+1e-8 < this.nextShot) return;
      const target = g.actors[3], p = g.actors[0];
      target.yaw = Math.atan2(p.x-target.x,p.z-target.z);
      if (G.fire(g,target)) this.nextShot = g.elapsed + 2.4;
    }
    afterStep(g) {
      if (this.finished) return;
      const p = g.actors[0];
      if (this.lesson.key==="move" && !this.done) {
        // A dash is a later lesson, so it does not satisfy the walking drill.
        if (p.speed <= G.RULES.speed+0.01) this.progress += Math.hypot(p.x-this.lastPosition.x,p.z-this.lastPosition.z);
        this.check();
      }
      this.lastPosition = {x:p.x,z:p.z};
      p.hp = G.RULES.hp;
      p.respawn = p.reviveAt = 0;
      const target = g.actors[3];
      if (!["move","dash"].includes(this.lesson.key)) {
        target.hp = G.RULES.hp;
        target.x = this.lesson.key==="pulse" ? 1 : 3.5;
        target.z = 0;
        target.shield = target.shieldAtStart = 0;
      }
    }
    advance(g,skip=false) {
      if (this.finished) return true;
      if (!this.done && !skip) return false;
      if (this.done) this.completed++;
      else this.skipped++;
      this.index++;
      if (this.index >= steps.length) return true;
      this.enter(g);
      return false;
    }
    progressText(g) {
      if (this.finished) return "熱身完成";
      if (this.done) return "做到喇！按「下一步」繼續。";
      if (this.lesson.key==="move") return Math.min(3,this.progress).toFixed(1) + " / 3 米";
      if (this.lesson.key==="shoot") return this.progress + " / 2 次命中";
      if (this.lesson.key==="vane") {
        if (g.shots.some(s=>s.team===1)) return "來彈！快到身邊時按 F";
        return "下一發約 " + Math.max(0,Math.ceil(this.nextShot-g.elapsed)) + " 秒 · 練習中會自動補血";
      }
      return "安全熱身 · 完成動作先會進入下一步";
    }
  }
  const api = {Coach,steps};
  if (node) module.exports = api;
  else (globalThis.Slipwake ||= {}).tutorial = api;
})();

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./challenges.js'),require('./math.js'));
  else root.Atlas.Experience = factory(root.Atlas.challenges,root.Atlas.math);
})(globalThis, function (challenges, math) {
  'use strict';
  const PREFERENCES='campus-atlas.visitor.v1';
  const stars=n=>'★'.repeat(n)+'☆'.repeat(3-n);
  const duration=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
  return class Experience {
    constructor(doc,world,state,guide,actions) {
      this.doc=doc; this.el=id=>doc.getElementById(id); this.world=world;
      this.state=state; this.guide=guide; this.actions=actions;
      this.tutorialPlace=world.tutorialPlace || 'court';
      this.game=new challenges.Challenges(world,()=>doc.defaultView.localStorage);
      this.preferences={sensitivity:1,steady:false,tutorialDone:false};
      this.storage=null; this.saved=false;
      try {
        this.storage=doc.defaultView.localStorage;
        const stored=JSON.parse(this.storage.getItem(PREFERENCES)||'null');
        if (stored && typeof stored==='object') {
          if (Number.isFinite(stored.sensitivity)) this.preferences.sensitivity=math.clamp(stored.sensitivity,.5,1.8);
          this.preferences.steady=stored.steady===true;
          this.preferences.tutorialDone=stored.tutorialDone===true;
        }
        this.saved=true;
      } catch { /* Opening a file must also work when local storage is unavailable. */ }
      this.stage=-1; this.distance=0; this.lastPosition=[state.x,state.z]; this.lastYaw=state.yaw;
      this.paused=true; this.ticking=false; this.routeTarget=null; this.routeHinted=false;
      this.el('welcome').hidden=this.preferences.tutorialDone;
      doc.body.classList.toggle('is-welcoming',!this.preferences.tutorialDone);
      this.el('look-speed').value=String(this.preferences.sensitivity);
      this.el('steady-camera').checked=this.preferences.steady;
      this.settingsLabel();
      this.el('tutorial-start').addEventListener('click',()=>this.startTutorial());
      this.el('tutorial-skip').addEventListener('click',()=>{this.dismissWelcome();actions.walk();});
      this.el('tutorial-replay').addEventListener('click',()=>this.startTutorial());
      for(const mode of ['delivery','trail']) this.el('start-'+mode).addEventListener('click',()=>this.start(mode));
      this.el('activity-resume').addEventListener('click',()=>{this.el('activity-dialog').close();actions.walk();});
      this.el('experience-close').addEventListener('click',()=>this.cancel());
      this.el('experience-hint').addEventListener('click',()=>this.hint());
      this.el('experience-action').addEventListener('click',()=>{
        if (this.stage===4 || this.game.status.phase==='complete') actions.openActivities();
        else this.interact();
      });
      this.el('look-speed').addEventListener('input',()=>{
        this.preferences.sensitivity=math.clamp(Number(this.el('look-speed').value)||1,.5,1.8);
        this.save(); this.settingsLabel();
      });
      this.el('steady-camera').addEventListener('change',()=>{
        this.preferences.steady=!!this.el('steady-camera').checked;
        this.save(); actions.invalidate();
      });
      doc.defaultView.addEventListener('storage',e=>{
        if (e.key===null || e.key?.startsWith(this.game.prefix)) {this.game.read();this.updateRecords();}
      });
      this.updateRecords(); this.render();
    }
    save() {
      try {
        if (!this.storage) throw Error('No local storage');
        this.storage.setItem(PREFERENCES,JSON.stringify(this.preferences));this.saved=true;
      } catch {this.saved=false;}
      this.settingsLabel();
    }
    settingsLabel() {
      this.el('look-speed-value').textContent=this.preferences.sensitivity.toFixed(1)+'×';
      this.el('settings-storage').textContent=this.saved ? '設定會喺呢個瀏覽器保留。' : '瀏覽器未能儲存；今次照樣玩得，設定暫時只適用於今次。';
    }
    dismissWelcome() {
      this.el('welcome').hidden=true;this.doc.body.classList.remove('is-welcoming');
      if (!this.preferences.tutorialDone) {this.preferences.tutorialDone=true;this.save();}
    }
    closePanels() {
      for(const id of ['settings-dialog','activity-dialog','help-dialog','guide-dialog']) {
        const panel=this.el(id);if(panel.open) panel.close();
      }
    }
    startTutorial() {
      this.cancel('',true);this.dismissWelcome();this.closePanels();
      this.stage=0;this.distance=0;this.lastPosition=[this.state.x,this.state.z];this.lastYaw=this.state.yaw;
      this.actions.walk();this.render();this.actions.invalidate();
    }
    start(mode) {
      this.cancel('',true);this.dismissWelcome();this.closePanels();
      this.handle(this.game.start(mode,this.state));this.actions.walk();
    }
    cancel(message='任務已收起，隨時可以再玩。',quiet=false) {
      const had=this.game.active || this.stage>=0;
      this.game.cancel(message);this.stage=-1;this.ticking=false;
      this.guide.clearRoute();this.routeTarget=null;this.routeHinted=false;
      if(had && message && !quiet) this.actions.notify(message);
      this.render();this.actions.invalidate();
    }
    onTravel() {this.cancel('已轉換起點；任務要重新開始。');}
    onStamp(place) {
      if(this.stage===2 && place?.id===this.tutorialPlace) {
        this.stage=3;this.guide.clearRoute();this.routeTarget=null;
        this.actions.notify('第一個印記到手！而家影張相留念。');this.render();
      }
    }
    onCapture() {
      if(this.stage!==3) return;
      this.stage=4;this.preferences.tutorialDone=true;this.save();this.render();
      this.actions.notify('識玩喇！可以自由集章，或者開街坊任務。');
    }
    interact() {
      if(this.stage===2) {
        const place=this.guide.near();
        if(place?.id===this.tutorialPlace) {this.guide.collect();this.onStamp(place);return true;}
      }
      const event=this.game.interact(this.state);
      if(event) {this.handle(event);return true;}
      if(this.game.active) {
        this.actions.notify(this.game.status.revealed ? '行近目標嘅印章台，再按 E。' : '再望吓條線索；去到答案嘅印章台先按 E。');
        return true;
      }
      return false;
    }
    hint() {this.handle(this.game.hint());}
    navigate(place) {
      this.guide.clearRoute();this.routeTarget=place?.id || null;
      if(!place) return;
      const here=[this.state.x,this.state.z], points=this.guide.directions.planner.find(here,place.stamp.at);
      if(points) this.guide.directions.toPress(here,place,points);
      else this.actions.notify('暫時搵唔到路，試吓行返出空地。');
    }
    handle(event) {
      if(!event) return;
      this.actions.notify(event.message);
      const status=this.game.status;
      if(event.type==='complete') {
        this.guide.clearRoute();this.routeTarget=null;this.updateRecords();
      } else if(['start','pickup','progress','hint'].includes(event.type)) {
        this.navigate(status.revealed?this.game.target:null);
      }
      this.render();this.actions.invalidate();
    }
    updateRecords() {
      for(const mode of ['delivery','trail']) {
        const record=this.game.records.get(mode);
        this.el(mode+'-best').textContent=record ? '個人最佳 '+stars(record.stars)+' · '+(mode==='delivery'?
          duration(record.elapsed)+' / 奶茶 '+Math.round(record.fullness)+'%':record.hints+' 個提示')+
          (!this.game.storageReady || this.game.unsaved.has(mode)?' · 今次紀錄':'') :
          mode==='delivery'?'未有紀錄，第一杯等你送。':'三條線索，等你逐個解開。';
      }
      const status=this.game.status,result=status.result;
      this.el('activity-resume').hidden=!this.game.active;
      this.el('activity-result').hidden=status.phase!=='complete';
      if(result && status.phase==='complete') {
        this.el('result-stars').textContent=stars(result.stars);
        this.el('result-title').textContent=status.title+'完成！';
        this.el('result-detail').textContent=status.mode==='delivery'?
          duration(result.elapsed)+' · 奶茶保留 '+Math.round(result.fullness)+'% · '+result.score+' 分'+(!status.saved?' · 今次紀錄':''):
          '三條線索全部解開 · 用咗 '+result.hints+' 個提示'+(!status.saved?' · 今次紀錄':'');
      }
    }
    step(dt,{paused=false,fast=false}={}) {
      this.paused=paused;
      this.ticking=this.game.active && !paused && this.game.status.phase!=='pickup';
      this.handle(this.game.step(this.state,Math.max(0,dt),{paused,fast}));
      const oldStage=this.stage;
      const position=[this.state.x,this.state.z];
      if(!paused && this.stage===0 && Math.abs(math.wrapAngle(this.state.yaw-this.lastYaw))>.3) {
        this.stage=1;this.distance=0;
      } else if(!paused && this.stage===1) {
        this.distance+=Math.hypot(position[0]-this.lastPosition[0],position[1]-this.lastPosition[1]);
        if(this.distance>=4) {this.stage=2;this.navigate(this.world.places.find(p=>p.id===this.tutorialPlace));}
      }
      this.lastPosition=position;
      this.uiTime=(this.uiTime || 0)+Math.max(0,dt);
      if(dt===0 || oldStage!==this.stage || this.uiTime>=.1) {this.render();this.uiTime=0;}
    }
    render() {
      const status=this.game.status, tutorial=this.stage>=0, show=tutorial || this.game.active || status.phase==='complete';
      this.el('experience-card').hidden=!show;
      this.doc.body.classList.toggle('has-experience',show);
      this.el('experience-paused').hidden=!this.paused || !this.game.active;
      this.el('experience-stats').hidden=tutorial || status.mode!=='delivery';
      this.el('quality-track').hidden=tutorial || status.mode!=='delivery';
      this.el('experience-hint').hidden=tutorial || status.mode!=='trail' || !this.game.active || status.revealed;
      const button=this.el('experience-action');button.hidden=true;
      if(!show) return;
      if(tutorial) {
        const titles=['轉個頭，望吓校園','行幾步，試吓手感','搵第一個校園印記','影張相留念','你已經識玩喇'];
        const copy=['移動滑鼠、拖動畫面，或者按左右箭嘴。轉頭望吓兩邊。',
          '用 WASD 行約四米；手機按方向掣。按住 Shift 或「快步」會行快啲。',
          '跟導航去榕樹庭嘅銅邊印章台。行近後按 E，或者撳下面嘅掣。',
          '按 C 或下面嘅相機掣，拖動構圖，再按 Space 或快門。影完按 Esc 或相機右上角 × 收起。',
          '七個印記、三個攝影小題等你收集。仲可以試奶茶跑腿同九龍尋景。'];
        if (this.world.id==='harbour') {
          titles[0]='轉個頭，望吓維港';titles[2]='搵第一個海濱印記';
          copy[2]='跟導航去天星碼頭旁嘅遊戲印章台。行近後按 E，或者撳下面嘅掣。';
          copy[4]='七個真實地點、三個攝影小題等你收集。試吓海濱奶茶單同實景尋蹤，再打開「香港時間」轉換日照。';
        }
        this.el('experience-tag').textContent=this.stage<4?'新手散步 · '+(this.stage+1)+' / 4':'完成新手散步';
        this.el('experience-title').textContent=titles[this.stage];this.el('experience-copy').textContent=copy[this.stage];
        if(this.stage===2 && this.guide.near()?.id===this.tutorialPlace) {button.hidden=false;button.textContent='蓋第一個印章 E';}
        if(this.stage===4) {button.hidden=false;button.textContent='揀個街坊任務 →';}
        return;
      }
      this.el('experience-tag').textContent=status.phase==='complete'?'完成 · '+stars(status.result.stars):
        status.title+' · '+Math.min(status.step+1,status.total)+' / '+status.total;
      this.el('experience-title').textContent=status.phase==='complete'?status.title+'完成！':status.goal;
      this.el('experience-copy').textContent=status.clue;
      this.el('experience-time').textContent=(status.phase==='pickup'?'拎餐後計時':duration(status.elapsed)+' / '+duration(status.targetSeconds || 150));
      this.el('experience-quality').textContent='奶茶 '+Math.round(status.fullness)+'%';
      this.el('quality-fill').style.width=status.fullness+'%';
      this.el('quality-fill').dataset.low=String(status.fullness<65);
      if(this.game.active && this.guide.near()===this.game.target) {
        button.hidden=false;button.textContent=status.mode==='trail'?'呢度係答案 E':status.phase==='pickup'?'拎奶茶 E':'交收奶茶 E';
      }
      if(status.phase==='complete') {button.hidden=false;button.textContent='睇成績 / 再玩 →';}
      this.el('activity-resume').hidden=!this.game.active;
    }
  };
});

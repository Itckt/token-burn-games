/* A whole afternoon in the café: service, a practical lesson and a neighbourhood stamp book. */
(function () {
  'use strict';
  const {shift, discovery, tea} = PocketPlaces;
  const byId = id => document.getElementById(id);
  const saveKey = 'half-past-tea.neighbour.v1', bestKey = 'half-past-tea.best.v1';
  const stationNames = {tea:'沖奶茶',toast:'整西多士',till:'找續'};
  const clues = [
    '搵一杯冒住煙、啡啡哋嘅港式奶茶。', '綠色卡位，窗邊永遠最多人想坐。',
    '個名有菠蘿，但個包其實冇菠蘿。', '香港而家幾點？望吓牆上面邊個話你知。',
    '銀色大肚，扭開水龍頭就有熱水。', '四隻腳嘅店長，通常霸住門口張地氈。',
    '櫃檯有個識轉嘅傢伙，幫手吹走暑氣。', '窗邊木盒仔，藏住三首原創小曲。',
    '金黃色一大件，可以切角、淋糖漿。', '最後埋單！搵個會打開抽屜嘅收銀機。'
  ];
  const stories = [
    '奶茶落幾多奶，杯色即刻話你知。試吓自己沖返杯。',
    '一張卡位，夠街坊由早餐坐到三點三。百葉簾仲可以拉高拉低。',
    '菠蘿包嘅名字，嚟自頂上嗰層格仔脆皮。',
    '掛鐘跟住你揀嘅香港時間；試吓揀六點，再換夏至同秋日，窗外光線會唔同。',
    '茶膽旁邊有暖暖蒸氣；轉風扇，睇吓煙會點飄。',
    '店長認得你喇。試吓叫佢去卡位邊，或者返門口。',
    '風扇唔只會轉，仲會吹郁杯奶茶上面嘅蒸氣。',
    '三首曲都係本店原創。撳 Listen，揀首陪你開更。',
    '落糖漿定煉奶？客人有口味，出碟前記得睇張單。',
    '散銀有數量限制。多咗一蚊都可以 Undo，唔使成單重做。'
  ];

  function mount(actions) {
    let album=discovery.fresh(), best={relaxed:0,rush:0}, state=null;
    let tutorial=false, tutorialDone=false, clock=0, lastClock=null, suspended=new Set();
    let lastClockLabel='', lastMessage='', storageOK=true, finishSaved=false;
    const panel=byId('shift-panel'), coach=byId('coach-panel');
    const stationButtons=['tea','toast','till'].map(kind=>byId('shift-'+kind));
    const editors=['brew-bench','toast-panel','till-panel'].map(byId);
    try {
      album=discovery.unpack(window.localStorage.getItem(saveKey)) || album;
      const saved=JSON.parse(window.localStorage.getItem(bestKey));
      for (const mode of shift.modes) if (Number.isInteger(saved?.[mode]) && saved[mode]>=0 && saved[mode]<=100000) best[mode]=saved[mode];
    } catch { storageOK=false; }

    function persist() {
      try {
        window.localStorage.setItem(saveKey,discovery.pack(album));
        window.localStorage.setItem(bestKey,JSON.stringify(best));
        storageOK=true;
      } catch { storageOK=false; }
      byId('save-note').textContent=storageOK ? '集印同最佳成績會留喺呢個瀏覽器。' : '此瀏覽器未能儲存；今次仍然可以照玩。';
    }
    function updateAlbum() {
      const n=discovery.count(album);
      byId('discovery-count').textContent=n+' / 10';
      byId('discovery-title').textContent=discovery.reached(album) ? '熟客留位' : '街坊集印';
      byId('discovery-progress').style.width=n*10+'%';
      byId('discovery-progress-track').setAttribute('aria-valuenow',String(n));
      byId('discovery-stamps').replaceChildren(...actions.notes.map(note=>{
        const stamp=document.createElement('span'), seen=discovery.has(album,note.id);
        stamp.className='neighbour-stamp'+(seen ? ' is-stamped' : '');
        stamp.textContent=seen ? '✓' : String(note.id).padStart(2,'0');
        stamp.title=note.chinese+(seen ? ' · 已集印' : ' · 未發現');
        stamp.setAttribute('aria-label',stamp.title);
        return stamp;
      }));
      actions.cards.forEach((card,i)=>{
        const found=discovery.has(album,actions.notes[i].id);
        card.dataset.discovered=String(found);
        card.setAttribute('aria-label',actions.notes[i].chinese+' · '+actions.notes[i].title+(found ? ' · 已集印' : ' · 未集印'));
      });
      byId('earned-badges').replaceChildren(...discovery.milestones.filter(m=>album.awards.includes(m.id)).map(m=>{
        const badge=document.createElement('span'); badge.className='earned-badge';
        badge.textContent=m.title; badge.title=m.description; return badge;
      }));
      byId('discovery-hint').textContent=discovery.reached(album) ? '全部搵齊！整張明信片留念。' : '俾個尋物提示';
      byId('discovery-hint').disabled=discovery.reached(album);
      if (discovery.reached(album)) byId('discovery-copy').textContent='十個小故事，十個印。呢個窗邊位留畀你。';
      byId('best-relaxed').textContent=best.relaxed ? '最佳 '+best.relaxed : '慢慢做，唔使趕';
      byId('best-rush').textContent=best.rush ? '最佳 '+best.rush : '180 秒速度小費';
      persist();
    }
    function award(id) {
      const next=discovery.award(album,id);
      if (next!==album) { album=next; updateAlbum(); }
    }
    function inspect(id) {
      const next=discovery.visit(album,id);
      if (next===album) return;
      album=next;
      byId('discovery-copy').textContent=stories[id-1];
      byId('discovery-announcement').textContent='新印章：'+actions.notes.find(n=>n.id===id).chinese+'。'+discovery.count(album)+' / 10';
      updateAlbum();
    }
    byId('discovery-hint').addEventListener('click',()=>{
      const missing=discovery.ids.find(id=>!discovery.has(album,id));
      if (missing) { byId('discovery-copy').textContent=clues[missing-1]; actions.showPins(); }
    });
    byId('explore-start').addEventListener('click',()=>{
      byId('discovery-hint').click();
      actions.focusScene();
    });

    function message(text,kind='neutral') {
      if (text===lastMessage) return;
      lastMessage=text;
      byId('shift-feedback').textContent=text;
      byId('shift-feedback').dataset.tone=kind;
    }
    function active() { return Boolean(state && state.phase!=='complete'); }
    function blocked() { return Boolean(state && (state.paused || suspended.size)); }
    function stopClock() {
      if (clock) window.cancelAnimationFrame(clock);
      clock=0; lastClock=null;
    }
    function startClock() {
      if (!clock && active() && state.phase==='playing' && !blocked() && !document.hidden) clock=window.requestAnimationFrame(tick);
    }
    function timeLabel() {
      if (!state) return '';
      if (state.mode==='relaxed') return '悠閒 · 冇限時';
      if (!state.remaining) return '加時 · 照樣出餐';
      const s=Math.ceil(state.remaining);
      return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
    }
    function renderTime() {
      const label=timeLabel();
      if (label!==lastClockLabel) { byId('shift-time').textContent=label; lastClockLabel=label; }
      byId('shift-time').dataset.urgent=String(Boolean(state?.mode==='rush' && state.remaining<=30));
    }
    function tick(now) {
      clock=0;
      if (!active() || blocked() || document.hidden) { lastClock=null; return; }
      if (lastClock!==null) state=shift.tick(state,Math.max(0,(now-lastClock)/1000));
      lastClock=now; renderTime(); startClock();
    }
    function renderShift() {
      panel.hidden=!state;
      byId('shift-start').disabled=byId('rush-start').disabled=active();
      byId('learn-start').disabled=active();
      byId('explore-start').disabled=active();
      byId('ticket-toggle').disabled=active();
      if (!state) { editors.forEach(editor=>editor.inert=false); return; }
      const customer=shift.current(state), complete=state.phase==='complete', paused=blocked();
      panel.dataset.phase=complete ? 'complete' : paused ? 'paused' : state.phase;
      byId('shift-customer').textContent=complete ? '收工喇，多謝晒！' : customer.name;
      byId('shift-number').textContent=String(state.customer+1).padStart(2,'0');
      byId('shift-order').textContent=complete ? '三位街坊食得開心，睇吓今更成績。' : customer.intro;
      byId('shift-payment').textContent=complete ? '' : '奶茶 $18 ＋ 西多士 $28 · '+customer.payment;
      byId('shift-score').textContent=String(state.score);
      byId('shift-combo').textContent=String(state.combo);
      renderTime();
      stationButtons.forEach((button,i)=>{
        const kind=['tea','toast','till'][i];
        button.textContent=(state.done[kind] ? '✓ ' : (i+1)+' ')+stationNames[kind];
        button.setAttribute('aria-pressed',String(state.done[kind]));
        button.disabled=complete || paused || state.done[kind];
      });
      editors.forEach(editor=>editor.inert=paused);
      byId('shift-pause').hidden=complete;
      byId('shift-pause').textContent=paused ? '繼續開更' : '暫停';
      byId('shift-pause').disabled=suspended.size>0;
      byId('shift-next').hidden=state.phase!=='customer-done';
      byId('shift-next').disabled=paused;
      byId('shift-next').textContent='招呼下一位 →';
      byId('shift-summary').hidden=!complete;
      byId('shift-replay').hidden=!complete;
      byId('shift-paused').hidden=!paused;
      if (complete) finish();
      if (active() && !paused) startClock(); else stopClock();
    }
    function finish() {
      stopClock();
      const result=shift.summary(state);
      byId('summary-stars').textContent='★'.repeat(result.stars)+'☆'.repeat(3-result.stars);
      byId('summary-stars').setAttribute('aria-label',result.stars+' 星，滿分 3 星');
      byId('summary-score').textContent=String(state.score);
      byId('summary-detail').textContent='準確率 '+result.accuracy+'% · 最高連續 '+state.bestCombo+' 項 · 小費 $'+state.tips;
      byId('summary-time').textContent=state.mode==='rush' ? '用咗 '+Math.ceil(state.elapsed)+' 秒 · 速度加分 '+state.timeBonus : '悠閒完成 · 想試手勢，可以挑戰 180 秒開更。';
      if (!finishSaved) {
        finishSaved=true;
        best[state.mode]=Math.max(best[state.mode],state.score);
        award('first-shift');
        if (!state.mistakes) award('perfect-shift');
        updateAlbum();
      }
    }
    function loadCustomer() {
      actions.prepare(shift.current(state));
      message('客單到！三個工位可以自由揀次序。');
      renderShift();
      openStation('tea');
    }
    function start(mode) {
      if (active()) return;
      tutorial=false; coach.hidden=true; finishSaved=false;
      state=shift.fresh(mode); lastClockLabel=''; stopClock();
      actions.closeCounter(); loadCustomer();
    }
    function leave() {
      stopClock(); state=null; actions.resetPractice(); renderShift();
      byId('shift-start').focus({preventScroll:true});
    }
    function openStation(kind) {
      if (blocked() || state?.phase==='complete') return;
      actions.station(kind);
    }
    byId('shift-start').addEventListener('click',()=>start('relaxed'));
    byId('rush-start').addEventListener('click',()=>start('rush'));
    byId('shift-replay').addEventListener('click',()=>start(state.mode));
    byId('shift-exit').addEventListener('click',leave);
    stationButtons.forEach((button,i)=>button.addEventListener('click',()=>openStation(['tea','toast','till'][i])));
    byId('shift-next').addEventListener('click',()=>{
      if (blocked()) return;
      const next=shift.next(state);
      if (next!==state) { state=next; stopClock(); loadCustomer(); }
    });
    byId('shift-pause').addEventListener('click',()=>{
      if (!active() || suspended.size) return;
      state=shift.pause(state,!state.paused); stopClock(); renderShift();
      if (state.paused) message('休息吓先。按「繼續開更」就接住做。');
      else message('繼續喇！未完成嘅工位仲喺度。');
    });
    function suspend(reason,value) {
      if (value) suspended.add(reason); else suspended.delete(reason);
      stopClock();
      if (state) renderShift();
    }
    document.addEventListener('visibilitychange',()=>suspend('hidden',document.hidden));
    window.addEventListener('blur',()=>suspend('blur',true));
    window.addEventListener('focus',()=>suspend('blur',false));

    function startTutorial() {
      if (active()) return;
      if (state) leave();
      tutorial=true; tutorialDone=false; coach.hidden=false;
      byId('coach-action').hidden=true;
      actions.practiceTea(); actions.station('tea');
      lesson(tea.fresh());
    }
    function lesson(order) {
      if (!tutorial || tutorialDone) return;
      const counts=tea.count(order), size=order.pours.length;
      byId('coach-step').textContent='新伙記實習 · 1 杯奶茶';
      let title,copy;
      if (counts.tea>3 || counts.milk>1) {
        title='唔啱比例？可以逐格收返。';
        copy='撳 Undo 撤回最後一格，調到 3 格茶 ＋ 1 格奶。唔使重新開局。';
      } else if (counts.tea<3 && size<4) {
        title='先沖茶底，落夠 3 格茶。';
        copy='撳下面 + Tea。依家 '+counts.tea+' 格茶、'+counts.milk+' 格奶；杯色同水位會跟住變。';
      } else if (counts.milk<1) {
        title='茶底夠喇，落 1 格奶。';
        copy='撳 + Milk，湊夠一杯四格。茶同奶比例先係客人要嘅口味。';
      } else {
        title='3 茶 ＋ 1 奶，啱晒！';
        copy='撳 Serve cup 出餐。完成呢杯，就可以試吓招呼三位街坊。';
      }
      byId('coach-title').textContent=title; byId('coach-copy').textContent=copy;
    }
    byId('learn-start').addEventListener('click',startTutorial);
    byId('coach-close').addEventListener('click',()=>{ tutorial=false; coach.hidden=true; });
    byId('coach-action').addEventListener('click',()=>start('relaxed'));
    function result(event) {
      if (event.kind==='tea' && event.success) {
        award('first-tea');
        if (tutorial) {
          tutorialDone=true;
          byId('coach-title').textContent='第一杯靚茶，出得！';
          byId('coach-copy').textContent='識沖茶喇！開更會加埋西多士同找續；每張客單都會列清楚要求。';
          byId('coach-action').hidden=false;
        }
      }
      if (!active() || blocked()) return;
      const previous=state;
      state=shift.report(state,event);
      if (state===previous) return;
      message(event.success ? stationNames[event.kind]+'完成！'+(state.phase==='complete' ? '三位街坊全部齊單，收工喇！' : state.phase==='customer-done' ? '呢位客人齊單喇。' : '睇吓下一個工位。') : '差少少，睇返張單再調整。今張單仍然可以完成。',event.success ? 'good' : 'retry');
      renderShift();
      if (state.phase==='customer-done') byId('shift-next').focus({preventScroll:true});
      else if (state.phase==='complete') byId('shift-replay').focus({preventScroll:true});
      else if (event.success) {
        const kind=shift.task(state);
        byId('shift-'+kind).focus({preventScroll:true});
      }
    }
    updateAlbum();
    return {inspect,result,lesson,suspend,active,award};
  }
  PocketPlaces.experience={mount};
})();

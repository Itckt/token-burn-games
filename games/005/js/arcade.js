(function (root) {
  'use strict';
  const C=root.CupChallenges, P=root.CupPacking, L=root.CupLesson, G=root.CupMeshes;
  const key='hk-cup-noodle.scores.v1';
  const byId=id=>document.getElementById(id);
  const write=(id,value)=>{ const el=byId(id); if(el.textContent!==value) el.textContent=value; };
  const initialDiameters=[80,92,84];

  function mount(specimen,{changed=()=>{},motionAllowed=()=>true}={}) {
    let kind='orders', visible=false, soundOn=false, audio=null;
    let orderIndex=0, diameter=initialDiameters[0], taper=1, attempts=0, hinted=false;
    let accepted=false, total=0, stars=0, completed=false, result, orderScene;
    let run=C.createRun(), phase='ready', elapsed=0, feedbackElapsed=0, paused=false;
    let routeMessage='五段路、三次機會。指針入到金色區嗰刻托穩杯麵。', lastGrade='';
    let best={orders:0,route:0}, storageOK=true;
    function mergeSaved(saved) {
      for(const [name,max] of [['orders',300],['route',600]]) {
        if(Number.isInteger(saved?.[name]) && saved[name]>=0 && saved[name]<=max) {
          best[name]=Math.max(best[name],saved[name]);
        }
      }
    }
    try {
      mergeSaved(JSON.parse(root.localStorage.getItem(key) || '{}'));
    } catch (_) { storageOK=false; }
    function save(name,score) {
      best[name]=Math.max(best[name],score);
      try {
        // Another open copy may have improved a different game since this
        // page loaded. Merge valid highs immediately before writing ours.
        // A corrupt old record can still be replaced with this run's scores.
        try { mergeSaved(JSON.parse(root.localStorage.getItem(key) || '{}')); } catch (_) {}
        root.localStorage.setItem(key,JSON.stringify(best)); storageOK=true;
      }
      catch (_) { storageOK=false; }
      saveNote();
    }
    function saveNote() {
      write('game-save-note',storageOK ? '最佳成績會留喺呢個瀏覽器。' : '呢個瀏覽器暫時儲存唔到成績；今次照樣可以玩。');
    }
    function tone(success) {
      if(!soundOn || !audio) return;
      try {
        const oscillator=audio.createOscillator(), gain=audio.createGain(), now=audio.currentTime;
        oscillator.type='sine'; oscillator.frequency.setValueAtTime(success ? 660 : 180,now);
        oscillator.frequency.exponentialRampToValueAtTime(success ? 990 : 110,now+0.12);
        gain.gain.setValueAtTime(0.055,now); gain.gain.exponentialRampToValueAtTime(0.001,now+0.18);
        oscillator.connect(gain); gain.connect(audio.destination);
        oscillator.onended=()=>{ oscillator.disconnect(); gain.disconnect(); };
        oscillator.start(now); oscillator.stop(now+0.19);
      } catch (_) { /* Sound is optional; scoring never depends on it. */ }
    }
    function soundLabels(unavailable=false) {
      write('sound-toggle',unavailable ? '聲音不可用' : soundOn ? '聲音：開' : '聲音：關');
      write('shift-sound',unavailable ? 'Audio unavailable' : soundOn ? 'Sound on' : 'Sound off');
      for(const id of ['sound-toggle','shift-sound']) byId(id).setAttribute('aria-pressed',String(soundOn));
    }
    function toggleSound() {
      let unavailable=false;
      if(soundOn) soundOn=false;
      else {
        try {
          const Audio=root.AudioContext || root.webkitAudioContext;
          if(!Audio) throw new Error('Audio unavailable');
          audio=audio || new Audio(); soundOn=true;
          const resumed=audio.resume();
          if(resumed && typeof resumed.catch==='function') resumed.catch(()=>{
            soundOn=false; soundLabels(true);
          });
          tone(true);
        } catch (_) { soundOn=false; unavailable=true; }
      }
      soundLabels(unavailable);
    }
    for(const id of ['sound-toggle','shift-sound']) byId(id).addEventListener('click',toggleSound);

    function orderFeedback(text,status='neutral') {
      write('order-feedback',text); byId('order-feedback').dataset.result=status;
    }
    function updateOrder() {
      const order=C.orders[orderIndex];
      result=C.evaluateOrder(specimen.profile,order,diameter,taper);
      const fit=result.fit;
      orderScene={...L.scene(0,specimen.profile),fit,bottom:fit.bottom,top:fit.top,yaw:0.16,pitch:0.29};
      write('order-progress','訂單 '+(orderIndex+1)+' / '+C.orders.length);
      write('order-score',total+' 分'); write('order-best','最佳 '+best.orders);
      write('order-location',order.location+' · '+order.customer);
      write('order-name',order.title); write('order-brief',order.brief);
      for(const [i,name,unit] of [[0,'pocket','mL'],[1,'room','mm']]) {
        const check=result.checks[i];
        write('order-'+name,check.actual.toFixed(1)+' '+unit);
        write('order-'+name+'-goal','目標 ≥ '+check.target+' '+unit);
        write(name+'-status',check.pass ? '✓ 達標' : '仲差 '+check.deficitLabel+' '+check.unit);
        byId('target-'+name).dataset.pass=String(check.pass);
      }
      byId('order-diameter').value=diameter;
      byId('order-diameter').setAttribute('aria-valuetext',diameter+' 毫米，杯底空隙 '+fit.gapMM.toFixed(1)+' 毫米');
      write('order-diameter-value',diameter+' mm');
      byId('order-taper').value=Math.round(taper*100);
      const degrees=(Math.atan(G.wallSlope*taper)*180/Math.PI).toFixed(1);
      write('order-taper-value',degrees+'°');
      byId('order-taper').setAttribute('aria-valuetext','離垂直 '+degrees+' 度');
      for(const id of ['order-diameter','order-taper','order-hint']) byId(id).disabled=accepted;
      byId('order-submit').hidden=accepted;
      byId('order-next').hidden=!accepted || completed;
      byId('order-hint').hidden=accepted;
      byId('order-stamp').hidden=!accepted;
      byId('order-summary').hidden=!completed;
      byId('order-restart').hidden=!completed;
      write('game-stage-copy','麵餅 '+diameter+' mm · 底部空隙 '+fit.gapMM.toFixed(1)+' mm');
    }
    function startOrders() {
      orderIndex=0; total=0; stars=0; completed=false;
      resetOrder();
    }
    function resetOrder() {
      diameter=initialDiameters[orderIndex]; taper=1; attempts=0; hinted=false; accepted=false;
      orderFeedback('拖拉麵餅直徑，令兩個目標一齊達標。唔使趕，呢度唔計時。');
      updateOrder(); changed(true);
    }
    for(const [id,set] of [
      ['order-diameter',value=>{ diameter=Math.max(72,Math.min(94,Math.round(value))); }],
      ['order-taper',value=>{ taper=Math.max(0,Math.min(1,value/100)); }]
    ]) byId(id).addEventListener('input',()=>{
      if(accepted) return;
      const value=Number(byId(id).value); if(!Number.isFinite(value)) return;
      set(value); updateOrder();
      orderFeedback(result.pass ? '兩項都達標喇！撳「交單驗收」就得。' :
        result.checks.filter(check=>!check.pass).map(check=>check.reason).join(' '),result.pass ? 'ready' : 'neutral');
      changed(false);
    });
    byId('order-submit').addEventListener('click',()=>{
      if(accepted || completed) return;
      updateOrder();
      if(!result.pass) {
        attempts++; tone(false);
        orderFeedback('未收得貨：'+result.checks.filter(check=>!check.pass).map(check=>check.reason).join(' ')+' 調好再交。','retry');
      } else {
        accepted=true;
        const points=Math.max(40,100-attempts*15-(hinted?10:0));
        const earned=points>=100 ? 3 : points>=70 ? 2 : 1;
        stars+=earned; total+=points; completed=orderIndex===C.orders.length-1;
        tone(true); orderFeedback('收貨！'+ '★'.repeat(earned)+' · 今單 +'+points+' 分。麵底有空位，麵頂亦留夠位置。','success');
        if(completed) {
          save('orders',total);
          write('order-summary-title','三單完成 · '+total+' 分');
          write('order-summary-copy','攞到 '+stars+' / 9 粒星。麵餅越闊坐得越高：底部空間增加，頂部空間就減少。');
        }
        updateOrder();
        (completed ? byId('order-restart') : byId('order-next')).focus();
      }
      changed(false);
    });
    byId('order-hint').addEventListener('click',()=>{
      if(accepted) return;
      hinted=true; orderFeedback(C.orders[orderIndex].hint+'（提示只扣呢單 10 分，可以繼續試。）');
    });
    byId('order-next').addEventListener('click',()=>{
      if(!accepted || completed) return;
      orderIndex++; resetOrder(); byId('order-diameter').focus();
    });
    byId('order-restart').addEventListener('click',()=>{ startOrders(); byId('order-diameter').focus(); });

    function renderRoute() {
      const settled=phase==='feedback' || phase==='done';
      const i=Math.max(0,Math.min(run.resolved-(settled?1:0),C.routes.length-1)), stop=C.routes[i];
      write('route-lives','機會 '+'♥'.repeat(run.hearts)+'♡'.repeat(3-run.hearts));
      write('route-score',run.score+' 分'); write('route-best','最佳 '+best.route);
      write('route-combo','連續穩住 ×'+run.combo);
      write('route-progress',phase==='done' ? '已跑 '+run.resolved+' / 5 段' : '路段 '+(i+1)+' / 5');
      write('route-location',stop.location+' · '+stop.title); write('route-event',stop.detail);
      byId('route-start').hidden=phase!=='ready' && phase!=='done';
      write('route-start',phase==='done' ? '再跑一次' : '開始路測');
      byId('route-action').hidden=phase==='ready' || phase==='done';
      byId('route-action').disabled=phase!=='running' || paused;
      byId('route-pause').hidden=phase==='ready' || phase==='done';
      write('route-pause',paused ? '繼續路測' : '暫停');
      byId('route-pause').setAttribute('aria-pressed',String(paused));
      write('route-feedback',paused ? '已暫停，進度同機會都保留。準備好就撳「繼續路測」。' : routeMessage);
      byId('route-feedback').dataset.result=paused ? 'neutral' : lastGrade;
      byId('route-summary').hidden=phase!=='done';
      write('game-stage-copy',paused ? '外賣路測已暫停' : '路測 '+(i+1)+'/5 · '+stop.location);
      if(phase==='done') {
        write('route-summary-title',run.won ? '安全送到！ '+run.score+' 分' : '休息一下，再出發。');
        write('route-summary-copy','完美 '+run.perfects+' 次 · 接穩 '+run.goods+' 次 · 最長連擊 '+run.bestCombo+'。'+
          (run.won ? '杯底留空，為輕微變形預留活動空間。' : '指針會來回一次，唔使一開始就撳。'));
      }
    }
    function startRoute() {
      run=C.createRun(); phase='running'; elapsed=0; feedbackElapsed=0; paused=false; lastGrade='';
      routeMessage='指針去到金色區，撳「托穩！」或者空白鍵。';
      byId('timing-cursor').style.left='0%'; renderRoute(); changed(true); byId('route-action').focus();
    }
    function settle(judgement) {
      if(phase!=='running' || paused) return;
      run=C.updateRun(run,judgement,run.resolved); phase='feedback'; feedbackElapsed=0; lastGrade=judgement.grade;
      const outcome=run.history[run.history.length-1];
      routeMessage=judgement.label+(outcome.points ? ' +'+outcome.points+' 分'+(outcome.bonus ? '，當中連擊 +'+outcome.bonus : '')+'。' : ' 剩低 '+run.hearts+' 次機會。');
      tone(judgement.grade!=='miss'); renderRoute(); changed(false);
    }
    function act() {
      if(kind!=='route' || !visible || phase!=='running' || paused) return false;
      settle(C.judgeTiming(C.phaseAt(elapsed).position)); return true;
    }
    function suspend() {
      if((phase==='running' || phase==='feedback') && !paused) {
        paused=true; renderRoute(); changed(false);
      }
    }
    byId('route-start').addEventListener('click',startRoute);
    byId('route-action').addEventListener('click',act);
    byId('route-pause').addEventListener('click',()=>{
      if(phase!=='running' && phase!=='feedback') return;
      paused=!paused; renderRoute(); changed(false);
      if(!paused && phase==='running') byId('route-action').focus();
    });
    function setKind(value) {
      const next=value==='route' ? 'route' : 'orders';
      if(next!==kind) suspend();
      kind=next;
      for(const name of ['orders','route']) {
        byId(name+'-game').hidden=name!==kind;
        byId('game-'+name).setAttribute('aria-pressed',String(name===kind));
      }
      write('game-title',kind==='orders' ? '茶記裝杯接單' : '外賣路測');
      write('game-intro',kind==='orders' ? '留得多空位，亦要放得落麵。調好直徑，交張靚單。' : '九龍塘出發，一路托穩杯麵，送到荃灣街坊手上。');
      if(kind==='orders') updateOrder(); else renderRoute();
      changed(true);
    }
    byId('game-orders').addEventListener('click',()=>setKind('orders'));
    byId('game-route').addEventListener('click',()=>setKind('route'));
    byId('order-to-route').addEventListener('click',()=>{
      setKind('route');
      const control=phase==='ready' || phase==='done' ? 'route-start' :
        paused || phase==='feedback' ? 'route-pause' : 'route-action';
      byId(control).focus();
    });
    function tick(seconds) {
      if(!visible || kind!=='route' || paused || !Number.isFinite(seconds) || seconds<=0) return;
      if(phase==='running') {
        elapsed+=seconds*1000;
        const p=C.phaseAt(elapsed);
        byId('timing-cursor').style.left=(p.position*100).toFixed(2)+'%';
        if(p.expired) settle(C.judgeTiming(NaN));
      } else if(phase==='feedback') {
        feedbackElapsed+=seconds;
        if(feedbackElapsed>=0.85) {
          if(run.finished) {
            phase='done'; save('route',run.score);
            routeMessage=run.won ? '成功跑完五段路！可以再挑戰最高 600 分。' : '三次機會用完；重跑會由第一段開始。';
          } else {
            phase='running'; elapsed=0; lastGrade=''; routeMessage='下一段！睇準中間金色區先托穩。';
            byId('timing-cursor').style.left='0%';
          }
          renderRoute();
          if(phase==='done') byId('route-start').focus();
        }
      }
    }
    function scene() {
      if(kind==='orders') return orderScene;
      const s=L.scene(17,specimen.profile);
      if(motionAllowed() && phase==='feedback') {
        const strength=lastGrade==='miss' ? 0.72 : lastGrade==='good' ? 0.25 : 0.1;
        s.bump=Math.sin(feedbackElapsed*32)*Math.exp(-feedbackElapsed*6)*strength;
        s.baseFlex=Math.abs(s.bump)*0.12;
      }
      s.yaw=0.10; s.pitch=0.28; return s;
    }
    updateOrder(); renderRoute(); saveNote();
    return {
      open(value) { if(value) setKind(value); else if(kind==='orders') updateOrder(); else renderRoute(); },
      setVisible(on) { visible=!!on; if(!visible) suspend(); },
      act,suspend,tick,tone,
      get kind() { return kind; }, get scene() { return scene(); },
      get worldState() {
        if(kind==='orders') return {kind,districtIndex:[0,2,4][orderIndex],progress:1,playing:false};
        const settled=phase==='feedback' || phase==='done';
        const districtIndex=Math.max(0,Math.min(run.resolved-(settled?1:0),4));
        const start=C.phaseAt(elapsed).progress;
        const progress=phase==='done' ? 1 : phase==='feedback' ? start+(1-start)*Math.min(1,feedbackElapsed/0.85) : start;
        return {kind,districtIndex,progress,playing:!paused && (phase==='running' || phase==='feedback')};
      },
      get needsFrame() { return visible && kind==='route' && !paused && (phase==='running' || phase==='feedback'); }
    };
  }
  root.CupArcade={mount};
})(globalThis);

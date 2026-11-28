(function () {
  'use strict';
  const { railRun:R, railDiorama:D, geography:G, hkEnvironment:E } = Nightline;
  const { byId, write, element } = Nightline.dom;
  const { shifts } = R;
  const KEY = 'nightline.signal-run.v1';
  function clock(seconds, precise=false) {
    const tenths=Math.round(seconds*10), whole=precise ? Math.floor(tenths/10) : Math.floor(seconds);
    return Math.floor(whole/60)+':'+String(whole%60).padStart(2,'0')+(precise ? '.'+tenths%10 : '');
  }
  const signed = m => (m >= 0 ? '+' : '−') + Math.abs(m).toFixed(1) + ' m';

  const stationName = station => station.chinese.replace(/站$/,'');
  function timeOfDay(minute, elapsed=0) {
    const seconds=Math.floor(minute*60 + Math.round(elapsed*60)/60);
    return E.timeLabel(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  }

  function bind(actions) {
    const dialog=byId('rail-dialog'), canvas=byId('rail-canvas'), shiftSelect=byId('rail-shift');
    const handles=['power','coast','brake'], again=byId('rail-again');
    let opener=byId('rail-open'), lastEast='dusk';
    let run=R.create(), env=null, map=null, frame=null, previous=null, hudTime=0;
    let course=shifts[run.shift].course;
    let overview=true, loading=false, lost=false, failed=false, prepareFrame=null, flashUntil=0;
    const rows=[], pins=[], best={}, sessions=new Map();
    function readBest() {
      try {
        const raw=window.localStorage.getItem(KEY);
        if (!raw || raw.length>1024) return;
        const records=JSON.parse(raw);
        for (const id of Object.keys(shifts)) {
          const time=records?.[id];
          if (Number.isFinite(time) && time>0 && (!best[id] || time<best[id])) best[id]=time;
        }
      } catch { /* Session scores work when local file storage is unavailable. */ }
    }
    readBest();
    for (const title of [...course.gates.map(g => g.chinese),'樂富站停車位']) {
      const row=element('li',''), mark=element('i','','·'), name=element('b','',title), reading=element('small','');
      mark.setAttribute('aria-hidden','true');
      row.append(mark,name,reading); byId('rail-checklist').append(row); rows.push({row,mark,name,reading});
    }
    function feedback(value) { write('rail-feedback',value); }
    function weather() {
      const shift=shifts[run.shift];
      env=E.sample(shift.preset,shift.minute+Math.floor(run.elapsed)/60);
      write('rail-light',env.date+' · '+(course.westbound ? timeOfDay(shift.minute,run.elapsed) : env.timeLabel)+' HKT · '+
        (course.westbound ? '晨曦' : env.rain ? '模擬雨夜' : '黃昏'));
    }
    function overviewLabel() {
      byId('rail-view').setAttribute('aria-pressed',String(overview));
      write('rail-view',overview ? '切換跟車' : '睇全線圖');
    }
    function cue() {
      const {gate,band,left,brakeIn}=R.target(run), kmh=run.speed*3.6, shift=shifts[run.shift];
      if (run.practice && run.phase==='ready') return '由 36 km/h 開始。按 C 滑行，藍色預測針入綠格時按 Space 煞停。';
      if (run.phase==='ready') return '按 W 或動力掣開出，去到 '+Math.round((band[0]+band[1])/2)+' km/h 按 C 滑行。';
      if (run.phase==='paused') return '行車同計時已暫停。按 P 繼續。';
      if (run.phase==='finished') return run.stop.passed ? '已停定 · 停位偏差 '+signed(run.stop.error) :
        '越過停車範圍 · 過線時 '+run.stop.kmh.toFixed(1)+' km/h';
      if (!gate) {
        if (run.speed===0) return '未到停車範圍。按 W 輕推，再按 Space 煞停。';
        if (brakeIn > shift.tolerance*0.55) return '照而家車速，再行 '+Math.ceil(brakeIn)+' m 開始煞車。';
        if (run.handle==='brake') return '煞車中 · 預計停位 '+signed(-brakeIn);
        return '而家按 Space 煞停，目標 ±'+shift.tolerance+' m。';
      }
      const mid=(band[0]+band[1])/2;
      if (course.westbound && run.checks.length===1 && left>128 && brakeIn>24) {
        return kmh<68 ? '兩閘之間按 W 提速。白點係你，金色菱形係班次進度。' :
          '窩打老道前要收慢 · 仲有 '+Math.round(brakeIn)+' m 煞車，過閘目標 '+mid+' km/h。';
      }
      if (kmh > band[1] && brakeIn <= 22) return '按 Space 減速到 '+mid+' km/h，再按 C 滑行過閘。';
      if (kmh > band[1]) return '前面要收慢 · 煞車點仲有 '+Math.max(0,Math.round(brakeIn))+' m。';
      if (kmh < band[0]) return '用 W 加速到 '+mid+' km/h，按 C 滑行。';
      if (run.handle==='brake' || run.handle==='power') return '車速入咗綠帶，按 C 滑行過閘。';
      return left < 45 ? '就到速度閘 · 保持喺綠帶。' : '滑行中 · 留意綠帶，近下限可再畀動力。';
    }
    function instruments() {
      const shift=shifts[run.shift], target=R.target(run), done=run.phase==='finished';
      const kmh=run.speed*3.6;
      write('rail-speed',String(Math.round(kmh)).padStart(2,'0'));
      const destination=stationName(course.to);
      write('rail-next',done ? destination+' · 到站記錄' : target.gate ? target.gate.chinese+' · '+target.band.join('–')+' km/h' : destination+' · 停入 ±'+shift.tolerance+' m');
      write('rail-distance',done ? signed(run.stop.error) : Math.round(Math.abs(target.left))+' m'+(target.left<0 ? ' 過標' : ''));
      write('rail-hint',cue());
      byId('rail-velocity-range').style.left=(target.band[0]/72*100)+'%';
      byId('rail-velocity-range').style.width=((target.band[1]-target.band[0])/72*100)+'%';
      byId('rail-velocity-needle').style.left=(kmh/72*100)+'%';
      byId('rail-band').hidden=!target.gate;
      byId('rail-landing').hidden=Boolean(target.gate);
      if (!target.gate) {
        const error=done ? run.stop.error : R.landing(run).error;
        const pointer=Math.min(100,Math.max(0,50+error/shift.tolerance*12.5));
        byId('rail-stop-needle').style.left=pointer+'%';
        byId('rail-landing').classList.toggle('aligned',Math.abs(error)<=shift.tolerance);
        write('rail-stop-reading',(done ? '實際 ' : '而家煞車 ')+signed(error));
      }
      const progress=Math.min(100,Math.max(0,run.metres/course.length*100));
      byId('rail-strip-fill').style.width=progress+'%'; byId('rail-train-dot').style.left=progress+'%';
      byId('rail-strip').setAttribute('aria-valuenow',String(Math.round(progress)));
      const transfer=R.connection(run);
      if (transfer) {
        byId('rail-pace-dot').style.left=transfer.paceMetres/course.length*100+'%';
        const left = transfer.remaining;
        byId('rail-connection').dataset.status=transfer.status;
        write('rail-countdown',(left<0 ? '−' : '')+clock(Math.ceil(Math.abs(left))));
        const label={made:'趕上接駁 · Connection made',missed:'未能接駁 · Missed connection',
          late:'已過限時，請繼續停站。',open:'到站限時 '+timeOfDay(shift.dueMinute)+' HKT'};
        write('rail-deadline',label[transfer.status]);
      }
      write('rail-time',clock(run.elapsed,done));
      byId('rail-flash').hidden=run.phase!=='running' || run.elapsed>=flashUntil;
    }
    function renderHUD() {
      instruments();
      const shift=shifts[run.shift], done=run.phase==='finished', ready=run.phase==='ready';
      const paused=run.phase==='paused', running=run.phase==='running', unavailable=!map || lost || failed;
      const transfer=R.connection(run), destination=stationName(course.to);
      dialog.dataset.service=run.shift;
      write('rail-service-name',run.practice ? 'BRAKING PRACTICE' : course.westbound ? 'FIRST LIGHT' : 'SIGNAL RUN');
      write('rail-title',stationName(course.from)+' → '+destination);
      write('rail-heading-en',course.from.name.replace(' Station','')+' to '+course.to.name.replace(' Station',''));
      write('rail-strip-from',stationName(course.from)); write('rail-strip-to',destination);
      for (const [i,id] of ['rail-tick-first','rail-tick-second'].entries()) {
        const tick=byId(id), gate=course.gates[i];
        tick.style.left=(gate.metres/course.length*100)+'%'; tick.title=gate.chinese+' · '+gate.name;
        tick.dataset.status=run.checks[i] ? (run.checks[i].passed ? 'passed' : 'missed') : 'upcoming';
      }
      write('rail-marks',R.marks(run)+(run.practice ? ' / 1' : ' / 3'));
      byId('rail-record').hidden=Boolean(run.practice); byId('rail-connection').hidden=!transfer;
      byId('rail-pace-dot').hidden=!transfer; byId('rail-pace-key').hidden=!transfer;
      write('rail-best-label',transfer ? '準時三印最佳' : '本班三印最佳');
      write('rail-best',best[run.shift] ? clock(best[run.shift],true) : '—');
      let ticketTitle=done ? (R.marks(run)===3 ? '三格齊印！' : destination+(run.stop.passed ? '，到站。' : '，越位。')) : '三格行車票';
      if (transfer) ticketTitle=done ? (transfer.status==='made' ? '趕上晨光接駁！' : '錯過晨光接駁') : '晨光接駁票';
      if (run.practice) ticketTitle=done ? (run.stop.passed ? '停位達標！' : '越過停車位') : '單練停站';
      write('rail-ticket-title',ticketTitle);
      const briefs={dusk:'兩個街口各驗一次車速，最後停入 ±8 m。每達標一次，車票蓋一個印。',
        rain:'雨夜煞車距離較長。兩個速度閘各收窄至 6 km/h，最後停入 ±3 m。',
        dawn:'九龍塘有乘客轉東鐵。07:05 日出或之前停入 ±5 m 就接駁成功；通過兩個速度閘可儲齊三個印。'};
      write('rail-brief',run.practice ? '最後 70 m，入站速度 36 km/h。停入金色停車標前後 '+shift.tolerance+' m。' : briefs[run.shift]);
      write('rail-brief-en',run.practice ? 'Press C to roll. Brake when the blue pointer reaches the green band.' :
        course.westbound ? 'Reach Kowloon Tong by 07:05. Earn both speed punches for a perfect transfer.' :
        'Match both speed bands, then stop on the mark at Lok Fu.');
      rows.forEach(({row,mark,name,reading},i) => {
        const result=i<2 ? run.checks[i] : run.stop;
        row.hidden=Boolean(run.practice && i<2);
        name.textContent=i<2 ? course.gates[i].chinese : course.to.chinese+'停車位';
        row.className=result ? (result.passed ? 'passed' : 'missed') : '';
        mark.textContent=result ? (result.passed ? '✓' : '×') : String(run.practice ? 1 : i+1);
        const goal=i<2 ? shift.bands[i].join('–')+' km/h' : '±'+shift.tolerance+' m';
        const actual=result && (i<2 ? result.kmh.toFixed(1)+' km/h' : signed(result.error));
        let caption=result ? (result.passed ? '達標 ' : '錯過 ')+actual+' / '+goal : goal;
        if (transfer && i<2) caption+=' · '+(result ? clock(result.seconds,true)+' / ' : '')+clock(shift.gateSeconds[i]);
        reading.textContent=caption;
      });
      for (const id of handles) {
        const button=byId('rail-'+id);
        button.disabled=unavailable || done || paused || (ready && !run.practice && id!=='power');
        button.setAttribute('aria-pressed',String(running && id===run.handle));
      }
      shiftSelect.disabled=running || paused; shiftSelect.value=run.shift;
      const resultTitle=run.practice || transfer ? ticketTitle : R.marks(run)===3 ? '三格齊印' : run.stop?.passed ? '樂富，到站' : '越過停車位';
      again.hidden=unavailable || !(done || paused); byId('rail-view').disabled=unavailable;
      write('rail-again',run.practice ? '再練停站 ↻' : '再開一程 ↻');
      byId('rail-drill').hidden=unavailable || running || (paused && !run.practice);
      write('rail-drill',run.practice ? '返回完整班次 · Full service' : '單練停站 · Braking practice');
      byId('rail-pause').disabled=unavailable || (!running && !paused);
      byId('rail-pause').setAttribute('aria-pressed',String(paused));
      write('rail-pause-label',paused ? '繼續' : '暫停');
      byId('rail-curtain').hidden=!(loading || unavailable || paused || done);
      byId('rail-curtain').classList.toggle('receipt',done && !unavailable);
      write('rail-curtain-title',lost ? '圖像連線中斷' : failed ? '未能顯示 WebGL 模型' : loading || !map ? '準備街區模型…' : done ? resultTitle : '行車暫停');
      write('rail-curtain-text',lost ? '進度已保留，圖像恢復後可以繼續。' : failed ? '請啟用 WebGL 後重新打開，或返回駕駛室。' :
        done ? (run.practice ? '停位 ' : R.marks(run)+' / 3 印 · '+clock(run.elapsed,true)+' · ')+signed(run.stop.error) :
          paused ? '列車留喺原位，車票同計時會繼續。' : '');
      byId('rail-resume').hidden=!paused || unavailable;
      overviewLabel();
    }
    function makePins() {
      pins.length=0; byId('rail-pins').textContent='';
      function pin(label,position,kind) {
        const el=element('span','rail-map-pin '+kind,label); el.hidden=true;
        byId('rail-pins').append(el); pins.push({el,position,kind});
      }
      for (const [m,station] of [[course.length,course.to],[0,course.from]]) {
        pin(stationName(station)+' · '+station.name.replace(' Station',''),D.railPoint(m,0,6,course),'station');
      }
      course.gates.forEach(g => pin(g.chinese,D.railPoint(g.metres,0,12,course),'street'));
      for (const poi of map.scene.pois) pin(poi.id==='hkbu-wys' ? '浸大 · WYS' : poi.chinese,poi.position,'landmark');
    }
    function placePins(camera) {
      const occupied=[], w=canvas.clientWidth, h=canvas.clientHeight;
      if (!w || !h) return;
      const projection=Nightline.hkScene.matrices(camera,w/h).viewProjection;
      for (const item of pins) {
        const p=Nightline.hkScene.projectPoint(camera,item.position,w,h,projection);
        const half=item.kind==='station' ? 60 : 41;
        const leftEdge=p.x<half, rightEdge=p.x>w-half;
        item.el.classList.toggle('at-left',leftEdge); item.el.classList.toggle('at-right',rightEdge);
        const x=leftEdge ? p.x+half-6 : rightEdge ? p.x-half+6 : p.x;
        const y=item.kind==='street' ? p.y+20 : p.y-19;
        let visible=p.visible && p.x>7 && p.x<w-7 && y>49 && y<h-35;
        if (visible && occupied.some(q => Math.abs(q.x-x)<q.half+half && Math.abs(q.y-y)<25)) visible=false;
        item.el.hidden=!visible;
        if (visible) {
          occupied.push({x,y,half}); item.el.style.left=p.x.toFixed(1)+'px'; item.el.style.top=p.y.toFixed(1)+'px';
        }
      }
    }
    function measuredCheck() {
      const i=run.checks.length-1, check=run.checks[i], band=shifts[run.shift].bands[i];
      const note=check.passed ? '收到一個印' : check.kmh<band[0] ? '低過下限，下次遲啲收油' : '高過上限，下次早啲減速';
      feedback(course.gates[i].chinese+' · '+check.kmh.toFixed(1)+' km/h，'+note+'。');
      const flash=byId('rail-flash'); flash.textContent=(check.passed ? '✓ 達標' : '× 錯過')+' · '+course.gates[i].chinese+' · '+check.kmh.toFixed(1)+' km/h';
      flash.classList.toggle('missed',!check.passed); flashUntil=run.elapsed+3.2;
      actions.chime(check.passed ? 'pass' : 'miss');
    }
    function finish() {
      if (run.practice) {
        feedback(run.stop.passed ? '停定喇 · 偏差 '+signed(run.stop.error)+'。可以重練，或者返完整班次。' :
          '越過金色停車標。下次等藍針接近綠格時按 Space。');
        actions.chime(run.stop.passed ? 'pass' : 'miss');
        return;
      }
      const transfer=R.connection(run), perfect=R.marks(run)===3 && (!transfer || transfer.status==='made');
      let message=perfect ? '兩閘同停站全部達標。' : run.stop.passed ? '停站印已收到。車票記低咗兩個街口嘅實際速度。' :
        '已越過停位範圍。下次望住剩餘煞車距離，提早按 Space。';
      const time=Math.round(run.elapsed*10)/10;
      if (transfer && run.stop.passed) {
        message=transfer.status==='made' ? '乘客趕得切接駁，餘下 '+Math.max(0,transfer.remaining).toFixed(1)+' 秒。' :
          '停位達標，遲咗 '+Math.abs(transfer.remaining).toFixed(1)+' 秒。下次過聯合道後可以加速，再喺窩打老道前收慢。';
      }
      readBest();
      if (perfect && (!best[run.shift] || time<best[run.shift])) {
        best[run.shift]=time; message+=' 呢班新最佳！';
        try { window.localStorage.setItem(KEY,JSON.stringify(best)); } catch { /* Retain the session best. */ }
      }
      feedback(message); actions.chime(perfect ? 'finish' : run.stop.passed ? 'pass' : 'miss');
    }
    function draw(now) {
      frame=null;
      if (!dialog.open || document.hidden || !map) return;
      const before=run.checks.length, phase=run.phase, second=Math.floor(run.elapsed);
      R.advance(run,previous===null ? 0 : (now-previous)/1000); previous=now;
      if (Math.floor(run.elapsed)!==second) weather();
      if (run.checks.length>before) measuredCheck();
      if (phase!=='finished' && run.phase==='finished') finish();
      const camera=D.camera(run.metres,overview,canvas.clientWidth/Math.max(1,canvas.clientHeight),course);
      const state=check=>check ? (check.passed ? 1 : -1) : 0;
      let landing=null, aligned=false;
      if ((run.practice || run.checks.length===course.gates.length) && !run.stop) {
        const forecast=R.landing(run), mark=course.at(forecast.metres);
        landing=[mark.x,mark.z,mark.dx,mark.dz]; aligned=forecast.within;
      }
      map.render(camera,{...env,time:run.elapsed,train:R.carPose(course,run.metres),rear:R.carPose(course,run.metres-19),
        traffic:R.opposingTrain(run),westbound:course.westbound,landing,aligned,
        checks:[state(run.checks[0]),state(run.checks[1]),state(run.stop)]});
      placePins(camera);
      if (run.phase!==phase || before!==run.checks.length || run.phase!=='running') {
        renderHUD(); hudTime=now;
      } else if (now-hudTime>=80) { instruments(); hudTime=now; }
      if (run.phase==='running') queue(); else previous=null;
    }
    function queue() {
      if (dialog.open && map && !document.hidden && frame===null) frame=requestAnimationFrame(draw);
    }
    function cancelFrames() {
      if (frame!==null) cancelAnimationFrame(frame);
      if (prepareFrame!==null) cancelAnimationFrame(prepareFrame);
      previous=null; frame=null; prepareFrame=null; loading=false;
    }
    function prepare() {
      if (map || lost || prepareFrame!==null || document.hidden || !dialog.open) return;
      loading=true; failed=false; renderHUD();
      prepareFrame=requestAnimationFrame(() => {
        prepareFrame=requestAnimationFrame(() => {
          prepareFrame=null;
          if (document.hidden || !dialog.open || lost) return;
          try { map=D.createRenderer(canvas,G); makePins(); }
          catch { map?.dispose(); map=null; failed=true; }
          loading=false; renderHUD(); queue();
        });
      });
    }
    function newRun(shift, practice=false, restore=false) {
      const key=run.shift+(run.practice ? '-practice' : '');
      sessions.set(key,{run,overview,flashUntil,note:byId('rail-feedback').textContent});
      const saved=restore && sessions.get(shift+(practice ? '-practice' : ''));
      const nextCourse=shifts[shift].course, changedCourse=nextCourse!==course;
      run=saved ? saved.run : practice ? R.approach(shift) : R.create(shift);
      course=nextCourse; if (!course.westbound) lastEast=shift;
      previous=null; overview=saved ? saved.overview : !practice; flashUntil=saved ? saved.flashUntil : 0;
      if (changedCourse && map) makePins();
      weather();
      feedback(saved ? saved.note : practice ? '呢程只練停車，每次由同一位置試。按 C 或滑行掣開始。' :
        course.westbound ? '07:03:30 喺樂富開出。用 W 加速，約 38 km/h 按 C。' : '按一次揀定手柄。W 加速，C 滑行，Space 煞車。');
      renderHUD(); queue();
    }
    function takeHandle(id) {
      if (!dialog.open || !map || document.hidden) return;
      const wasReady=run.phase==='ready';
      R.drive(run,id);
      if (wasReady && run.phase==='running') {
        overview=false;
        feedback(run.practice ? '軌上藍色箭嘴係而家煞車嘅預計停位。對準金色停車標。' :
          stationName(course.from)+'開出。第一個速度閘喺'+course.gates[0].chinese+'。');
      }
      renderHUD(); queue();
    }
    function togglePause() {
      if (!map || document.hidden || !dialog.open) return;
      R.pause(run); previous=null; renderHUD(); queue();
    }
    function suspendRun() {
      if (run.phase==='running') R.pause(run);
      cancelFrames(); renderHUD();
    }
    function open(button, westbound) {
      if (dialog.open) return;
      opener=button; readBest();
      if (westbound!==course.westbound) newRun(westbound ? 'dawn' : lastEast,false,true);
      dialog.showModal(); actions.suspend(); prepare(); renderHUD(); queue(); canvas.focus({preventScroll:true});
    }
    function dismiss() { if (dialog.open) dialog.close(); }
    for (const [id,westbound] of [['rail-open',false],['rail-dawn-open',true]]) {
      const button=byId(id);
      button.addEventListener('click',() => open(button,westbound));
    }
    byId('rail-close').addEventListener('click',dismiss);
    dialog.addEventListener('close',() => { suspendRun(); opener.focus({preventScroll:true}); actions.resume(); });
    for (const id of handles) byId('rail-'+id).addEventListener('click',() => {
      takeHandle(id); canvas.focus({preventScroll:true});
    });
    byId('rail-pause').addEventListener('click',() => { togglePause(); canvas.focus({preventScroll:true}); });
    byId('rail-resume').addEventListener('click',() => { togglePause(); canvas.focus({preventScroll:true}); });
    byId('rail-view').addEventListener('click',() => { overview=!overview; overviewLabel(); queue(); canvas.focus({preventScroll:true}); });
    again.addEventListener('click',() => { newRun(run.shift,Boolean(run.practice)); canvas.focus({preventScroll:true}); });
    byId('rail-drill').addEventListener('click',() => {
      if (!map || !dialog.open || run.phase==='running' || (run.phase==='paused' && !run.practice)) return;
      newRun(run.shift,!run.practice,Boolean(run.practice)); canvas.focus({preventScroll:true});
    });
    shiftSelect.addEventListener('change',() => {
      if (['ready','finished'].includes(run.phase) && Object.hasOwn(shifts,shiftSelect.value)) newRun(shiftSelect.value);
      else shiftSelect.value=run.shift;
    });
    window.addEventListener('keydown',e => {
      if (!dialog.open || e.defaultPrevented || document.hidden || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      if (e.target.closest?.('select') || e.target.closest?.('input') || e.target.isContentEditable) return;
      if (e.code==='Space' && e.target.closest?.('button')) return;
      const handle={KeyW:'power',ArrowUp:'power',KeyC:'coast',Space:'brake',ArrowDown:'brake'}[e.code];
      if (!handle && e.code!=='KeyP') return;
      e.preventDefault(); if (e.repeat) return;
      if (handle) { takeHandle(handle); canvas.focus({preventScroll:true}); } else togglePause();
    });
    document.addEventListener('visibilitychange',() => {
      if (!dialog.open) return;
      if (document.hidden) suspendRun(); else { prepare(); queue(); }
    });
    window.addEventListener('blur',() => { if (dialog.open && run.phase==='running') suspendRun(); });
    window.addEventListener('resize',queue);
    if (window.ResizeObserver) new ResizeObserver(queue).observe(canvas);
    canvas.addEventListener('webglcontextlost',e => {
      e.preventDefault(); lost=true; map=null; suspendRun();
      for (const {el} of pins) el.hidden=true;
    });
    canvas.addEventListener('webglcontextrestored',() => { lost=false; prepare(); });
    Nightline.railPrint.draw(byId('rail-print'));
    write('rail-print-length',(R.west.length/1000).toFixed(2)+' km');
    weather(); feedback('按一次揀定手柄。W 加速，C 滑行，Space 煞車。'); renderHUD();
    return { modalOpen:() => dialog.open, dismiss };
  }
  Nightline.railDesk={bind};
})();

(function (root) {
  'use strict';
  const game=root.LastOrders, scene=root.VanScene;
  const byId=id=>document.getElementById(id);
  const write=(id,text)=>{const el=byId(id);if(el.textContent!==text) el.textContent=text;};
  const titleCase=text=>text.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
  const score=n=>String(n).padStart(3,'0');
  const live=run=>run.phase==='driving' || run.phase==='braking';
  const ended=run=>run.phase==='failed' || run.phase==='complete';
  const now=()=>root.performance?.now();
  const svgNS='http://www.w3.org/2000/svg';
  function svg(tag,attrs,text) {
    const el=document.createElementNS(svgNS,tag);
    for (const [name,value] of Object.entries(attrs)) el.setAttribute(name,value);
    if (text!==undefined) el.textContent=text;
    return el;
  }
  // On a retry the van coasts at the same speed and uses the same braking
  // distance. Moving the tap by one second shifts the stop by v metres.
  function retryTip(error,cruiseSpeed) {
    return 'For the centre, brake about '+(Math.abs(error)/cruiseSpeed).toFixed(1)+' s '+
      (error<0?'later':'earlier')+' than your last tap.';
  }
  function streetPlan(map) {
    let lastKey='',van,pin;
    function build(course,half) {
      const lines=scene.streetSegments(course), ring=course.landmark.outline.slice(0,-1).map(course.local);
      const coord=course.local(course.landmark.coord);
      const x0=Math.min(-course.approach-16,...ring.map(p=>p[0]-6)),x1=Math.max(45,...ring.map(p=>p[0]+6));
      const z0=Math.min(-36,coord[1]-16,...ring.map(p=>p[1]-5));
      const z1=Math.max(22,...ring.map(p=>p[1]+6));
      map.setAttribute('viewBox',[x0,z0,x1-x0,z1-z0].join(' '));
      map.setAttribute('aria-label',course.street.nameZH+' · '+titleCase(course.street.nameEN)+', plan of the approach to '+course.landmark.nameEN);
      const roads=svg('g',{fill:'none','stroke-linecap':'round'});
      for (const s of lines) roads.append(svg('path',{d:'M'+s.a.join(' ')+' L'+s.c.join(' '),stroke:s.main?'#597269':'#38554f','stroke-width':2*s.half}));
      const layers=[roads];
      if (ring.length) layers.push(svg('polygon',{points:ring.map(p=>p.join(',')).join(' '),fill:'#72978a',stroke:'#b8d0ab','stroke-width':0.55}));
      layers.push(svg('text',{x:coord[0],y:coord[1]-2,'text-anchor':'middle',class:'plan-site'},course.landmark.name));
      const path=[];
      for (let m=0;m<=course.approach;m+=1) {const p=course.pose(m);path.push([p.x,p.z]);}
      layers.push(svg('polyline',{points:path.map(p=>p.join(',')).join(' '),fill:'none',stroke:'#d1b786','stroke-width':0.5,'stroke-dasharray':'1.2 1'}));
      const edge=(d,offset)=>{const p=course.pose(course.approach+d,-game.laneM+offset);return [p.x,p.z];};
      const left=[],right=[];
      for (let d=-half;d<half;d+=1) {left.push(edge(d,-1.8));right.push(edge(d,1.8));}
      const zone=[...left,edge(half,-1.8),edge(half,1.8),...right.reverse()];
      layers.push(svg('polygon',{points:zone.map(p=>p.join(',')).join(' '),fill:'#42765e',stroke:'#dfebbc','stroke-width':0.55}));
      for (let d=-half+1;d<half;d+=2) layers.push(svg('path',{d:'M'+edge(d,-1.65).join(' ')+' L'+edge(d,1.65).join(' '),stroke:'#a4c598','stroke-width':0.35}));
      pin=svg('path',{d:'M0 -3.4 l1.5 2 -1.5 2 -1.5 -2 Z',fill:'#ffd16a',stroke:'#392e23','stroke-width':0.32});
      van=svg('g',{});
      van.append(svg('rect',{x:-2.5,y:-1.13,width:5,height:2.26,rx:0.45,fill:'#eb7043',stroke:'#fff1d1','stroke-width':0.24}),
        svg('rect',{x:1,y:-0.93,width:0.7,height:1.86,fill:'#28494c'}),svg('circle',{cx:-0.75,cy:0,r:0.70,fill:'#ffebba'}));
      const scaleX=x0+5,scaleY=z1-10;
      const north=svg('g',{transform:'translate('+(x1-12)+' '+scaleY+')'});
      north.append(svg('path',{d:'M0 2 v-6 m-1.3 1.8 L0 -4 l1.3 1.8',stroke:'#e8dcbc','stroke-width':0.45,fill:'none',
        transform:'rotate('+(Math.atan2(course.north[0],-course.north[1])*180/Math.PI)+')'}),
        svg('text',{x:4,y:1,class:'plan-scale'},'N'));
      layers.push(svg('path',{d:'M'+scaleX+' '+scaleY+' v1 h20 v-1',stroke:'#e8dcbc','stroke-width':0.45,fill:'none'}),
        svg('text',{x:scaleX,y:scaleY+5,class:'plan-scale'},'20 m'),north,pin,van);
      map.replaceChildren(...layers);
    }
    function move(el,p) {
      el.setAttribute('transform','translate('+p.x.toFixed(3)+' '+p.z.toFixed(3)+') rotate('+(-p.yaw*180/Math.PI).toFixed(2)+')');
    }
    return function draw(run) {
      const c=game.courses[run.index],s=game.settings(run.index,run.pace),key=run.index+'/'+run.pace;
      if (lastKey!==key) {build(c,s.halfBay);lastKey=key;}
      const metres=run.phase==='ready' ? s.target-3.8 : run.distance;
      move(van,c.pose(metres));
      pin.setAttribute('visibility',live(run)?'visible':'hidden');
      if (live(run)) move(pin,c.pose(metres+game.stoppingDistance(run.speed,s.brake)));
    };
  }
  function mount({motion,onEngage,tone}) {
    const panel=byId('last-orders'), action=byId('shift-action'), pause=byId('shift-pause');
    const canvas=byId('van-view'), map=byId('van-plan'), frame=byId('van-frame'), drawPlan=streetPlan(map);
    const mapButton=byId('van-map-toggle');
    let run=game.newShift(), paused=false, last=null, raf=0, renderer=null, unavailable=false, plan=false;
    const best={regular:0,easy:0}, stored={regular:false,easy:false};
    const recordKey=pace=>'hk-cup-noodle.last-orders.v1.'+pace;
    function readRecord(pace) {
      try {
        const saved=Number(root.localStorage.getItem(recordKey(pace)));
        if (Number.isInteger(saved) && saved>=0 && saved<=600) best[pace]=Math.max(best[pace],saved);
        stored[pace]=true;
      } catch (_) {stored[pace]=false;}
    }
    function record() {
      readRecord(run.pace);
      best[run.pace]=Math.max(best[run.pace],run.score);
      try { root.localStorage.setItem(recordKey(run.pace),String(best[run.pace]));stored[run.pace]=true; }
      catch (_) {stored[run.pace]=false;}
    }
    readRecord('regular');readRecord('easy');
    const stops=game.courses.map((c,i)=>{
      const li=document.createElement('li'), number=document.createElement('b');
      const place=document.createElement('span'),en=document.createElement('small');
      place.textContent=c.district.name;en.textContent=c.district.nameEN;place.append(en);
      number.textContent=String(i+1);li.append(number,place);
      byId('shift-stops').append(li);return {li,number};
    });
    function owns(el) {
      for(;el;el=el.parentNode) if(el===panel) return true;
      return false;
    }
    function setPace(pace) {
      if (run.phase!=='ready' && !ended(run)) return;
      run=game.newShift(pace);paused=false;sync();paint();
    }
    byId('shift-easy').addEventListener('click',()=>setPace('easy'));
    byId('shift-regular').addEventListener('click',()=>setPace('regular'));
    function gauge(updateScale) {
      const s=game.settings(run.index,run.pace),ready=run.phase==='ready';
      const v=ready ? s.speed : run.speed;
      const prediction=run.distance+game.stoppingDistance(v,s.brake);
      const range=s.target+Math.max(12,s.halfBay+game.stoppingDistance(s.speed,s.brake));
      const pct=n=>(Math.max(0,Math.min(1,n/range))*100).toFixed(2)+'%';
      if (updateScale) {
        byId('bay-band').style.left=pct(s.target-s.halfBay);
        byId('bay-band').style.width=pct(s.halfBay*2);
      }
      byId('van-progress').style.width=pct(run.distance);
      byId('brake-diamond').style.left=pct(prediction);
      const delta=s.target-run.distance,remaining=Math.abs(delta)<0.05 ? 0 : delta;
      write('shift-metres',(Math.abs(remaining)<10 && !ready ? remaining.toFixed(1) : String(Math.round(remaining))).replace('-','−'));
      write('shift-speed',String(Math.round(v*3.6)));
      return Math.abs(prediction-s.target)<=s.halfBay ? 'in' : prediction<s.target ? 'early' : 'late';
    }
    function instruction(zone) {
      const s=game.settings(run.index,run.pace),length=game.stoppingDistance(s.speed,s.brake).toFixed(1);
      if (paused) return 'Paused · 已暫停. Resume when you’re ready.';
      if (run.phase==='ready') return 'Tap the brake when the gold diamond enters the striped bay. This van needs '+length+' m to stop.';
      if (run.phase==='braking') return 'Braking · 減速中. Watch the van settle onto the gold mark.';
      if (run.phase==='driving') {
        if (zone==='in') return 'Brake now · 煞車！ Your predicted stop is inside the bay.';
        if (zone==='late') return 'Late brake · 過咗位. The stopping mark has passed the bay.';
        if (run.previousStop!==null) return 'Wait for the diamond. '+retryTip(run.previousStop-s.target,s.speed);
        return 'Wait for the diamond · 等一等. Allow '+length+' m for braking.';
      }
      const r=run.result, offset=Math.abs(r.error).toFixed(1)+' m '+(r.error<0?'short':'long');
      if (r.grade==='miss') {
        const detail=r.passed ? 'Drove through the bay. Tap the brake earlier.' : offset+'. '+retryTip(r.error,s.speed);
        return run.phase==='failed' ? 'Shift ended · '+run.delivered+'/5 delivered. '+detail : 'Order spilled · '+detail+' A spare order is ready.';
      }
      const offsetLabel=Math.abs(r.error)<0.05 ? 'Dead centre' : offset;
      const grade=r.grade==='perfect' ? 'Perfect stop' : 'Delivered';
      return (run.phase==='complete' ? 'Shift complete · 5/5 delivered! ' : '')+grade+' · '+offsetLabel+' · +'+r.points+
        (r.bonus ? ' including a '+r.bonus+' streak bonus.' : ' points.');
    }
    function telemetry(updateScale=false) {
      const zone=gauge(updateScale);
      const cue=paused ? 'paused' : run.phase==='driving' ? zone : run.phase;
      if (panel.dataset.cue!==cue) panel.dataset.cue=cue;
      write('shift-feedback',instruction(zone));
    }
    function sync() {
      const c=game.courses[run.index],r=run.result, end=ended(run);
      panel.dataset.phase=run.phase;
      frame.dataset.light=c.lighting.daylight>0.4?'sunset':c.lighting.daylight>0.02?'dusk':'night';
      write('van-district',c.district.nameEN+' · '+c.district.name);
      write('van-street',c.street.nameZH);write('van-street-en',titleCase(c.street.nameEN));
      write('van-clock',c.lighting.timeHKT+' HKT');
      canvas.setAttribute('aria-label','Noodle van on '+titleCase(c.street.nameEN)+' by '+c.landmark.nameEN);
      write('shift-number',String(run.index+1).padStart(2,'0')+' / 05');
      write('shift-distance-label',run.phase==='ready'?'Approach':'To bay centre');
      write('shift-speed-label',run.phase==='ready'?'Cruise speed':'Van speed');
      write('shift-customer',c.customer);write('shift-address',c.landmark.nameEN+' · '+c.landmark.name);
      write('shift-score',score(run.score));write('shift-best',score(best[run.pace]));
      write('shift-best-label',stored[run.pace]?'Best shift':'Session best');
      write('shift-stock',run.spares+' spare '+(run.spares===1?'order':'orders'));
      for (const [i,{li,number}] of stops.entries()) {
        li.dataset.status=i<run.delivered?'delivered':i===run.index?'current':'waiting';
        if (i===run.index && !end) li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');
        number.textContent=i<run.delivered?'✓':String(i+1);
        li.setAttribute('aria-label',game.courses[i].district.nameEN+(i<run.delivered?' delivered':i===run.index?' current stop':' upcoming'));
      }
      for (const pace of ['easy','regular']) {
        const button=byId('shift-'+pace);
        button.setAttribute('aria-pressed',String(run.pace===pace));button.disabled=run.phase!=='ready' && !end;
      }
      const labels={ready:'Start shift · 開車',driving:'Brake · 煞車',braking:'Braking…',complete:'Play again · 再開車',failed:'New shift · 再開車',
        receipt:r?.grade==='miss'?'Retry street · 補送':'Next order · 下一單'};
      write('shift-action-text',paused?'Paused · 已暫停':labels[run.phase]);
      action.setAttribute('aria-disabled',String(paused || run.phase==='braking'));
      pause.hidden=!live(run);pause.setAttribute('aria-pressed',String(paused));
      write('shift-pause',paused?'Resume':'Pause');
      const stamp=byId('van-stamp');
      stamp.hidden=!r;
      if (r) {
        stamp.dataset.grade=r.grade;
        write('van-stamp-zh',r.grade==='perfect'?'啱啱好':r.grade==='delivered'?'送到喇':'未送到');
        write('van-stamp-en',r.grade==='miss'?'MISSED BAY':r.grade==='perfect'?'PERFECT STOP':'DELIVERED');
      }
      telemetry(true);
    }
    function paint() {
      const returning=!unavailable && !plan && canvas.hidden;
      if (returning) canvas.hidden=false;
      if (!renderer && !unavailable && !plan && canvas.clientWidth>0 && canvas.clientHeight>0) {
        try { renderer=new root.VanRenderer(canvas); }
        catch (_) { unavailable=true; }
      }
      const showMap=plan || unavailable;
      if (canvas.hidden!==showMap) canvas.hidden=showMap;
      if (map.hidden===showMap) map.hidden=!showMap;
      if (mapButton.hidden!==unavailable) mapButton.hidden=unavailable;
      if (mapButton.getAttribute('aria-pressed')!==String(showMap)) mapButton.setAttribute('aria-pressed',String(showMap));
      write('van-map-toggle',showMap?'Street view':'Street plan');
      let label=showMap?'Street plan · 街道圖':'Street preview · 街景';
      if (run.result && run.result.grade!=='miss') label=game.courses[run.index].note;
      else if (paused) label='Paused · 已暫停';
      else if (live(run) && !showMap) label='On the road · 送餐中';
      write('van-view-label',label);
      if (showMap) drawPlan(run);
      else if (renderer) {
        if (returning) renderer.resize();
        renderer.render(run,motion.matches);
      }
    }
    function stopClock() {
      if (raf) cancelAnimationFrame(raf);
      raf=0;last=null;
    }
    function advanceTo(stamp) {
      if (!live(run) || paused || !Number.isFinite(stamp)) return;
      if (last===null) { last=stamp; return; }
      if (stamp<=last) return;
      const dt=(stamp-last)/1000;
      last=stamp;run=game.advance(run,dt);
      if (!live(run)) {
        stopClock();tone(run.result.grade!=='miss');
        if (ended(run)) record();
        sync();
      } else telemetry();
    }
    function requestFrame() {
      if (!raf && live(run) && !paused && !document.hidden) raf=requestAnimationFrame(step);
    }
    function step(stamp) {
      raf=0;advanceTo(stamp);paint();requestFrame();
    }
    function suspend() {
      if (!live(run) || paused) return;
      advanceTo(now());
      if (live(run)) paused=true;
      stopClock();sync();paint();
    }
    function togglePause() {
      if (!live(run)) return;
      if (!paused) {suspend();return;}
      onEngage();paused=false;last=now()??null;sync();paint();requestFrame();action.focus({preventScroll:true});
    }
    function act() {
      if (paused || run.phase==='braking' || document.hidden) return;
      const departing=run.phase!=='driving';
      if (run.phase==='driving') {
        advanceTo(now()); // Judge the input instant even between animation frames.
        if (run.phase==='driving') run=game.brake(run);
      } else {
        onEngage();
        if (ended(run)) run=game.newShift(run.pace);
        run=game.depart(run);
      }
      sync();paint();
      if (departing) last=now()??null;
      requestFrame();action.focus({preventScroll:true});
    }
    action.addEventListener('click',act);
    pause.addEventListener('click',togglePause);
    mapButton.addEventListener('click',()=>{plan=!plan;paint();});
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault();renderer=null;unavailable=true;suspend();paint();
    });
    canvas.addEventListener('webglcontextrestored',()=>{unavailable=false;canvas.hidden=plan;paint();});
    byId('lab-link').addEventListener('click',suspend);
    document.addEventListener('focusin',e=>{if (!owns(e.target)) suspend();});
    document.addEventListener('pointerdown',e=>{if (!owns(e.target)) suspend();});
    if (typeof IntersectionObserver==='function') new IntersectionObserver(entries=>{
      if (!entries[0].isIntersecting) suspend();
    }).observe(panel);
    new ResizeObserver(()=>{renderer?.resize();paint();}).observe(frame);
    motion.addEventListener('change',paint);
    sync();paint();
    return {suspend, owns, handleKey(e) {
      if (!owns(e.target)) return false;
      const key=e.key.toLowerCase();
      if (key==='p' && live(run)) {if (!e.repeat) togglePause();return true;}
      if ((key===' ' || key==='enter') && (e.target===action || e.target===frame)) {if (!e.repeat) act();return true;}
      return false;
    }};
  }
  root.VanShift={mount};
})(globalThis);

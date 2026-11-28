(function (root, factory) {
  const common = typeof module === 'object' && module.exports;
  const api = factory(common ? require('./math.js') : root.HarbourMath,
    common ? require('./real-data.js') : root.HarbourRealData,
    common ? require('./real-conditions.js') : root.HarbourRealConditions,
    common ? require('./real-world.js') : root.HarbourRealWorld);
  if (common) module.exports = api;
  else root.HarbourRealTour = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (M, D, Conditions, World) {
  'use strict';
  const features = [
    {id:'ifc2', name:'國際金融中心二期', short:'IFC', height:420, width:60, shore:'south',
      fact:'88 層、收窄塔身同層層退台冠頂。採用設計建築師 Pelli Clarke & Partners 所列 420 米；CTBUH 嘅建築高度口徑係 412 米。',
      note:'高度依建築師口徑；外牆分格、底座尺寸同窗燈係程序化重建。'},
    {id:'boc', name:'中銀大廈', short:'中銀', height:367.4, width:55, shore:'south',
      fact:'主體 315 米，連兩枝天線總高 367.4 米。四個稜柱逐級上升，斜向結構線形成標誌性三角形。',
      note:'主體同雙天線高度按中銀香港資料；屋面細節同樓面輪廓經簡化。'},
    {id:'wheel', name:'香港摩天輪', short:'摩天輪', height:60, width:56, shore:'south',
      fact:'民光街嘅摩天輪整體高 60 米，有 42 個車廂。白色輪架、紅色車廂同兩岸比例一齊保留。',
      note:'60 米係整體高度；輪徑、支架角度同車廂細節係建模估值。'},
    {id:'clock', name:'前九廣鐵路鐘樓', short:'鐘樓', height:51, width:10, shore:'north',
      fact:'1915 年建成；44 米紅磚、花崗岩塔身，頂部另有 7 米避雷針。四面鐘跟香港時間行。',
      note:'尖沙咀鐘樓唔係訊號山時間球塔；實景模型冇加時間球。'},
    {id:'culturalCentre', name:'香港文化中心', short:'文化中心', height:38, width:110, shore:'north',
      fact:'1989 年 11 月 8 日啟用。淺色外牆同陡峭彎曲屋頂，從高處睇似一隻展開雙翼嘅鳥。',
      note:'官方確認外形同啟用日期；模型高度、長寬同屋面弧度屬近似。'},
    {id:'spaceMuseum', name:'香港太空館', short:'太空館', height:22, width:58, shore:'north',
      fact:'1980 年 10 月啟用，東翼係蛋形穹頂。官方 23 米數字指天象廳內部投影天幕，唔係外殼直徑。',
      note:'白色外殼同西翼館舍按辨識特徵簡化，外部尺寸屬建模估值。'}
  ];
  // Framing must use the meshes' actual extents, including explicitly approximate museums.
  for (const f of features) {
    f.height=World.landmarkDimensions[f.id].heightMetres;
    f.width=World.landmarkDimensions[f.id].widthMetres;
  }
  const views = ['crossing','tst','central','aerial'];
  const viewNames = {crossing:'天星過海',tst:'尖沙咀海濱',central:'中環碼頭',aerial:'兩岸鳥瞰',feature:'地標觀察'};
  const key = 'nightferry.real-harbour.v1';
  const travelMinutes = 9, dwellMinutes = 1;
  const period = 2 * (travelMinutes + dwellMinutes);
  function feature(id) { return features.find(f => f.id === id) || features[0]; }
  function anchor(id) { return D.landmarks.find(f => f.id === id); }
  function target(id) {
    const f = feature(id), a = anchor(f.id);
    return [a.x, 0.35 + f.height * D.scale * 0.48, a.z];
  }
  function createState(reduced = false) {
    return {minute:1020, playing:!reduced, reduced, view:'tst', selected:'ifc2', weather:'seasonal',
      yaw:0,pitch:0,targetYaw:0,targetPitch:0,glass:1,magnification:1,stamps:[], rate:30};
  }
  function seek(state, minute) {
    if (!Number.isFinite(minute)) return false;
    state.minute = M.clamp(minute, 0, 1440);
    if (state.minute === 1440) state.playing = false;
    return true;
  }
  function reset(state) { state.yaw=state.pitch=state.targetYaw=state.targetPitch=0; }
  function look(state, yaw, pitch) {
    if (!Number.isFinite(yaw) || !Number.isFinite(pitch)) return;
    state.targetYaw = M.clamp(state.targetYaw + yaw, -Math.PI, Math.PI);
    state.targetPitch = M.clamp(state.targetPitch + pitch, -1.1, 1.1);
    if (state.reduced) { state.yaw=state.targetYaw; state.pitch=state.targetPitch; }
  }
  function drag(state, dx, dy, width, height) {
    if (!(width > 0 && height > 0)) return;
    look(state, dx / width * 2.6 / state.magnification, dy / height * 1.8 / state.magnification);
  }
  function zoom(state, direction = 1) {
    if (!Number.isFinite(direction)) return;
    const powers=[1,2,4], i=powers.indexOf(state.glass);
    state.glass = powers[M.clamp(i + Math.sign(direction),0,2)];
    if (state.reduced) state.magnification=state.glass;
  }
  function turning(state) {
    return Math.abs(state.targetYaw-state.yaw)+Math.abs(state.targetPitch-state.pitch)+Math.abs(state.glass-state.magnification)>0.00005;
  }
  function advance(state, dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    // Suspend gaps do not skip the scene. The visible rate is 30 simulated seconds / second.
    dt = Math.min(dt, 0.12);
    if (state.playing) seek(state, state.minute + dt * state.rate / 60);
    const ease = state.reduced ? 1 : 1-Math.exp(-dt*12);
    for (const [current, aim] of [['yaw','targetYaw'],['pitch','targetPitch'],['magnification','glass']]) {
      state[current] += (state[aim]-state[current])*ease;
      if (Math.abs(state[aim]-state[current])<0.00001) state[current]=state[aim];
    }
  }
  const lengths = D.ferry.route.slice(1).map((p,i) => Math.hypot(p[0]-D.ferry.route[i][0],p[1]-D.ferry.route[i][1]));
  const length = lengths.reduce((a,b)=>a+b,0);
  function alongRoute(fraction) {
    let remaining=M.clamp(fraction,0,1)*length;
    for(let i=0;i<lengths.length;i++) {
      if(remaining<=lengths[i] || i===lengths.length-1) {
        const a=D.ferry.route[i], b=D.ferry.route[i+1], f=remaining/lengths[i];
        return {x:M.mix(a[0],b[0],f),z:M.mix(a[1],b[1],f),angle:Math.atan2(b[1]-a[1],b[0]-a[0])};
      }
      remaining-=lengths[i];
    }
  }
  function ferryPose(minute, index=0) {
    // Verified terminal locations; these 9-minute crossings / 1-minute dwells are a game timetable.
    const open=minute>=390 && minute<=1410;
    const phase=open ? M.wrap(minute-390+index*10,period) : index*10;
    const outward=phase<10, leg=phase%10;
    const progress=M.clamp((leg-dwellMinutes)/travelMinutes,0,1);
    const fraction=outward?progress:1-progress;
    const pose=alongRoute(fraction);
    // A double-ended ferry reverses travel without spinning its hull. Smooth its
    // tangent over 40 m around each polyline bend instead of snapping at a node.
    const before=alongRoute(fraction-2/length),after=alongRoute(fraction+2/length);
    pose.angle=Math.atan2(after.z-before.z,after.x-before.x);
    pose.travelAngle=pose.angle+(outward?0:Math.PI);
    const turn=M.ease(leg/dwellMinutes);
    pose.lookAngle=pose.angle+Math.PI*(outward?1-turn:turn);
    const lane=index===1 ? 1.2*Math.sin(Math.PI*fraction) : 0;
    pose.x-=Math.sin(pose.travelAngle)*lane;
    pose.z+=Math.cos(pose.travelAngle)*lane;
    pose.y=Conditions.tideAt(minute)*D.scale;
    pose.running=open && leg>dwellMinutes;
    pose.destination=outward?'尖沙咀':'中環七號碼頭';
    return pose;
  }
  function chooseView(state,id) {
    if (!views.includes(id)) return false;
    state.view=id; reset(state); return true;
  }
  function guide(state,id) {
    if (!features.some(f=>f.id===id)) return false;
    state.selected=id; state.view='feature'; state.glass=state.magnification=1; reset(state); return true;
  }
  function camera(state, aspect=1.5) {
    let eye, aim, up, near=.1;
    const f=feature(state.selected), a=anchor(f.id), t=target(f.id);
    if(state.view==='aerial') {
      eye=[-12,285,4]; aim=[-12,0,4]; up=[0,0,-1]; near=30;
    } else if(state.view==='crossing') {
      const b=ferryPose(state.minute), c=Math.cos(b.angle), s=Math.sin(b.angle);
      // An interpretive lookout just above the roof clears both travel directions.
      // It is not a claim about an accessible passenger position on a real vessel.
      eye=[b.x+c*1.52,b.y+0.92,b.z+s*1.52];
      aim=[eye[0]+Math.cos(b.lookAngle)*48,b.y+2.2,eye[2]+Math.sin(b.lookAngle)*48];
    } else if(state.view==='tst') {
      const p=D.project(114.1703,22.29298); eye=[p[0],0.63,p[1]]; aim=target('ifc2');
    } else if(state.view==='central') {
      const p=D.project(114.1621,22.2856); eye=[p[0],0.63,p[1]]; aim=target('clock');
    } else {
      // Grounded across-water vistas for the high towers; close elevated views for small museums.
      const fitWidth=f.width*D.scale/(2*Math.tan(.44)*Math.max(.2,aspect)*.72);
      const distance=Math.max(12,f.height*D.scale*1.85,fitWidth);
      eye=[a.x+distance*.34,Math.max(1.1,f.height*D.scale*(f.id==='boc'?.75:.23)),a.z+(f.shore==='north'?1:-1)*distance];
      aim=t;
      near=Math.max(.2,Math.min(8,distance*.06));
    }
    const basis=M.cameraBasis(eye,aim,up);
    const direction=M.normalize(M.add(M.scale(basis.forward,Math.cos(state.yaw)*Math.cos(state.pitch)),
      M.add(M.scale(basis.right,Math.sin(state.yaw)*Math.cos(state.pitch)),M.scale(basis.up,Math.sin(state.pitch)))));
    return {eye,aim:M.add(eye,M.scale(direction,100)),up:up||[0,1,0],fov:state.view==='aerial'?1.00:0.88,near};
  }
  let backgroundBoxes=null;
  function segmentBox(eye,point,box) {
    let enter=0,leave=1;
    for(let axis=0;axis<3;axis++) {
      const direction=point[axis]-eye[axis];
      if(Math.abs(direction)<1e-9) { if(eye[axis]<box.min[axis] || eye[axis]>box.max[axis]) return false; }
      else {
        const a=(box.min[axis]-eye[axis])/direction,b=(box.max[axis]-eye[axis])/direction;
        enter=Math.max(enter,Math.min(a,b));leave=Math.min(leave,Math.max(a,b));
        if(enter>leave) return false;
      }
    }
    return leave>0.0001 && enter<0.995;
  }
  function obscured(shot,id) {
    if(!backgroundBoxes) backgroundBoxes=World.backgroundBuildings(D).map(b=>({
      min:[b.x-b.width/2,World.landTop,b.z-b.depth/2],
      max:[b.x+b.width/2,World.landTop+b.height,b.z+b.depth/2]}));
    const p=target(id);
    if(backgroundBoxes.some(box=>segmentBox(shot.eye,p,box))) return true;
    return features.some(f=>{
      if(f.id===id) return false;
      const a=anchor(f.id),d=World.landmarkDimensions[f.id];
      return segmentBox(shot.eye,p,{min:[a.x-d.widthMetres*.05,World.landTop,a.z-d.depthMetres*.05],
        max:[a.x+d.widthMetres*.05,World.landTop+d.heightMetres*.1,a.z+d.depthMetres*.05]});
    });
  }
  function framing(state, aspect=1.5) {
    const shot=camera(state,aspect), basis=M.cameraBasis(shot.eye,shot.aim,shot.up), point=target(state.selected);
    const v=M.subtract(point,shot.eye), depth=M.dot(v,basis.forward);
    const half=Math.tan(shot.fov/2)/state.magnification;
    const x=M.dot(v,basis.right)/(Math.max(depth,.0001)*half*Math.max(aspect,.1));
    const y=M.dot(v,basis.up)/(Math.max(depth,.0001)*half);
    const radius=feature(state.selected).height*D.scale*.5;
    const size=radius/(Math.max(depth,.0001)*half);
    const width=feature(state.selected).width*D.scale*.5/(Math.max(depth,.0001)*half*Math.max(aspect,.1));
    const framed=depth>1 && Math.abs(x)<.66 && Math.abs(y)<.6 && size>.035 && Math.abs(y)+size<1.05 && Math.abs(x)+width<1.05 && state.view!=='aerial';
    const blocked=framed && obscured(shot,state.selected),ready=framed && !blocked;
    return {ready,x,y,size,depth,blocked,message:ready?'地標已入鏡，按 C 留低實景印章。':blocked?'主要樓宇遮住咗地標，換個視角或者按「帶我睇」。':state.view==='aerial'?'鳥瞰用嚟睇街道；揀地標，再按「帶我睇」。':'轉鏡對準地標；太近就縮細一級，或者按「帶我睇」。'};
  }
  function capture(state, aspect) {
    const result=framing(state,aspect);
    if(result.ready && !state.stamps.includes(state.selected)) state.stamps.push(state.selected);
    return result;
  }
  function read(storage) {
    try {
      const saved=JSON.parse(storage?.getItem(key)||'null');
      return saved?.version===1 && Array.isArray(saved.stamps) ? [...new Set(saved.stamps.filter(id=>features.some(f=>f.id===id)))] : [];
    } catch(_) { return []; }
  }
  function save(storage,state) {
    try { storage.setItem(key,JSON.stringify({version:1,stamps:state.stamps})); return true; }
    catch(_) { return false; }
  }
  function drawMap(canvas,state,aspect=1.5) {
    const ctx=canvas.getContext('2d'); if(!ctx) return;
    const w=canvas.width,h=canvas.height,b=D.bounds,margin=16;
    const k=Math.min((w-2*margin)/(b.maxX-b.minX),(h-2*margin)/(b.maxZ-b.minZ));
    const p=point=>[w/2+(point[0]-(b.minX+b.maxX)/2)*k,h/2+(point[1]-(b.minZ+b.maxZ)/2)*k];
    ctx.fillStyle='#102b35';ctx.fillRect(0,0,w,h);
    function line(points,close) { ctx.beginPath();points.forEach((a,i)=>{const q=p(a);if(i)ctx.lineTo(...q);else ctx.moveTo(...q);});if(close)ctx.closePath(); }
    ctx.fillStyle='#364a47';D.land.forEach(a=>{line(a.points,true);ctx.fill();});
    ctx.strokeStyle='#859a85';ctx.lineWidth=1;D.roads.forEach(a=>{line(a.points,false);ctx.stroke();});
    ctx.strokeStyle='#a7ccbb';ctx.lineWidth=1.2;D.coasts.forEach(a=>{line(a.points,false);ctx.stroke();});
    ctx.setLineDash([3,4]);ctx.strokeStyle='#d7bd83';line(D.ferry.route,false);ctx.stroke();ctx.setLineDash([]);
    ctx.font='10px sans-serif';ctx.textAlign='left';ctx.fillStyle='#d6e0d7';
    for(const [name,lon,lat] of [['干諾道中',114.154,22.2839],['龍和道',114.169,22.2809],['梳士巴利道',114.172,22.2956]]) {
      const q=p(D.project(lon,lat));ctx.fillText(name,...q);
    }
    features.forEach((f,i)=>{
      const a=anchor(f.id),q=p([a.x,a.z]);ctx.fillStyle=state.stamps.includes(f.id)?'#9edcbb':f.id===state.selected?'#ffb393':'#f1e4c8';
      ctx.beginPath();ctx.arc(...q,f.id===state.selected?4:2.7,0,M.TAU);ctx.fill();
      ctx.fillText(String(i+1),q[0]+5,q[1]-3);
    });
    const boat=ferryPose(state.minute),q=p([boat.x,boat.z]);ctx.fillStyle='#a5e9e5';ctx.fillRect(q[0]-2.5,q[1]-2.5,5,5);
    const shot=camera(state,aspect),eye=p([shot.eye[0],shot.eye[2]]);ctx.strokeStyle='#fb8870';ctx.beginPath();ctx.arc(...eye,4,0,M.TAU);ctx.stroke();
    ctx.fillStyle='#bdcfc9';ctx.font='9px monospace';ctx.fillText('N ↑',w-33,13);
    ctx.strokeStyle='#c6d7cd';ctx.beginPath();ctx.moveTo(15,h-13);ctx.lineTo(15+50*k,h-13);ctx.stroke();ctx.fillText('500 m',15,h-18);
  }
  return {features,views,viewNames,key,travelMinutes,dwellMinutes,period,routeLengthMetres:length/D.scale,
    feature,anchor,target,createState,seek,reset,look,drag,zoom,turning,advance,alongRoute,ferryPose,chooseView,guide,camera,framing,segmentBox,obscured,capture,read,save,drawMap};
});

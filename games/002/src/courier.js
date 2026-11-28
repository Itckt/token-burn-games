(() => {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const site = node ? require("./site-data.js") : Slipwake.siteData;
  const {clamp, mix} = node ? require("./math.js") : Slipwake.math;

  // Adjacent one-way OSM ways in travel order, from Shing Sai Road to Connaught Road West.
  const wayIds = [232499460,1414073566,1414073544,1414073545,1205283544,1414073547,
    783793800,1195616464,1195616465,1195616466,50891096,758535276,758535277,250781366,
    758535259,26409194,495227213];
  const segments = [];
  let length = 0;
  for (const id of wayIds) {
    const road = site.roads.find(f => f.osmId === id);
    const points = road.coordinates.map(p => site.localMetres(p));
    for (let i=1; i<points.length; i++) {
      const a = points[i-1], b = points[i], metres = Math.hypot(b.x-a.x,b.z-a.z);
      if (metres < 0.001) continue;
      segments.push({a,b,start:length,end:length+metres,dx:(b.x-a.x)/metres,dz:(b.z-a.z)/metres,road});
      length += metres;
    }
  }
  function position(distance, offset=0) {
    distance = clamp(distance,0,length);
    let lo=0, hi=segments.length-1;
    while (lo<hi) {
      const mid = (lo+hi) >>> 1;
      if (segments[mid].end < distance) lo=mid+1;
      else hi=mid;
    }
    const {a,start,dx,dz,road} = segments[lo], along = distance-start;
    return {x:a.x+along*dx-offset*dz, z:a.z+along*dz+offset*dx, yaw:Math.atan2(dx,dz),road};
  }
  function nearest(coordinates) {
    const p=site.localMetres(coordinates);
    let best=Infinity, at=0;
    for (const seg of segments) {
      const x=p.x-seg.a.x, z=p.z-seg.a.z;
      const along=clamp(x*seg.dx+z*seg.dz,0,seg.end-seg.start);
      const gap=Math.hypot(x-seg.dx*along,z-seg.dz*along);
      if (gap<best) { best=gap; at=seg.start+along; }
    }
    return at;
  }
  const pool=site.landmarks.find(f=>f.kind==="pool-building");
  const depot=site.landmarks.find(f=>f.kind==="tram-depot");
  // node/6195914153 is the H273 traffic signal on this carriageway.
  const junction=site.roads.find(f=>f.osmId===758535277).coordinates[3];
  const stops = [
    {name:"堅尼地城游泳池",en:"Kennedy Town Swimming Pool",source:pool.id,anchor:pool.labelPosition,side:1},
    {name:"城西道交匯處",en:"Shing Sai Road · H273",source:"node/6195914153",anchor:junction,side:-1},
    {name:"屈地街電車廠",en:"Whitty Street Tram Depot",source:depot.id,anchor:depot.labelPosition,side:-1}
  ].map(s=>({...s,at:nearest(s.anchor)}));
  const finish=stops[2].at, lane=3.6, altitude=16, capacity=6;
  const rings=[];
  for (let i=0; i<stops.length; i++) {
    const start=i ? stops[i-1].at : 0, end=stops[i].at;
    const count=Math.max(2,Math.ceil((end-start)/85)-1);
    for (let n=1;n<=count;n++) {
      rings.push({at:mix(start,end,n/(count+1)),side:n%2 ? stops[i].side : -stops[i].side});
    }
  }
  const shifts=Object.freeze({
    regular:{name:"日常班",en:"Regular",limit:88,window:9},
    express:{name:"特快班",en:"Express",limit:51,window:5}
  });
  function create(shift="regular") {
    if (!Object.hasOwn(shifts,shift)) shift="regular";
    return {shift,limit:shifts[shift].limit,phase:"flying",distance:0,elapsed:0,speed:12,
      offset:0,side:0,charge:capacity,boosting:false,waiting:false,ringIndex:0,caught:0,
      slips:[],notice:null,serial:0};
  }
  function cue(run,kind,gain=0) {
    run.notice={id:++run.serial,kind,gain,until:run.elapsed+1.45};
  }
  function recharge(run,seconds) {
    const before=run.charge;
    run.charge=Math.min(capacity,before+seconds);
    return run.charge-before;
  }
  function inWindow(run) {
    const stop=stops[run.slips.length];
    return Boolean(stop && Math.abs(stop.at-run.distance)<=shifts[run.shift].window+1e-8);
  }
  function aligned(offset,side) { return Math.abs(offset-side*lane)<=1.5; }
  function step(run,input={},dt=1/60) {
    if (run.phase!=="flying" || !Number.isFinite(dt) || dt<=0) return;
    dt=Math.min(dt,0.1,Math.max(0,run.limit-run.elapsed));
    const stop=stops[run.slips.length], window=shifts[run.shift].window;
    if (input.side===-1 || input.side===1) run.side=input.side;
    const oldOffset=run.offset, before=run.distance;
    run.offset=mix(run.offset,run.side*lane,1-Math.exp(-7*dt));
    run.boosting=Boolean(input.boost && !input.brake && !run.waiting && run.charge>1e-8);
    const boostTime=run.boosting ? Math.min(dt,run.charge) : 0;
    const cruise=input.brake ? 6 : 12;
    const target=dt>0 ? cruise+(22-cruise)*boostTime/dt : cruise;
    run.speed=run.waiting ? 0 : mix(run.speed,target,1-Math.exp(-4*dt));
    run.charge-=boostTime;
    run.elapsed+=dt;
    run.distance+=run.speed*dt;
    const ring=rings[run.ringIndex];
    if (ring && before<ring.at && run.distance>=ring.at) {
      const fraction=(ring.at-before)/(run.distance-before);
      run.ringIndex++;
      if (aligned(mix(oldOffset,run.offset,fraction),ring.side)) {
        run.caught++;
        cue(run,"charge",recharge(run,3));
      } else cue(run,"bypass");
    }
    // Hold a missed parcel at the far edge of its window. There is always a way
    // to recover by lining up and posting, and the shift clock keeps running.
    if (!run.waiting && run.distance>stop.at+window) {
      run.distance=stop.at+window;
      run.waiting=true;
      run.speed=0;
      run.boosting=false;
      cue(run,"hold");
    }
    if (input.post) {
      if (!inWindow(run)) cue(run,"early");
      else if (!aligned(run.offset,stop.side)) cue(run,"lane");
      else {
        const clean=!run.waiting && Math.abs(stop.at-run.distance)<=window*0.4;
        run.slips.push({time:run.elapsed,grade:run.waiting ? "recovered" : clean ? "clean" : "posted"});
        run.waiting=false;
        cue(run,clean ? "clean" : "posted",clean ? recharge(run,2) : 0);
        if (run.slips.length===stops.length) run.phase="delivered";
      }
    }
    if (run.phase==="flying" && run.elapsed>=run.limit-1e-8) run.phase="expired";
  }
  const api={wayIds,segments,length,position,stops,finish,rings,lane,altitude,capacity,shifts,create,inWindow,aligned,step};
  if (node) module.exports=api;
  else (globalThis.Slipwake ||= {}).courier=api;
})();

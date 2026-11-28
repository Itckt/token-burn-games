(() => {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const site = node ? require("./site-data.js") : Slipwake.siteData;
  const {clamp} = node ? require("./math.js") : Slipwake.math;
  const rad = Math.PI / 180;
  const knot = 1852 / 3600;
  const hullRadius = 4.5, brakeRate = 7.5, tieTime = 1.2;
  const watches = {
    practice: {name:"見習 / Practice", limit:null, length:13, width:5, angle:38, speed:1.3},
    timed: {name:"當值 / Timed", limit:80, length:9, width:3.6, angle:20, speed:.85}
  };
  const harbour = site.water.find(f => f.kind === "harbour");
  const shore = harbour.coordinates.slice(0,-1).map(p => site.localMetres(p));
  const edges = shore.map((a,i) => {
    const b = shore[(i+1) % shore.length], dx = b.x-a.x, dz = b.z-a.z;
    return {a,b,dx,dz,length2:dx*dx+dz*dz,open:i<2};
  });

  function shoreFrame(vertex) {
    const p = shore[vertex], before = edges[(vertex+edges.length-1) % edges.length], after = edges[vertex];
    const tx = before.dx/Math.sqrt(before.length2) + after.dx/Math.sqrt(after.length2);
    const tz = before.dz/Math.sqrt(before.length2) + after.dz/Math.sqrt(after.length2);
    const n = Math.hypot(tx,tz);
    // The water ring runs clockwise in local X/Z. Its right normal faces water.
    return {x:p.x,z:p.z,tx:tx/n,tz:tz/n,nx:tz/n,nz:-tx/n};
  }
  const berths = site.berths.map(berth => {
    const frame = shoreFrame(berth.vertex);
    return {...berth,...frame, yaw:Math.atan2(frame.tx,frame.tz),
      target:{x:frame.x+9*frame.nx,z:frame.z+9*frame.nz}};
  });
  const berth = ref => berths.find(b => b.ref === ref);
  const stops = ["WD-06","WD-13","WD-24"].map(berth);
  const departure = berth("WD-04");
  const start = {x:departure.x+18*departure.nx,z:departure.z+18*departure.nz};
  // An authored turning mark off the mapped tip of Shek Tong Tsui, node 3503011755.
  const cape = shoreFrame(15);
  const turningMark = {x:cape.x+27*cape.nx,z:cape.z+27*cape.nz};

  function distance2(p,a,dx,dz,length2) {
    const px = p.x-a.x, pz = p.z-a.z;
    const t = clamp((px*dx+pz*dz)/(length2 || 1),0,1);
    return (px-t*dx)**2+(pz-t*dz)**2;
  }
  function clearance(p) {
    let inside = false, nearest = Infinity, open = false;
    for (const edge of edges) {
      const {a,b,dx,dz,length2} = edge;
      if ((a.z>p.z) !== (b.z>p.z) && p.x < a.x+(p.z-a.z)*dx/dz) inside = !inside;
      const d2 = distance2(p,a,dx,dz,length2);
      if (d2 < nearest) { nearest = d2; open = edge.open; }
    }
    return {metres:Math.sqrt(nearest)*(inside ? 1 : -1),open};
  }
  function crossesBank(from,to) {
    const dx = to.x-from.x, dz = to.z-from.z, length2 = dx*dx+dz*dz;
    for (const edge of edges) {
      if (distance2(edge.a,from,dx,dz,length2) < hullRadius*hullRadius) return true;
      const det = dx*edge.dz-dz*edge.dx;
      if (Math.abs(det)<1e-9) continue;
      const x = edge.a.x-from.x, z = edge.a.z-from.z;
      const t = (x*edge.dz-z*edge.dx)/det, u = (x*dz-z*dx)/det;
      if (t>=0 && t<=1 && u>=0 && u<=1) return true;
    }
    return false;
  }
  function nextMark(run) {
    const stop = stops[run.calls.length];
    if (!stop) return null;
    return crossesBank(run,stop.target) ? turningMark : stop.target;
  }
  function bearing(yaw) {
    return (site.seawardBearing-yaw/rad+720) % 360;
  }
  function create(watch="practice") {
    if (!Object.hasOwn(watches,watch)) watch = "practice";
    return {watch,phase:"running",...start,yaw:Math.atan2(stops[0].target.x-start.x,stops[0].target.z-start.z),
      speed:0,turnRate:0,elapsed:0,hold:0,calls:[],contacts:0,touching:false,notice:null};
  }
  function approach(run) {
    const stop = stops[run.calls.length];
    if (!stop) return null;
    const rules = watches[run.watch], dx = run.x-stop.target.x, dz = run.z-stop.target.z;
    const along = dx*stop.tx+dz*stop.tz, across = dx*stop.nx+dz*stop.nz;
    // Either end of the vessel can face along the quay.
    const angle = .5*Math.atan2(Math.sin(2*(stop.yaw-run.yaw)),Math.cos(2*(stop.yaw-run.yaw)));
    const inside = Math.abs(along)<=rules.length && Math.abs(across)<=rules.width;
    const aligned = Math.abs(angle)<=rules.angle*rad, slow = Math.abs(run.speed)<=rules.speed;
    return {stop,along,across,angle,inside,aligned,slow,ready:inside && aligned && slow,distance:Math.hypot(dx,dz)};
  }
  function towards(value,target,amount) {
    return value + clamp(target-value,-amount,amount);
  }
  function step(run,input={},dt=1/60) {
    if (run.phase!=="running" || !Number.isFinite(dt) || dt<=0) return;
    const {limit} = watches[run.watch];
    dt = Math.min(dt,.1,limit===null ? Infinity : Math.max(0,limit-run.elapsed));
    const throttle = clamp(input.throttle || 0,-1,1), helm = clamp(input.helm || 0,-1,1);
    const target = input.brake ? 0 : throttle*(throttle<0 ? 4 : 13.5);
    const acceleration = input.brake ? brakeRate : throttle ? 4.8 : 1.35;
    const before = run.speed;
    run.speed = towards(before,target,acceleration*dt);
    const steer = (1.65-.68*Math.abs(run.speed)/13.5)*(run.speed<-.25 ? -1 : 1);
    run.turnRate = towards(run.turnRate,-helm*steer,5.5*dt);
    run.yaw = Math.atan2(Math.sin(run.yaw+run.turnRate*dt),Math.cos(run.yaw+run.turnRate*dt));
    const travel = .5*(before+run.speed)*dt;
    const next = {x:run.x+Math.sin(run.yaw)*travel,z:run.z+Math.cos(run.yaw)*travel};
    const bank = clearance(next);
    run.elapsed += dt;
    if (bank.metres<hullRadius) {
      if (!run.touching) {
        run.contacts++;
        run.notice = {kind:bank.open ? "boundary" : "fender",time:run.elapsed};
      }
      run.touching = true;
      run.speed = 0;
    } else {
      run.x = next.x; run.z = next.z;
      if (bank.metres>hullRadius+.6) run.touching = false;
    }
    const dock = approach(run);
    run.hold = input.brake && dock.ready ? run.hold+dt : 0;
    if (run.hold >= tieTime-1e-8) {
      run.calls.push({ref:dock.stop.ref,time:run.elapsed});
      run.hold = 0; run.speed = 0; run.turnRate = 0;
      run.notice = {kind:"moored",ref:dock.stop.ref,time:run.elapsed};
      if (run.calls.length===stops.length) run.phase = "complete";
    }
    if (run.phase==="running" && limit!==null && run.elapsed>=limit-1e-8) run.phase = "expired";
  }
  const api = {knot,hullRadius,brakeRate,tieTime,watches,shore,edges,berths,departure,stops,start,cape,
    turningMark,clearance,nextMark,bearing,create,approach,step};
  if (node) module.exports = api;
  else (globalThis.Slipwake ||= {}).pilot = api;
})();

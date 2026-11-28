(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(require('../js/mesh.js'), require('./map.js'));
  else root.MongKokModels = factory(root.HarbourMesh, root.MongKokMap);
})(globalThis, function (G, MapData) {
  'use strict';
  const {solid, light, wall, Mesh} = G;
  const asphalt = wall(-3, [.195,.22,.25]), paving = solid([.39,.385,.36]);
  const metal = solid([.34,.42,.43]), enamel = solid([.94,.81,.55]), red = solid([.84,.15,.105]);
  const glass = wall(4, [.16,.29,.33]), rubber = solid([.085,.11,.125]);
  const amber = light([1,.68,.28]), pearl = light([1,.89,.64]);
  const sign = wall(3), roof = solid([.41,.455,.45]);
  // One local atlas serves the bus blinds, bilingual street signs and imagined shopfronts.
  const signs = [
    ['旺角','MONG KOK','#182826','#ffe195'], ['公共小巴','PUBLIC LIGHT BUS','#efe7c8','#28594e'],
    ['旺角東站','MONG KOK EAST','#1d4c52','#f0f3da'], ['通菜街','TUNG CHOI STREET','#245550','#fff0c8'],
    ['朗豪坊','LANGHAM PLACE','#264456','#f1e1b7'], ['聯運街','LUEN WAN STREET','#203f36','#f8f9e9'],
    ['亞皆老街','ARGYLE STREET','#203f36','#f8f9e9'], ['上海街','SHANGHAI STREET','#203f36','#f8f9e9'],
    ['茶餐廳','CHA CHAAN TENG','#712c25','#ffd6a0'], ['冰室','BING SUTT','#185455','#adffdc'],
    ['照相館','PHOTO STUDIO','#57273d','#ffc7cc'], ['藥房','DISPENSARY','#712926','#ffcfaa'],
    ['小食','SNACKS','#60532b','#ffe19a'], ['押','PAWN','#772d39','#ffb89c'],
    ['旺角夜更','NIGHT SHIFT','#55282d','#f7dca8'], ['NF 852','','#efba55','#202321']
  ];
  function paintSigns(canvas) {
    canvas.width = 1024; canvas.height = 512;
    const ctx = canvas.getContext('2d');
    for (const [i, [han,en,base,ink]] of signs.entries()) {
      const x = (i % 4) * 256, y = Math.floor(i / 4) * 128;
      ctx.fillStyle = base; ctx.fillRect(x,y,256,128);
      ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.strokeRect(x+6,y+6,244,116);
      ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 48px "Microsoft JhengHei",sans-serif'; ctx.fillText(han,x+128,y+(en ? 49 : 65),232);
      ctx.font = 'bold 18px Arial,sans-serif'; ctx.fillText(en,x+128,y+96,235);
    }
    return canvas;
  }
  function board(mesh, a, b, height, tile, twoSides = false) {
    const u = (tile % 4) * .25, v = Math.floor(tile / 4) * .25;
    const uv = [[u+.003,v+.244],[u+.247,v+.244],[u+.247,v+.006],[u+.003,v+.006]];
    const top = p => [p[0], p[1]+height, p[2]];
    mesh.face([a,b,top(b),top(a)],sign,uv);
    if (twoSides) mesh.face([b,a,top(a),top(b)],sign,uv);
  }
  function roadRibbon(mesh, points, width, y, material) {
    let length = 0, previous;
    for (let i = 0; i < points.length; i++) {
      const p = points[i], a = points[Math.max(0,i-1)], b = points[Math.min(points.length-1,i+1)];
      const side = (a,b) => {
        const dx = b[0]-a[0], dz = b[1]-a[1], l = Math.hypot(dx,dz) || 1;
        return [dz/l,-dx/l];
      };
      const before = side(a,p), after = side(p,b);
      const k = Math.min(1.8, 1 / Math.max(.3, 1 + before[0]*after[0] + before[1]*after[1]));
      const nx = (before[0]+after[0])*k*width/2, nz = (before[1]+after[1])*k*width/2;
      const pair = [[p[0]+nx,y,p[1]+nz],[p[0]-nx,y,p[1]-nz]];
      if (previous) {
        const next = length + Math.hypot(p[0]-a[0],p[1]-a[1]);
        mesh.face([previous[0],previous[1],pair[1],pair[0]], material,
          [[width/2,length],[-width/2,length],[-width/2,next],[width/2,next]]);
        length = next;
      }
      previous = pair;
    }
  }
  function floorQuad(mesh, cx, cz, angle, width, length, y, material) {
    const c = Math.cos(angle), s = Math.sin(angle);
    mesh.face([[-1,1],[1,1],[1,-1],[-1,-1]].map(([i,j]) =>
      [cx+i*width*.5*c+j*length*.5*s, y, cz-i*width*.5*s+j*length*.5*c]),material);
  }
  function building(mesh, b, district) {
    let plan = b.plan;
    if (plan.length < 3) return;
    const cx = plan.reduce((v,p) => v+p[0],0)/plan.length, cz = plan.reduce((v,p) => v+p[1],0)/plan.length;
    const ring = (y,k) => plan.map(([x,z]) => [cx+(x-cx)*k,y,cz+(z-cz)*k]);
    const h = b.height, i = b.index;
    const walls = wall(i%3, [[.65,.68,.63],[.52,.67,.69],[.72,.62,.54],[.68,.64,.60],[.51,.57,.61]][i%5]);
    if (b.tower) {
      // Chamfered glass shaft, stepped shoulders and a rounded silver crown.
      plan = plan.flatMap((p,j) => {
        const q = plan[(j+1)%plan.length];
        return [.17,.83].map(t => [p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);
      });
      const curtain = wall(1,[.47,.69,.73]);
      mesh.rings(ring(0,1),ring(h*.70,1),curtain,roof);
      mesh.rings(ring(h*.70,.96),ring(h*.90,.92),curtain,roof);
      mesh.rings(ring(h*.90,.92),ring(h*.96,.66),solid([.66,.74,.75]));
      mesh.rings(ring(h*.96,.66),ring(h,.18),solid([.78,.83,.81]));
      for (const k of [.70,.90]) mesh.rings(ring(h*k-.65,k===.70?1:.93),ring(h*k,k===.70?1:.93),pearl);
    } else if (b.station) {
      mesh.rings(ring(0,.87),ring(h*.74,.87),glass);
      mesh.rings(ring(h*.74,1),ring(h*.84,1),solid([.33,.65,.66]));
      mesh.rings(ring(h*.84,1),ring(h,.78),solid([.65,.75,.70]));
    } else {
      const rooftop = i%4===0 && h>15 ? 1.2 : 0;
      mesh.rings(ring(0,1),ring(h-rooftop,1),walls,roof);
      if (rooftop) mesh.rings(ring(h-rooftop,.55),ring(h,.55),metal);
    }
    const near = MapData.nearestOnRoute(district.route,[cx,cz]);
    if (near.distance > 53 || h < 5 || (i%2 && !b.station && !b.tower)) return;
    const street = MapData.poseAt(district.route,near.metres);
    // Put the shop sign on the street-facing edge of the inferred envelope.
    let best = Infinity, edge;
    for (let j=0;j<plan.length;j++) {
      const a=plan[j], b=plan[(j+1)%plan.length], d=MapData.lineDistance([street.x,street.z],a,b);
      if (d<best) {best=d;edge=[a,b];}
    }
    const [a,bp]=edge, dx=bp[0]-a[0], dz=bp[1]-a[1], len=Math.hypot(dx,dz);
    if (len<.8) return;
    const nx=-dz/len,nz=dx/len, x=(a[0]+bp[0])*.5,z=(a[1]+bp[1])*.5;
    const at=(t,y,out)=>[x+dx/len*t+nx*out,y,z+dz/len*t+nz*out];
    const span=Math.min(len*.46, b.station||b.tower ? 7 : 3.8);
    const tile=b.station?2:b.tower?4:8+i%6;
    board(mesh,at(-span,3.1,.12),at(span,3.1,.12),Math.min(2.6,h-3.1),tile,true);
    if (!b.station && best>4) {
      mesh.beam(at(0,8,.1),at(0,7.5,2.8),.07,metal);
      board(mesh,at(0,5,.1),at(0,5,2.8),2.7,tile,true);
    }
  }
  function buildWorld(d) {
    const m=new Mesh();
    floorQuad(m,0,0,0,3800,3800,-.08,solid([.26,.33,.33]));
    for (const road of d.roads) {
      if (road.points.length<2) continue;
      if (!road.walk) roadRibbon(m,road.points,road.width+2.6,.024,paving);
      roadRibbon(m,road.points,road.width,road.walk ? .037 : .072,road.walk?solid([.50,.47,.41]):asphalt);
    }
    for (const b of d.buildings) building(m,b,d);
    // Street furniture is authored scenery along the mapped driving line.
    for (let metres=18,i=0;metres<d.route.length;metres+=33,i++) {
      const p=MapData.poseAt(d.route,metres), c=Math.cos(p.angle),s=Math.sin(p.angle);
      const side=i%2 ? 2.75 : -Math.max(3.2,p.width-1.1);
      const x=p.x+c*side,z=p.z-s*side, end=side>0?-1.6:1.6;
      m.box(x,0,z,.16,6.6,.16,metal);
      m.beam([x,6.5,z],[x+c*end,6.85,z-s*end],.075,metal);
      m.box(x+c*end,6.72,z-s*end,.62,.14,.46,amber);
      if (i%3===1) {
        const id=p.english==='Shanghai Street'?7:p.english==='Luen Wan Street'?5:6;
        board(m,[x-c*1.45,3.35,z+s*1.45],[x+c*1.45,3.35,z-s*1.45],.88,id,true);
      }
    }
    for (const [i,stop] of d.stops.entries()) {
      const {x,z,angle}=stop.pose,c=Math.cos(angle),s=Math.sin(angle);
      const px=x+c*2.95,pz=z-s*2.95;
      m.box(px,0,pz,.15,3.65,.15,metal);
      m.box(px,1.05,pz,.19,.75,.19,red);
      board(m,[px-.96*c,2.65,pz+.96*s],[px+.96*c,2.65,pz-.96*s],1.0,2+i,true);
    }
    const junctions=[...d.route.segments.filter(s=>s.road.name_en==='Argyle Street' && s.length>38),d.route.segments[0]];
    for (const seg of junctions) {
      const dx=(seg.b[0]-seg.a[0])/seg.length,dz=(seg.b[1]-seg.a[1])/seg.length,angle=Math.atan2(dx,dz);
      for (let j=-2;j<=2;j++) floorQuad(m,seg.a[0]+dx*(8+j*.98),seg.a[1]+dz*(8+j*.98),
        angle,seg.road.width-.75,.42,.095,solid([.83,.67,.28]));
    }
    return m.finish();
  }
  function busRing(y,w,d,bevel) {
    const x=w/2,z=d/2,k=bevel;
    return [[-x+k,z],[x-k,z],[x,z-k],[x,-z+k],[x-k,-z],[-x+k,-z],[-x,-z+k],[-x,z-k]]
      .map(([a,b])=>[a,y,b]);
  }
  function buildBus() {
    const m=new Mesh(), green=solid([.15,.36,.30]), trim=solid([.72,.76,.69]);
    m.rings(busRing(.42,1.91,6.23,.19),busRing(.77,2.07,6.46,.2),green);
    m.rings(busRing(.77,2.07,6.46,.2),busRing(1.36,2.10,6.48,.19),enamel);
    m.rings(busRing(1.36,2.10,6.48,.19),busRing(2.18,2.04,6.16,.22),glass);
    m.rings(busRing(2.18,2.10,6.25,.2),busRing(2.44,2.02,6.14,.24),red);
    m.rings(busRing(2.44,2.02,6.14,.24),busRing(2.58,1.71,5.77,.23),red);
    for (const side of [-1,1]) {
      for (const z of [-2.85,-1.85,-.85,.15,1.15,2.28,2.85]) m.box(side*1.032,1.35,z,.055,.83,.068,trim);
      m.box(side*1.045,1.20,0,.035,.065,5.93,red);
      for (const z of [-2.06,1.95]) {
        m.beam([side*.93,.46,z],[side*1.075,.46,z],.425,rubber,12);
        m.beam([side*1.077,.46,z],[side*1.084,.46,z],.225,trim,10);
      }
      m.box(side*.75,.85,-3.235,.29,.16,.04,wall(-4,[.94,.13,.065]));
      m.box(side*.76,.92,3.23,.29,.14,.035,pearl);
      m.box(side*1.13,1.79,2.75,.12,.29,.18,metal);
    }
    m.box(0,.56,-3.21,1.84,.14,.14,rubber);
    m.box(1.05,.54,1.78,.012,1.60,.84,rubber);
    board(m,[.74,1.66,-3.19],[-.74,1.66,-3.19],.39,0);
    board(m,[-.74,1.68,3.21],[.74,1.68,3.21],.39,0);
    board(m,[.33,.78,-3.25],[-.33,.78,-3.25],.22,15);
    board(m,[1.06,.81,.74],[1.06,.81,-1.27],.36,1,true);
    return m.finish();
  }
  function buildDoor() {
    const m=new Mesh();
    m.box(1.057,.54,1.78,.05,.82,.85,enamel);
    m.box(1.057,1.36,1.78,.05,.78,.85,glass);
    for(const z of [1.34,2.22]) m.box(1.062,.55,z,.055,1.61,.045,rubber);
    return m.finish();
  }
  function buildPassenger() {
    const m=new Mesh(), jacket=solid([.85,.52,.29]), pants=solid([.14,.22,.29]);
    for(const x of [-.105,.105]) m.box(x,.10,0,.14,.75,.18,pants);
    m.box(0,.80,0,.46,.57,.25,jacket);
    m.box(0,1.39,0,.27,.29,.25,solid([.76,.55,.39]));
    m.box(0,1.63,-.015,.29,.09,.25,rubber);
    m.box(.25,.62,.09,.18,.36,.22,solid([.23,.48,.45]));
    return m.finish();
  }
  return {buildWorld, buildBus, buildDoor, buildPassenger, paintSigns};
});

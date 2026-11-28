(function () {
  'use strict';
  const { railRun:R, railDiorama:D, geography:G, hkScene:S } = Nightline;

  // A one-time axonometric print of the same measured district as the game.
  // Its illuminated line is a map overlay so it stays legible over the roofs.
  function draw(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = 720, h = 276, dpr = Math.min(2,window.devicePixelRatio || 1);
    canvas.width=w*dpr; canvas.height=h*dpr; ctx.scale(dpr,dpr);
    const project = ([x,z], y=0) => [93+0.456*x+0.146*z,183-0.049*x+0.214*z-0.52*y];
    const inside = ([x,z]) => x >= -310 && x <= 1550 && z >= -425 && z <= 320;
    function path(points, close=true) {
      points.forEach(([x,y],i) => { if (i) ctx.lineTo(x,y); else ctx.moveTo(x,y); });
      if (close) ctx.closePath();
    }
    function face(points, color) {
      ctx.beginPath(); path(points); ctx.fillStyle=color; ctx.fill();
    }
    function line(points, color, width) {
      ctx.beginPath(); path(points,false); ctx.strokeStyle=color; ctx.lineWidth=width; ctx.stroke();
    }
    const sky=ctx.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#b5c3c0'); sky.addColorStop(0.43,'#f2c397'); sky.addColorStop(1,'#a3aaa0');
    ctx.fillStyle=sky; ctx.fillRect(0,0,w,h);
    ctx.beginPath(); ctx.arc(586,55,27,0,2*Math.PI); ctx.fillStyle='#ffdfae'; ctx.fill();
    const plate=[[-310,-425],[1550,-425],[1550,320],[-310,320]].map(p=>project(p));
    face(plate,'#859a93');
    face([plate[3],plate[2],[plate[2][0],plate[2][1]+10],[plate[3][0],plate[3][1]+10]],'#536a68');
    for (const park of G.data.parks) {
      if (!inside(R.local(park.ring[0]))) continue;
      face(D.outline(park.ring).map(p=>project(p)),park.kind==='pitch' ? '#94ad8c' : '#728f80');
    }
    for (const road of G.data.roads) {
      if (road.tunnel || !['primary','secondary','tertiary','residential','service'].includes(road.kind)) continue;
      const points=road.points.map(R.local);
      if (!points.some(inside)) continue;
      const wide=road.kind==='primary' || road.kind==='secondary';
      line(points.map(p=>project(p)),wide ? '#d6c6a9' : '#b1b6a6',wide ? 3.5 : 1.35);
    }
    const terrain = S.sourceTerrain(G.data.terrain,R.local);
    const blocks = [];
    for (const building of G.data.buildings) {
      if (building.sourceArea < 115 || !inside(R.local(building.ring[0]))) continue;
      const ring=D.outline(building.ring);
      if (ring.length < 3) continue;
      const profile=D.buildingHeights(building,ring[0],terrain);
      const depth=ring.reduce((sum,[x,z])=>sum+z-x*0.23,0)/ring.length;
      blocks.push({ ring, holes:(building.holes || []).map(D.outline), ...profile, depth });
    }
    blocks.sort((a,b)=>a.depth-b.depth || a.top-b.top);
    for (const {ring,holes,base,top} of blocks) {
      const winding=Math.sign(S.ringArea(ring));
      for (let i=0; i<ring.length; i++) {
        const a=ring[i], b=ring[(i+1)%ring.length];
        const dx=(b[0]-a[0])*winding, dz=(b[1]-a[1])*winding;
        if (-dx-0.32*dz <= 0) continue;
        const shade=dz < 0;
        face([project(a,base),project(b,base),project(b,top),project(a,top)],shade ? '#647e80' : '#ab9e91');
        // Only the larger walls carry engraved floor lines at poster scale.
        if (top-base>20 && Math.abs(dx)>22) {
          for (let floor=base+6; floor<top-2; floor+=7) {
            line([project(a,floor),project(b,floor)],shade ? '#819391' : '#c3af96',0.8);
          }
        }
      }
      ctx.beginPath(); path(ring.map(p=>project(p,top)));
      for (const hole of holes) path(hole.map(p=>project(p,top)));
      ctx.fillStyle=top>42 ? '#dfc6a7' : '#c9c5ab'; ctx.fill('evenodd');
    }
    const route=R.west, routePoint=m=>{const p=route.at(m); return project([p.x,p.z]);};
    const trace=route.points.map(p=>project(p));
    ctx.lineJoin='round';
    line(trace,'#224e48',9); line(trace,'#dff4bc',5); line(trace,'#3e9f71',2);
    for (const m of [route.length*0.33,route.length*0.61]) {
      const [x,y]=routePoint(m);
      line([[x+3,y-4],[x-3,y],[x+4,y+3]],'#153e38',2);
    }
    function disc(x,y,r,color) {
      ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fillStyle=color; ctx.fill();
    }
    for (const gate of route.gates) {
      const [x,y]=routePoint(gate.metres), label=gate.name.replace(' Road',' Rd');
      disc(x,y,4,'#304e47'); disc(x,y,2.3,'#ffd28e');
      ctx.font='600 12px Consolas, monospace'; ctx.textAlign='center';
      ctx.fillStyle='#254842'; ctx.fillRect(x-45,y+9,90,17); ctx.fillStyle='#f9e4c0';
      ctx.fillText(label,x,y+21);
    }
    function station(m,name,english,width,high) {
      const [x,y]=routePoint(m), top=high ? y-70 : y+14;
      line([[x,y],[x,high ? top+42 : top]],'#234b43',1.7);
      disc(x,y,8.2,'#1b5147'); disc(x,y,5.4,'#fff2d4'); disc(x,y,2.4,'#23855c');
      ctx.fillStyle='#173f3d'; ctx.fillRect(x-width/2,top,width,42);
      ctx.fillStyle='#a6daab'; ctx.fillRect(x-width/2,top,3,42);
      ctx.textAlign='center'; ctx.fillStyle='#fff1ce'; ctx.font='bold 16px "Microsoft JhengHei", sans-serif';
      ctx.fillText(name,x,top+18); ctx.fillStyle='#c4dccb'; ctx.font='600 11px Consolas, monospace';
      ctx.fillText(english,x,top+33);
    }
    station(0,'樂富','LOK FU',67,true);
    station(route.length,'九龍塘','KOWLOON TONG',112,false);
    ctx.textAlign='left';
  }
  Nightline.railPrint={draw};
})();

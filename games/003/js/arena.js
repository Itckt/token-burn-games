(function(root,factory){
  const common=typeof module==='object' && module.exports;
  const load = name => common ? require('./' + name + '.js') : root.Rift[name];
  const api=factory(load('math'),load('mesh'),load('battle'),load('signal'),load('coils'),load('place'),
    common ? require('./bus-run') : root.Rift.busRun, common ? require('./bridge-relay') : root.Rift.bridgeRelay);
  if (common) module.exports=api; else (root.Rift=root.Rift||{}).arena=api;
})(globalThis,function(M,mesh,B,Signal,Coils,P,Bus,Bridge) {
  'use strict';
  const {Builder}=mesh;
  const colors=['#5be5e0','#f967ae'];
  const dockZ = laneZ => laneZ + Math.sign(laneZ) * 1.42;
  function cachePosition(cache, age) {
    const dock = dockZ(B.LANES[cache.lane]);
    const from = cache.opensAt === Signal.FIRST ? 0 : -dock;
    const travel = M.clamp(1 - (cache.opensAt - age) / 8, 0, 1);
    const ease = travel * travel * (3 - 2 * travel);
    return [0, .89 + Math.sin(travel * Math.PI) * .88, M.lerp(from, dock, ease)];
  }
  // Extrude a simple footprint with ear-clipped caps. A triangle fan would
  // incorrectly fill the courtyards/notches of the real concave campus blocks.
  function extrudeFootprint(b, points, y0, y1, color, glow=0, {base=true, topColor=color, wallMaterial=glow}={}) {
    const {outline,triangles}=P.triangulate(points);
    const point=(index,y)=>[outline[index][0],y,outline[index][1]];
    for(const [a,c,d] of triangles) {
      b.tri(point(a,y1),point(c,y1),point(d,y1),topColor,glow);
      if(base && y0!==y1)b.tri(point(a,y0),point(d,y0),point(c,y0),color,glow);
    }
    if(y0===y1)return b;
    for(let i=0;i<outline.length;i++) {
      const j=(i+1)%outline.length;
      b.quad(point(i,y0),point(j,y0),point(j,y1),point(i,y1),color,wallMaterial);
    }
    return b;
  }
  function strip(b, points, width, y, color, glow=0) {
    for(let i=1;i<points.length;i++) {
      const a=points[i-1],c=points[i],dx=c[0]-a[0],dz=c[1]-a[1],length=Math.hypot(dx,dz);
      if(length<1e-7)continue;
      const nx=-dz/length*width/2,nz=dx/length*width/2;
      b.quad([a[0]+nx,y,a[1]+nz],[c[0]+nx,y,c[1]+nz],[c[0]-nx,y,c[1]-nz],[a[0]-nx,y,a[1]-nz],color,glow);
    }
  }
  function edge(b,a,c,width,y,color,glow=0){strip(b,[a,c],width,y,color,glow);}
  function city(seed=842) {
    const b=new Builder(),rand=M.seeded(seed),ground=P.GROUND_Y,box=P.bounds;
    const center=[(box.minX+box.maxX)/2,(box.minZ+box.maxZ)/2];
    b.box(center[0],ground-.15,center[1],box.maxX-box.minX+1.2,.30,box.maxZ-box.minZ+1.2,'#7b827d',.28,.035);
    // Campus boundaries, gardens, the real athletics track and its actual
    // infield are separate sourced polygons. Their colours are illustrative.
    const ordered=[...P.AREAS].sort((a,c)=>{
      const order={campus:0,sports:1,area:2,plaza:3,track:4,infield:5};
      return (order[a.kind]??2)-(order[c.kind]??2);
    });
    for(const area of ordered) {
      const color=area.kind==='track'?'#9f635a':area.kind==='infield'?'#66886b':area.kind==='campus'?'#adb0a5':
        area.kind==='sports'?'#799376':area.kind==='plaza'?'#b1ada2':area.sport==='tennis'?'#679d92':
        area.sport==='basketball'?'#b18570':area.sport==='soccer'?'#648c65':'#6e8b6f';
      const level=area.kind==='infield'?.065:area.kind==='track'?.06:area.sport?.07:area.kind==='campus'?.012:.025;
      extrudeFootprint(b,area.outline,ground+level,ground+level,color);
    }
    // The narrow road ribbons follow the source coordinates. No empty
    // rectangle is cut through real buildings for the foreground game board.
    for(const path of P.PATHS)strip(b,path.points,path.width,ground+.075,'#c0bbb0');
    for(const road of P.ROADS) {
      if(road.height===0 && !road.highway.startsWith('trunk'))strip(b,road.points,road.width+.18,road.y-.006,'#bbb8aa');
      strip(b,road.points,road.width,road.y,'#545c5b');
      if(road.height>0) {
        for(let i=1;i<road.points.length;i++) {
          const a=road.points[i-1],c=road.points[i],dx=c[0]-a[0],dz=c[1]-a[1],length=Math.hypot(dx,dz);
          if(length<.05)continue;
          b.group((a[0]+c[0])/2,road.y-.07,(a[1]+c[1])/2,Math.atan2(dx,dz),0,0,g=>g.box(0,0,0,road.width,.13,length,'#858983'));
        }
      }
      // Lane markings use the mapped centreline and tagged number of lanes;
      // dash dimensions and lane widths are explicitly illustrative.
      for(let i=1;i<road.points.length;i++) {
        const a=road.points[i-1],c=road.points[i],dx=c[0]-a[0],dz=c[1]-a[1],length=Math.hypot(dx,dz);
        if(length<.09)continue;
        const ux=dx/length,uz=dz/length,nx=-uz,nz=ux;
        const lines=Math.max(1,Math.min(3,road.lanes-1));
        for(let lane=1;lane<=lines;lane++) {
          const off=(lane/(lines+1)-.5)*road.width;
          for(let t=.08;t<length;t+=.42) {
            const end=Math.min(length,t+.17);
            edge(b,[a[0]+ux*t+nx*off,a[1]+uz*t+nz*off],[a[0]+ux*end+nx*off,a[1]+uz*end+nz*off],.012,road.y+.003,'#e5dfc7');
          }
        }
      }
    }
    for(const crossing of P.CROSSINGS) {
      if(!crossing.marked||!crossing.along)continue;
      const [ux,uz]=crossing.along,nx=-uz,nz=ux;
      const half=crossing.width/2;
      for(let t=-.095;t<=.096;t+=.0475) {
        edge(b,[crossing.x+ux*t-nx*half,crossing.z+uz*t-nz*half],
          [crossing.x+ux*t+nx*half,crossing.z+uz*t+nz*half],.025,ground+.048,'#ead36c');
      }
      if(crossing.signal) {
        const px=crossing.x+nx*(half+.06),pz=crossing.z+nz*(half+.06);
        b.box(px,ground+.085,pz,.020,.17,.020,'#56635f');
        b.box(px,ground+.18,pz,.055,.09,.035,'#35433e',.006);
        b.box(px,ground+.195,pz+.020,.022,.025,.012,'#8bc99a',0,0,.8);
      }
    }
    // Draw the source track's outer and inner edges, not a guessed oval.
    for(const area of P.AREAS.filter(a=>a.kind==='track'||a.kind==='infield')) {
      strip(b,[...area.outline,area.outline[0]],.015,ground+.074,'#e0d7c1');
    }
    for(const pitch of P.AREAS.filter(a=>a.sport==='soccer')) {
      const p=pitch.outline;
      strip(b,[...p,p[0]],.033,ground+.081,'#e6e4cb');
      if(p.length===4) {
        const lengths=p.map((a,i)=>P.distanceMeters(a,p[(i+1)%4]));
        const long=lengths.indexOf(Math.max(...lengths));
        const a=p[long],c=p[(long+1)%4],d=p[(long+2)%4],e=p[(long+3)%4];
        edge(b,[(a[0]+c[0])/2,(a[1]+c[1])/2],[(d[0]+e[0])/2,(d[1]+e[1])/2],.033,ground+.082,'#e6e4cb');
        const radius=.4575,ring=[];
        for(let i=0;i<=32;i++)ring.push([pitch.x+Math.cos(i/32*M.TAU)*radius,pitch.z+Math.sin(i/32*M.TAU)*radius]);
        strip(b,ring,.033,ground+.082,'#e6e4cb');
      }
    }
    for(const building of P.BUILDINGS) {
      const h=building.height,roof=ground+h,outline=building.outline;
      const palette = building.district==='hsh' ? ['#d0c8bd','#c6afa9','#b9c2b7'] :
        building.district==='shaw' ? ['#bbbbaa','#b9c1b2','#c2b8a6'] : ['#b2b4a9','#a6ada9','#bbafa6'];
      const floors = Math.max(1, Math.round(building.levels || h*P.METERS_PER_UNIT/3.4));
      // Negative material values encode floors per world unit. The city shader
      // shades the panes on these walls without separate window polygons.
      extrudeFootprint(b,outline,ground+.025,roof,palette[Math.floor(rand()*palette.length)],0,
        {base:false,topColor:building.district==='hsh'?'#c3b8ac':'#8d9892',wallMaterial:-floors/h});
    }
    for(const bridge of P.BRIDGES) {
      const points=bridge.points,y=bridge.y;
      for(let i=1;i<points.length;i++) {
        const a=points[i-1],c=points[i],dx=c[0]-a[0],dz=c[1]-a[1],length=Math.hypot(dx,dz);
        if(length<.03)continue;
        b.group((a[0]+c[0])/2,y,(a[1]+c[1])/2,Math.atan2(dx,dz),0,0,g=>{
          g.box(0,-.026,0,bridge.width,.052,length,'#a9b0a4');
          for(const side of [-1,1]) {
            g.box(side*bridge.width*.48,.044,0,.012,.075,length,'#82948e');
            g.box(side*bridge.width*.48,.087,0,.016,.012,length,'#d4c6ab',0,0,.55);
          }
        });
      }
      for(const [x,z] of [points[0],points[points.length-1]])b.box(x,ground+(y-ground)/2,z,.045,y-ground,.045,'#9da79a');
    }
    for(const stop of P.STOPS) {
      b.box(stop.x,ground+.065,stop.z,.015,.13,.015,'#596a60');
      b.box(stop.x,ground+.145,stop.z,.070,.045,.012,'#dcc99b',.004);
      if(stop.shelter)b.box(stop.x+.07,ground+.16,stop.z,.18,.018,.09,'#879b90',.012);
    }
    // A few stylised trees within mapped garden/grass polygons communicate the
    // landscape. Their individual positions and heights are not survey claims.
    let trees=0;
    for(const area of P.AREAS.filter(a=>a.kind==='area'&&!a.sport)) {
      const xs=area.outline.map(p=>p[0]),zs=area.outline.map(p=>p[1]);
      for(let x=Math.min(...xs)+.18;x<Math.max(...xs);x+=.58)for(let z=Math.min(...zs)+.18;z<Math.max(...zs);z+=.58) {
        if(trees>=90||!P.contains([x,z],area.outline)||P.BUILDINGS.some(a=>P.contains([x,z],a.outline)))continue;
        b.cylinder(x,ground+.10,z,.018,.014,.20,5,'#6b6a51');
        b.cylinder(x,ground+.27,z,.15,.07,.24,7,'#66866b');
        trees++;
      }
    }
    const nx=box.maxX-.65,nz=box.minZ+.73;
    b.tri([nx,ground+.035,nz-.28],[nx-.12,ground+.035,nz+.15],[nx+.12,ground+.035,nz+.15],'#d8ddd0');
    return b.finish();
  }
  const maxHeight=Math.max(...P.BUILDINGS.map(building=>building.height));
  function districtCamera(width,height,view=0) {
    const aspect=Math.max(1,width)/Math.max(1,height),blend=M.clamp(view,0,1);
    const pitch=M.lerp(.83,Math.PI/2-.002,blend),box=P.bounds;
    const target=[(box.minX+box.maxX)/2,P.GROUND_Y+maxHeight*.2,(box.minZ+box.maxZ)/2];
    const eye=[target[0],target[1]+80*Math.sin(pitch),target[2]+80*Math.cos(pitch)];
    const viewMatrix=M.lookAt(eye,target);
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
    for(const x of [box.minX-.7,box.maxX+.7])for(const z of [box.minZ-.7,box.maxZ+.7])for(const y of [P.GROUND_Y-.3,P.GROUND_Y+maxHeight+.2]) {
      const [u,v]=M.transformPoint(viewMatrix,[x,y,z]);
      left=Math.min(left,u);right=Math.max(right,u);bottom=Math.min(bottom,v);top=Math.max(top,v);
    }
    const cx=(left+right)/2,cy=(bottom+top)/2,halfH=Math.max((top-bottom)/2,(right-left)/2/aspect)+.55;
    const vp=M.multiply(M.ortho(cx-halfH*aspect,cx+halfH*aspect,cy-halfH,cy+halfH,.1,180),viewMatrix);
    return {vp,inverse:M.inverse(vp),eye,target};
  }

  function busRoad() {
    const b = new Builder(), y = P.GROUND_Y + .051;
    for (let meters = 4; meters <= Bus.finishMeters + 6; meters += 10) {
      const p = Bus.poseAt(meters);
      b.group(p.x, y, p.z, p.yaw, 0, 0, g => {
        const tip = [0, 0, .094];
        g.tri([-.047,0,-.012], tip, [0,0,.034], '#f7bc61', .68);
        g.tri([0,0,.034], tip, [.047,0,-.012], '#f7bc61', .68);
      });
    }
    return b.finish();
  }
  function busCamera(width, height, meters, overview) {
    const aspect = Math.max(1,width) / Math.max(1,height);
    let focus = Bus.centerAt(Math.min(meters + 12, Bus.finishMeters)), halfH = Math.max(1.75, 1.55 / aspect);
    if (overview) {
      const box = Bus.bounds;
      focus = {x:(box.minX + box.maxX)/2, z:(box.minZ + box.maxZ)/2};
      halfH = Math.max((box.maxZ-box.minZ)/2 + 1.3, ((box.maxX-box.minX)/2 + 1.4)/aspect);
    }
    const target = [focus.x, P.GROUND_Y + .12, focus.z];
    const eye = [focus.x, target[1] + 36, focus.z + (overview ? 5 : 12)];
    const vp = M.multiply(M.ortho(-halfH*aspect, halfH*aspect, -halfH, halfH, .1, 90), M.lookAt(eye,target));
    return {vp, inverse:M.inverse(vp), eye, target};
  }

  // Fit the real course between the two fictional tactical lanes. The same
  // rotation and uniform scale apply to roads, buildings, gates and packets.
  const start = Bridge.path[0], finish = Bridge.path.at(-1);
  const courseYaw = Math.atan2(finish.z-start.z, finish.x-start.x);
  const courseScale = 13.6/Math.hypot(finish.x-start.x, finish.z-start.z);
  const districtToBoard = M.multiply(M.translation(-6.8,-.47,0),
    M.multiply(M.rotationY(courseYaw), M.multiply(M.scaling(courseScale,courseScale,courseScale),
      M.translation(-start.x,-P.GROUND_Y,-start.z))));
  const boardToDistrict = M.inverse(districtToBoard);
  function relayCityCamera(tactical) {
    return {vp:M.multiply(tactical.vp,districtToBoard), eye:M.transformPoint(boardToDistrict,tactical.eye)};
  }
  function relayCourse() {
    const b = new Builder(), points = Bridge.path.map(p=>[p.x,p.z]), y = Bridge.deckHeight+.047;
    strip(b,points,.28,y,'#18393d');
    strip(b,points,.145,y+.006,'#bbd5bd',.52);
    for (const [x,z] of points) b.cylinder(x,y+.004,z,.075,.075,.012,8,'#bbd5bd',.52);
    for (let m=12; m<Bridge.finishMeters; m+=20) {
      const p=Bridge.centerAt(m), q=Bridge.centerAt(m+1);
      b.group(p.x,y+.02,p.z,Math.atan2(q.x-p.x,q.z-p.z),0,0,g=>{
        g.tri([-.12,0,-.10],[0,0,.16],[.12,0,-.10],'#ffcd73',.95);
      });
    }
    return b.finish();
  }
  function relayGate() {
    const b=new Builder();
    b.cylinder(0,.038,0,.26,.22,.076,8,'#35494c');
    b.cylinder(0,.088,0,.21,.17,.032,8,'#ffffff',.95);
    b.cylinder(0,.21,0,.064,.049,.23,6,'#405454');
    b.cylinder(0,.38,0,.15,.03,.16,6,'#fff5d0',.92);
    return b.finish();
  }
  function relayBoard() {
    const b=new Builder();
    for (const z of B.LANES) {
      b.box(0,-.12,z,18.5,.46,2.06,'#25383e',.27,.07);
      b.box(0,.132,z,18.35,.045,1.96,'#3a5359',.24);
      for (const team of [0,1]) {
        const side=team?1:-1, accent=colors[team];
        for (const edge of [-1,1]) {
          b.box(side*4.6,.10,z+edge*.95,8.9,.16,.095,'#2b4248',.025);
          for (let i=0;i<6;i++) {
            b.box(side*(.55+1.54*i),.194,z+edge*.95,.89,.035,.047,accent,.012,0,.83);
          }
        }
        b.cylinder(side*B.TOWER_X,.191,z,1.20,1.12,.11,8,'#344249',.06,Math.PI/8);
        b.cylinder(side*B.TOWER_X,.25,z,1.10,1.07,.038,8,'#79908e',.12,Math.PI/8);
        for (let i=0;i<8;i++) {
          const x=side*(.4+i*.77);
          b.box(x,.161,z,.35,.01,.028,'#a1afaa');
          b.box(x,-.63,z,.081,.83,.72,'#526765');
        }
      }
    }
    // The crosswalk marks the existing A/B transfer action.
    b.box(0,-.09,0,.67,.10,2.45,'#425757',.07);
    for (let i=-4;i<=4;i++) b.box(0,-.032,i*.24,.51,.017,.068,'#c4d1bf');
    return b.finish();
  }
  function relaySensor() {
    const b=new Builder();
    for (const side of [-1,1]) {
      b.box(0,.10,side*.91,.24,.20,.12,'#364749',.02);
      b.box(0,.215,side*.91,.21,.03,.10,'#ffffff',.016,0,1);
    }
    for (let i=-3;i<=3;i++) b.box(0,.018,i*.23,.075,.02,.15,'#ffffff',.01,0,.93);
    return b.finish();
  }

  function board() {
    const b=new Builder(), rand=M.seeded(57);
    const purples=['#48405a','#443c57','#49415e','#413b55','#4b415d'];
    const pick=a=>a[Math.floor(rand()*a.length)];
    // The open center channel exposes the illuminated machinery below the bridges.
    b.box(0,-.83,0,18.80,.43,8.91,'#252036',.90,.13);
    b.box(0,-.63,0,18.95,.12,8.98,'#825294',.88,.035,.16);
    b.box(0,-.51,0,18.88,.22,8.91,'#392c4d',.87,.06);
    b.box(0,-.43,0,1.57,.09,8.81,'#51386a',.18);
    for (const x of [-.41,-.22,.22,.41]) b.box(x,-.367,0,.044,.04,8.75,'#bc68d3',0,0,.68);
    for (let i=-7;i<=7;i++) b.box(0,-.34,i*.57,1.29,.07,.085,'#784a93',.018);
    for (let team=0;team<2;team++) {
      const s=team===0?-1:1, cx=s*4.92, accent=colors[team], trim=team?'#a44b78':'#367e87';
      b.box(cx,-.32,0,8.84,.54,8.78,'#3d324e',.57,.11);
      b.box(cx,-.095,0,8.81,.18,8.77,'#6d587e',.56,.055);
      b.box(cx,-.009,0,8.73,.084,8.69,'#39314b',.55,.026);
      for (let col=0;col<7;col++) for (let row=0;row<7;row++) {
        if ((col===6) && (row===0||row===6)) continue;
        b.box(s*(1.21+col*1.19),.043,(row-3)*1.20,1.167,.035,1.174,pick(purples),.036,.008);
      }
      for (const front of [-1,1]) {
        const z=front*4.19;
        b.box(cx,.11,z,7.74,.16,.23,'#746583',.075,.04);
        for (let i=0;i<4;i++) {
          const x=s*(1.62+i*1.93);
          b.box(x,.202,z,1.60,.035,.058,accent,.014,0,.81);
          b.box(x,-.32,front*4.405,1.53,.18,.10,'#26223a',.034,.026);
          b.box(x,-.31,front*4.463,1.07,.050,.017,accent,0,0,.89);
          b.box(x-.68,-.32,front*4.466,.086,.093,.018,trim);
        }
        for (const x of [s*.86,s*8.89]) {
          b.box(x,.17,front*3.89,.55,.28,.62,'#5d526d',.09,.055);
          b.box(x,.32,front*3.89,.40,.08,.43,trim,.08,.02);
          b.box(x,.368,front*3.89,.22,.028,.24,accent,.045,0,1);
        }
      }
      b.box(s*9.05,.135,0,.22,.20,6.84,'#746381',.075,.04);
      for (const z of [-2.4,0,2.4]) b.box(s*9.05,.245,z,.069,.025,1.52,accent,0,0,.77);
      for (const z of B.LANES) {
        b.box(s*4.52,.082,z,7.87,.062,2.27,'#332f47',.23,.02);
        for (let i=0;i<7;i++) {
          const x=s*(1.15+i*1.06);
          b.box(x,.128,z,1.033,.043,1.89,team?pick(['#655066','#695367','#634e63']):pick(['#4c5968','#515d6c','#505665']),.036,.009);
          if (i>4) continue;
          b.box(x,.155,z,.31,.014,.039,'#968497');
          for (const edge of [-1,1]) b.box(x,.16,z+edge*.88,.38,.019,.035,'#8a788a');
        }
        for (const edge of [-1,1]) {
          b.box(s*4.44,.129,z+edge*1.07,7.57,.082,.077,trim,.02,.01);
          for (let i=0;i<4;i++) b.box(s*(1.38+i*1.74),.180,z+edge*1.07,1.35,.018,.043,accent,0,0,.58);
        }
        // A pair of inset chevrons marks the direction of deployment.
        for (const x of [s*4.70,s*4.98]) for (const edge of [-1,1]) {
          b.group(x,.165,z+edge*.15,-edge*s*.55,0,0,g=>g.box(0,0,0,.082,.018,.38,accent));
        }
        b.cylinder(s*B.TOWER_X,.135,z,1.28,1.20,.16,8,'#383042',0,Math.PI/8);
        b.cylinder(s*B.TOWER_X,.223,z,1.19,1.17,.028,8,trim,.24,Math.PI/8);
        b.cylinder(s*B.TOWER_X,.246,z,1.10,1.10,.044,8,'#514554',0,Math.PI/8);
      }
      for (const x of [s*3.2,s*6.95]) {
        b.box(x,.091,0,1.63,.064,.57,'#302c40',.12,.02);
        for (let i=0;i<7;i++) b.group(x-.57+i*.185,.139,0,-.32,0,0,g=>g.box(0,0,0,.070,.026,.38,'#65596e'));
      }
      for (const front of [-1,1]) for (let i=0;i<3;i++) {
        const x=s*(2.22+i*2.34), z=front*3.68;
        b.box(x,.089,z,1.09,.041,.23,'#332f42',.055);
        for (let k=0;k<3;k++) b.group(x+(k-1)*.22,.117,z,-.46,0,0,g=>g.box(0,0,0,.080,.017,.16,'#ab8c83'));
      }
    }
    for (const z of B.LANES) {
      b.box(0,-.075,z,2.15,.39,2.38,'#3c324f',.16,.07);
      b.box(0,.105,z,2.11,.11,2.27,'#7a6687',.12,.028);
      for (let i=-3;i<=3;i++) b.box(i*.282,.18,z,.246,.055,1.94,i%2?'#5f536e':'#6f5e78',.032,.011);
      for (const edge of [-1,1]) {
        b.box(0,.24,z+edge*1.09,2.20,.21,.16,'#65506f',.046,.035);
        b.box(0,.36,z+edge*1.09,1.32,.039,.09,'#d8a3e4',.018,0,.70);
        for (const x of [-.91,.91]) b.box(x,.36,z+edge*1.09,.23,.055,.15,x<0?colors[0]:colors[1],.026,0,.83);
      }
      const dock = dockZ(z);
      b.box(0, .19, dock, 1.26, .20, .60, '#514451', .13, .04);
      b.box(0, .30, dock, 1.13, .064, .48, '#ad8158', .10, .018);
      b.cylinder(0, .36, dock, .23, .20, .07, 6, '#ffcf80', .75);
      for (const end of [-1, 1]) {
        b.box(end * .49, .42, dock, .13, .22, .33, '#7f685f', .04, .02);
        b.box(end * .49, .55, dock, .105, .045, .23, '#ffe3a2', .02, 0, .85);
      }
    }
    // A narrow lit footbridge makes the interchange between the two lanes visible.
    // It remains outside the deployment picking area, so the gap is never a trap.
    b.box(0,.078,0,1.17,.18,2.21,'#394955',.075,.025);
    for (const x of [-.55,.55]) b.box(x,.192,0,.045,.045,2.12,'#839992',.008,0,.15);
    for (let i=-2;i<=2;i++) b.box(0,.182,i*.40,.88,.019,.070,'#a4b6a6',.008,0,.12);
    b.box(0,.198,0,.052,.018,2.15,'#8ff5d7',.008,0,.42);
    b.cylinder(0,-.19,0,.82,.75,.27,8,'#493455',0,Math.PI/8);
    b.cylinder(0,-.035,0,.63,.63,.07,8,'#dd8ee7',.68,Math.PI/8);
    b.cylinder(0,.035,0,.53,.45,.085,8,'#5d4975',0,Math.PI/8);
    b.cylinder(0,.09,0,.29,.25,.055,4,'#bc8fda',.46);
    return b.finish();
  }
  function camera(width,height,view=0,drift=0) {
    const aspect=Math.max(1,width)/Math.max(1,height), yaw=M.lerp(.31,.045,view)+drift, pitch=M.lerp(.555,1.105,view);
    const nearWidth=Math.cos(yaw)*9.55+Math.sin(yaw)*4.7;
    const nearDepth=(Math.sin(yaw)*9.55+Math.cos(yaw)*4.7)*Math.sin(pitch);
    const halfH=Math.max((nearWidth+1.08)/aspect,nearDepth+1.26);
    const target=[0,.47,0];
    const eye=[32*Math.sin(yaw)*Math.cos(pitch),target[1]+32*Math.sin(pitch),32*Math.cos(yaw)*Math.cos(pitch)];
    const vp=M.multiply(M.ortho(-halfH*aspect,halfH*aspect,-halfH,halfH,.1,92),M.lookAt(eye,target));
    return {vp,inverse:M.inverse(vp),eye};
  }
  function pickLane(point) {
    if (!point || !Number.isFinite(point[0]) || !Number.isFinite(point[2])) return null;
    if (Math.abs(point[0])>9.42 || Math.abs(point[2])>4.43 || Math.abs(point[2])<.57) return null;
    return point[2]<0?0:1;
  }
  function pickSite(point) {
    const lane = pickLane(point);
    return lane === null ? null : {lane, socket:Coils.nearestSocket(point[0])};
  }
  function portraitCamera(vertices,aspect) {
    const eye=[6.75,4.6,7.65], view=M.lookAt(eye,[0,1.27,0]);
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
    for (let i=0;i<vertices.length;i+=mesh.STRIDE) {
      const [x,y]=M.transformPoint(view,[vertices[i],vertices[i+1],vertices[i+2]]);
      left=Math.min(left,x);right=Math.max(right,x);
      bottom=Math.min(bottom,y);top=Math.max(top,y);
    }
    const cx=(left+right)/2, cy=(bottom+top)/2;
    const halfH=Math.max(top-bottom,(right-left)/aspect)*.55, halfW=halfH*aspect;
    const vp=M.multiply(M.ortho(cx-halfW,cx+halfW,cy-halfH,cy+halfH,.1,30),view);
    return {vp,eye};
  }
  return {board,city,camera,districtCamera,busRoad,busCamera,relayCityCamera,districtToBoard,relayCourse,relayBoard,relayGate,relaySensor,
    extrudeFootprint,pickLane,pickSite,portraitCamera,cachePosition};
});

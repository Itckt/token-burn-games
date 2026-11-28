(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(
    require('./math.js'),require('./mesh.js'),require('./architecture.js'),
    require('./harbour-data.js'),require('./harbour-places.js'));
  else root.Atlas.harbourWorld = factory(root.Atlas.math,root.Atlas.mesh,
    root.Atlas.architecture,root.Atlas.harbourData,root.Atlas.harbourPlaces);
})(globalThis, function (M,G,A,data,places) {
  'use strict';
  const {MAT}=G;
  const C={paving:'#c9c7bb',edge:'#a7a99e',granite:'#d0c9b9',brick:'#a2624b',
    ivory:'#eee9d8',tile:'#d7b4a4',glass:'#547e88',metal:'#657d7b',green:'#286b51',wood:'#9b7e57'};

  function flat(m,x,z,w,d,y,color,mat=MAT.stone) {
    m.face([[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],[x-w/2,y,z-d/2]],color,mat,[0,1,0]);
  }
  function strip(m,a,b,width,y,color,mat=MAT.stone) {
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    if (!length) return;
    const ux=-dz/length*width/2,uz=dx/length*width/2;
    m.face([[a[0]+ux,y,a[1]+uz],[a[0]-ux,y,a[1]-uz],
      [b[0]-ux,y,b[1]-uz],[b[0]+ux,y,b[1]+uz]],color,mat,[0,1,0]);
  }
  function dome(m,x,y,z,rx,ry,rz,color,segments=32,levels=10) {
    // A real hemisphere/ellipsoid, with a single pole rather than degenerate quads.
    const at=(a,t)=>[x+Math.cos(a)*rx*Math.cos(t),y+ry*Math.sin(t),z+Math.sin(a)*rz*Math.cos(t)];
    for (let k=0;k<levels;k++) for(let i=0;i<segments;i++) {
      const a=i*M.TAU/segments,b=(i+1)*M.TAU/segments,t=k*Math.PI/2/levels,q=(k+1)*Math.PI/2/levels;
      const p=at(a,t),r=at(b,t),out=[Math.cos((a+b)/2),.45,Math.sin((a+b)/2)];
      const tint=G.tint(color,.985+.015*Math.cos(a*3));
      if(k===levels-1) m.face([p,r,[x,y+ry,z]],tint,MAT.stone,out);
      else m.face([p,r,at(b,q),at(a,q)],tint,MAT.stone,out);
    }
  }
  function ring(m,x,y,z,r,height,sides,color,phase=0,mat=MAT.stone) {
    m.beam([x,y,z],[x,y+height,z],r,r,sides,color,mat,phase);
  }
  function front(world,x,z,width,height,words,color=C.green,y=2.8) {
    const f=A.facade(world,x,z,0,1);
    f.piece(0,y,0,width,height,.12,color);
    f.sign(0,y,.069,width-.18,height-.12,words,'light');
  }
  function roofShelter(world,x,z,w,d,y) { world.shelters.push({x,z,w,d,height:y}); }
  function body(world,id,f,color,height) {
    const {cx:x,cz:z,width:w,depth:d}=f;
    world.footprint(x,z,w,d,id);
    world.block(x,z,w,d);
    world.mesh.box(x,height/2,z,w,height,d,color);
  }

  function clock(world,f) {
    const m=world.mesh,x=f.cx,z=f.cz,w=Math.min(f.width,9.6),d=Math.min(f.depth,9.6);
    world.footprint(x,z,w+.5,d+.5,'clock');world.block(x,z,w+.5,d+.5);
    m.box(x,.45,z,w+.5,.9,d+.5,C.granite);
    m.box(x,15.55,z,w,30.2,d,C.brick,MAT.brick);
    for (const [nx,nz,span] of [[0,1,w],[1,0,d],[0,-1,w],[-1,0,d]]) {
      const face=A.facade(world,x+nx*w/2,z+nz*d/2,nx,nz);
      for(const edge of [-1,1]) face.piece(edge*(span/2-.28),15.7,.10,.50,30.1,.21,C.granite);
      for(const level of [4.2,8.7,13.2,17.7,22.2]) {
        face.piece(0,level,.09,1.56,2.52,.20,C.granite);
        face.piece(0,level,.20,1.05,2.04,.035,'#526c67',MAT.glass);
        face.piece(0,level,.23,.075,2.04,.025,'#b9b8a8');
        m.face([face.point(-.88,level+1.32,.10),face.point(.88,level+1.32,.10),
          face.point(0,level+1.95,.10)],C.granite,MAT.stone,face.normal);
      }
      const y=27.65;
      for(const [radius,out,color] of [[2.05,.23,C.granite],[1.84,.30,'#e8e4d6']]) {
        m.beam(face.point(0,y,out-.07),face.point(0,y,out),radius,radius,48,color);
      }
      for(let i=0;i<12;i++) {
        const a=i*Math.PI/6,ss=Math.sin(a),cc=Math.cos(a),inner=i%3?1.56:1.42;
        m.beam(face.point(ss*inner,y+cc*inner,.324),face.point(ss*1.71,y+cc*1.71,.324),
          i%3?.027:.045,i%3?.027:.045,4,'#303d3c');
      }
      world.clockFaces.push({center:face.point(0,y,.35),right:face.tangent,up:[0,1,0],normal:face.normal,radius:1.71});
      m.beam(face.point(0,y,.34),face.point(0,y,.39),.13,.13,12,'#454c44');
      face.piece(0,30.56,.17,span+.53,.48,.42,C.granite);
    }
    ring(m,x,30.9,z,5.28,.62,8,C.ivory,Math.PI/8);
    ring(m,x,31.52,z,4.4,7.25,8,C.brick,Math.PI/8,MAT.brick);
    for(let i=0;i<8;i++) {
      const a=i*M.TAU/8,xx=x+Math.sin(a)*4.13,zz=z+Math.cos(a)*4.13;
      m.beam([xx,31.6,zz],[xx,38.5,zz],.25,.23,8,C.granite);
    }
    ring(m,x,38.77,z,4.63,.53,8,C.ivory,Math.PI/8);
    ring(m,x,39.3,z,3.85,1.3,16,C.granite);
    dome(m,x,40.6,z,3.85,3.4,3.85,'#a0a69a',24,8);
    m.beam([x,44,z],[x,51,z],.105,.025,8,'#686e6b');
    for (const s of [-1,1]) m.beam([x+s*.75,42.75,z],[x,46.4,z],.043,.043,5,'#69716e');
    world.landmarkGeometry.clock={bodyHeight:44,lightningRod:7,top:51,modelFootprint:[w,d],
      source:'amo-clock',studyTarget:[x-.7,28.2,z+d/2+.30]};
    front(world,x,z+d/2+.45,3.5,.66,'前九廣鐵路鐘樓|Clock Tower','#4c574e',1.3);
  }

  function culture(world,f) {
    const {cx:x,cz:z,width:w,depth:d}=f,m=world.mesh;
    world.footprint(x,z,w,d,'culture');world.block(x,z,w,d);
    // Faceted curved wings follow the published silhouette, not a claimed
    // engineering survey. The footprint and height estimates live in the data.
    const height=f.height||35,roof=(u,v)=>9+(height-9)*Math.pow(Math.abs(u),1.5)+3*(1-v*v);
    const at=(u,v)=>[x+u*w/2,roof(u,v),z+v*d/2];
    const across=28,depth=8;
    for(let i=0;i<across;i++) for(let j=0;j<depth;j++) {
      const u=-1+2*i/across,q=-1+2*(i+1)/across,v=-1+2*j/depth,r=-1+2*(j+1)/depth;
      m.face([at(u,v),at(u,r),at(q,r),at(q,v)],G.tint(C.tile,.985+(i%3)*.012),MAT.stone,[0,1,0]);
    }
    for(const v of [-1,1]) for(let i=0;i<across;i++) {
      const u=-1+2*i/across,q=-1+2*(i+1)/across,a=at(u,v),b=at(q,v);
      m.face([[a[0],0,a[2]],[b[0],0,b[2]],b,a],C.tile,MAT.brick,[0,0,v]);
      m.beam(a,b,.11,.11,6,'#ead4c1');
    }
    for(const u of [-1,1]) for(let j=0;j<depth;j++) {
      const v=-1+2*j/depth,r=-1+2*(j+1)/depth,a=at(u,v),b=at(u,r);
      m.face([[a[0],0,a[2]],[b[0],0,b[2]],b,a],C.tile,MAT.brick,[u,0,0]);
    }
    const face=A.facade(world,x,z+d/2+.02,0,1);
    face.piece(0,2.8,.06,w*.56,5.1,.12,C.glass,MAT.glass);
    for(let i=-5;i<=5;i++) face.piece(i*w*.045,2.8,.14,.23,5.4,.22,'#d8c4b2');
    face.piece(0,5.7,2.5,w*.65,.42,5.1,C.ivory);
    roofShelter(world,x,z+d/2+2.5,w*.65,5.1,5.91);
    face.sign(0,6.88,.10,18,1.55,'香港文化中心|HONG KONG CULTURAL CENTRE','ink');
    world.landmarkGeometry.culture={estimatedHeight:height,profile:'curved-wing',source:'hkcc-profile'};
  }

  function space(world,f) {
    const {cx:x,cz:z,width:w,depth:d}=f,m=world.mesh;
    const rx=Math.min(w*.31,23),rz=Math.min(d*.46,22),height=f.height||20;
    const dx=x+w*.18;
    world.footprint(x,z,w,d,'space');world.round(dx,z,Math.max(rx,rz)+.45);
    const westWidth=w*.42,westX=x-w*.29;
    world.block(westX,z,westWidth,d*.86);
    m.box(westX,4.75,z,westWidth,9.5,d*.86,'#d3cbc0');
    m.box(westX,9.7,z,westWidth+.35,.4,d*.86+.35,C.ivory);
    ring(m,dx,0,z,Math.max(rx,rz),1.6,48,'#d1d0c4');
    dome(m,dx,1.6,z,rx,height-1.6,rz,'#ececdf',48,16);
    const frontZ=z+d*.43+.1;
    front(world,westX,frontZ,Math.min(20,westWidth-.4),1.5,'香港太空館|HONG KONG SPACE MUSEUM','#416a74',4.5);
    roofShelter(world,westX,frontZ+1.7,westWidth,3.4,3.4);
    m.box(westX,3.2,frontZ+1.7,westWidth,.4,3.4,C.ivory);
    // A centroid on a visible NORTHWEST dome triangle, towards the authored
    // north-side lookout. It cannot accidentally target the hidden hemisphere.
    const at=(i,k)=>{const a=i*M.TAU/48,t=k*Math.PI/2/16;
      return [dx+Math.cos(a)*rx*Math.cos(t),1.6+(height-1.6)*Math.sin(t),z+Math.sin(a)*rz*Math.cos(t)];};
    const triangle=[at(31,6),at(32,6),at(32,7)];
    const target=[0,1,2].map(i=>triangle.reduce((sum,p)=>sum+p[i],0)/3);
    world.landmarkGeometry.space={exteriorDome:'site-plan estimate; not the 23 m internal screen',
      centre:[dx,z],radii:[rx,height-1.6,rz],studyTarget:target,source:'space-about'};
  }

  function art(world,f) {
    const {cx:x,cz:z,width:w,depth:d}=f,m=world.mesh,h=f.height||29;
    body(world,'art',f,'#b9c4c2',h-5.6);
    for(const [nx,nz,span] of [[0,1,w],[1,0,d],[0,-1,w],[-1,0,d]]) {
      const face=A.facade(world,x+nx*w/2,z+nz*d/2,nx,nz);
      face.piece(0,h-2.8,.03,span-1.2,5.6,.08,C.glass,MAT.glass);
      face.piece(0,2.5,.08,span-1.7,4.6,.09,C.glass,MAT.glass);
      const columns=Math.max(5,Math.round(span/3.5));
      for(let i=0;i<columns;i++) {
        const u=(i-(columns-1)/2)*span/columns;
        face.piece(u,h-2.8,.13,.15,5.6,.19,'#e5e5d8');
        for(let row=0;row<4;row++) {
          const y=5.7+row*(h-11.8)/4,ph=((i+row)%3-1)*.28,step=span/columns;
          const a=face.point(u-step*.48,y,.16),b=face.point(u+step*.48,y,.16);
          const top=face.point(u+step*.48,y+(h-11.8)/4-.13,.16);
          const left=face.point(u-step*.48,y+(h-11.8)/4-.13,.16);
          const fold=face.point(u+ph,y+(h-11.8)/8,.65);
          for(const [p,q,tint] of [[a,b,.96],[b,top,1.02],[top,left,1.06],[left,a,.99]]) {
            m.face([p,q,fold],G.tint('#d1d4cf',tint),MAT.stone,face.normal);
          }
        }
      }
    }
    m.box(x,h+.14,z,w+.6,.28,d+.6,'#e9e7da');
    const face=A.facade(world,x,z+d/2+.8,0,1);
    face.piece(0,4.55,2.5,w*.45,.40,5.2,'#e8e6d7');
    roofShelter(world,x,z+d/2+3.3,w*.45,5.2,4.75);
    face.sign(0,3.72,.04,16.5,1.25,'香港藝術館|HONG KONG MUSEUM OF ART','light');
    world.landmarkGeometry.art={estimatedHeight:h,profile:'folded-fibre-cement-and-glass',
      studyTarget:[x+w/2+.07,h-2.8,z+6],source:'devb-art'};
  }

  function ferry(world,f) {
    const {cx:x,cz:z,width:w,depth:d}=f,m=world.mesh;
    world.footprint(x,z,w,d,'ferry');world.block(x,z,w,d);
    m.box(x,3.65,z,w,7.3,d,'#c7cec0');
    m.box(x,7.4,z,w+.8,.27,d+.8,'#e4e8d9');
    for(const [nx,nz,span] of [[0,1,w],[1,0,d],[0,-1,w],[-1,0,d]]) {
      const face=A.facade(world,x+nx*w/2,z+nz*d/2,nx,nz),count=Math.max(3,Math.round(span/3));
      face.piece(0,1.25,.09,span,.48,.14,'#628a74');
      face.piece(0,4.28,.06,span,1.45,.12,'#426955',MAT.glass);
      for(let i=0;i<=count;i++) face.piece(-span/2+i*span/count,4.3,.18,.28,2.33,.25,'#e4e7d7');
    }
    m.frustum(x,7.55,z,w+1.2,d+1.2,w*.88,d*.75,2.2,'#5c7564');
    front(world,x,z+d/2+.14,Math.min(w-2,13),1.35,'天星碼頭|STAR FERRY','#2e694d',6.4);
    // A stationary, stylised vessel is a scene prop, not live marine tracking.
    const bx=x-w*.05,bz=z+d/2+20,length=27,beam=8;
    m.frustum(bx,-2.15,bz,beam*.62,length*.83,beam,length,2.35,'#276e53');
    m.box(bx,.9,bz,beam*.86,1.4,length*.84,'#e4e6d7');
    m.box(bx,2.05,bz,beam*.83,.38,length*.85,'#2c7152');
    m.box(bx,3.27,bz,beam*.69,2.1,length*.70,'#ecebdd');
    m.box(bx,4.46,bz,beam*.82,.27,length*.81,'#335b47');
    for(const side of [-1,1]) for(let i=-4;i<=4;i++) {
      m.box(bx+side*beam*.35,3.3,bz+i*2,.05,1.10,1.45,'#466b6c',MAT.glass);
    }
    m.box(bx,5.05,bz-6,2.2,1.0,2.3,'#e2e3ce');
    m.beam([bx,5.5,bz-6],[bx,7.8,bz-6],.045,.025,5,'#6f7870');
    world.landmarkGeometry.ferry={vessel:'stationary original green-and-white scene prop',source:'star-pier'};
  }

  function tree(world,x,z,height,rng,palm=false) {
    const m=world.mesh;
    m.beam([x,0,z],[x+.15,height*.78,z+.10],palm?.20:.34,palm?.13:.20,7,palm?'#9b947d':'#7b7962');
    if(palm) {
      for(let i=0;i<10;i++) {
        const a=i*M.TAU/10,dx=Math.cos(a),dz=Math.sin(a),r=height*.43;
        m.face([[x,height*.78,z],[x+dx*r*.48-dz*.45,height*.97,z+dz*r*.48+dx*.45],
          [x+dx*r,height*.67,z+dz*r],[x+dx*r*.48+dz*.45,height*.97,z+dz*r*.48-dx*.45]],
          i%2?'#638263':'#7e946b',MAT.leaf,[0,1,0]);
      }
    } else {
      m.crown(x,height*.75,z,height*.37,height*.31,height*.35,'#728b66',rng,MAT.leaf,8);
      m.crown(x-.8,height*.67,z+.6,height*.26,height*.25,height*.28,'#91a17b',rng,MAT.leaf,7);
    }
    world.round(x,z,palm?.24:.42);world.trees.push({x,z,r:height*.36});
  }
  function seat(world,x,z,angle=0) {
    const m=world.mesh,ss=Math.sin(angle),cc=Math.cos(angle),point=(u,y,v)=>[x+cc*u+ss*v,y,z-ss*u+cc*v];
    for(const y of [.43,.69]) m.beam(point(-1.2,y,0),point(1.2,y,0),.12,.12,4,C.wood,MAT.timber,Math.PI/4);
    for(const u of [-.85,.85]) m.beam(point(u,0,0),point(u,.65,0),.07,.07,6,C.metal);
    world.block(x,z,Math.abs(cc)*2.4+Math.abs(ss)*.6,Math.abs(ss)*2.4+Math.abs(cc)*.6);
  }
  function garden(world,f,rng) {
    const {cx:x,cz:z,width:w,depth:d}=f,m=world.mesh;
    world.footprint(x,z,w,d,'garden');
    const segments=40,rx=w*.29,rz=d*.31;
    for(let i=0;i<segments;i++) {
      const a=i*M.TAU/segments,b=(i+1)*M.TAU/segments;
      m.face([[x,.017,z],[x+rx*Math.cos(a),.017,z+rz*Math.sin(a)],
        [x+rx*Math.cos(b),.017,z+rz*Math.sin(b)]],'#809669',MAT.grass,[0,1,0]);
    }
    const pavilionX=x+w*.32,pavilionZ=z-d*.17;
    m.box(pavilionX,2.0,pavilionZ,9.5,4.0,7.0,C.glass,MAT.glass);
    m.box(pavilionX,4.2,pavilionZ,10.0,.4,7.5,'#e6e7db');world.block(pavilionX,pavilionZ,9.5,7);
    for(const dx of [-4.75,4.75]) for(const dz of [-3.5,3.5]) m.box(pavilionX+dx,2,pavilionZ+dz,.16,4,.16,'#d5dfd4');
    for(let i=0;i<10;i++) {
      const a=i*M.TAU/10;
      tree(world,x+Math.cos(a)*w*.43,z+Math.sin(a)*d*.43,5.2+rng()*2.5,rng);
    }
    for (const side of [-1,1]) seat(world,x+side*w*.27,z+d*.27);
    front(world,x,z+d*.44,4,.72,'梳士巴利花園|SALISBURY GARDEN','#516d59',1.7);
  }

  function observationPost(world,place,index) {
    const m=world.mesh,[x,az]=place.stamp.at,z=az-1;
    ring(m,x,.018,az,.5,.025,24,'#c2a76f');
    ring(m,x,.044,az,.44,.012,24,'#e0dbc7');
    m.box(x,.64,z,.46,1.25,.36,place.stamp.ink);
    m.box(x,1.28,z,.60,.09,.48,'#d2bc8b');
    front(world,x,z+.19,.82,.45,'觀察印記 '+(index+1)+'|GAME CHECKPOINT',place.stamp.ink,1.57);
    world.block(x,z,.60,.48);
  }

  function coastAt(x) {
    const points=data.coastline;
    if(x<=points[0][0])return points[0][1];
    for(let i=1;i<points.length;i++) {
      const a=points[i-1],b=points[i];
      if(x<=b[0])return M.mix(a[1],b[1],(x-a[0])/(b[0]-a[0]||1));
    }
    return points.at(-1)[1];
  }
  function streetPlate(world,x,z,words,width=1.9) {
    const m=world.mesh,height=.324,y=2.65;
    m.beam([x,0,z],[x,y+.21,z],.045,.045,8,'#9caaa8');
    // HyD H2206D: 324mm plate, white ground, black letters and border.
    // Fonts use the device's system family, not proprietary transport fonts.
    m.box(x,y,z,width,height,.016,'#252b2b');
    m.box(x,y,z+.010,width-.024,height-.024,.008,'#f5f5ec');
    world.signs.push({center:[x,y,z+.016],right:[1,0,0],width:width-.08,height:height-.035,words,style:'street'});
    world.round(x,z,.07);
  }
  function road(world,definition) {
    const {from:a,to:b,width,name,english}=definition,m=world.mesh;
    strip(m,a,b,width+7,.019,'#d0cec0',MAT.paving);
    strip(m,a,b,width,.028,'#656e6e');
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),ux=dx/length,uz=dz/length;
    for(let t=2;t<length-2;t+=8) {
      strip(m,[a[0]+ux*t,a[1]+uz*t],
        [a[0]+ux*Math.min(t+3,length),a[1]+uz*Math.min(t+3,length)],.13,.035,'#e6e3ca');
    }
    for(const side of [-1,1]) {
      const off=(width/2+.12)*side;
      const p=[a[0]-uz*off,a[1]+ux*off],q=[b[0]-uz*off,b[1]+ux*off];
      strip(m,p,q,.28,.047,'#b4b7aa');
    }
    if(definition.id!=='terminus') streetPlate(world,a[0]+ux*7-uz*(width/2+1.3),
      a[1]+uz*7+ux*(width/2+1.3),english+'|'+name,2);
    world.paths.push({x:(a[0]+b[0])/2,z:(a[1]+b[1])/2,w:Math.abs(dx)+width,d:Math.abs(dz)+width});
  }
  function skyline(world,rng) {
    const m=world.mesh;
    // The distant city is an ORIGINAL schematic silhouette, deliberately not
    // labelled as a measured building survey. Its shore stays kilometres away.
    const ridge=[];
    for(let i=0;i<=34;i++) {
      const x=-2700+i*170,h=220+125*Math.sin(i*.37)**2+60*Math.cos(i*.83);
      ridge.push([x,h,3000+100*Math.sin(i*.41)]);
    }
    for(let i=1;i<ridge.length;i++) {
      const a=ridge[i-1],b=ridge[i];
      m.face([[a[0],-2,2800],a,b,[b[0],-2,2800]],'#6e8a86',MAT.distant,[0,0,-1]);
    }
    flat(m,150,3100,6000,1000,-1.9,'#8d9f8e',MAT.distant);
    for(let i=0;i<39;i++) {
      const x=-2200+i*120+(rng()-.5)*40,z=1900+170*Math.sin(i*.25)+rng()*150;
      const w=36+rng()*35,d=35+rng()*45,h=65+rng()*150;
      const color=['#a2b4b3','#b7beb3','#9baead','#c0c3b5'][i%4];
      m.box(x,h/2,z,w,h,d,color,MAT.distant);
      for(let j=0;j<Math.floor(h/8);j++) {
        m.box(x,7+j*8,z-d/2-.10,w*.89,.72,.15,'#6d9199',MAT.glass);
      }
      if(i%6===0) m.frustum(x,h,z,w*.83,d*.83,w*.61,d*.61,18,color,MAT.distant);
    }
    for(const [x,z,w,d,h] of [[-1250,1920,63,60,380],[-770,2380,55,54,315],[620,1780,61,60,310]]) {
      m.frustum(x,0,z,w,d,w*.72,d*.72,h,'#9fb3b4',MAT.distant);
      for(let i=-2;i<=2;i++) m.box(x+i*w*.13,h/2,z-d*.52,.58,h*.94,.4,'#d7dcd5');
      m.frustum(x,h,z,w*.71,d*.71,w*.35,d*.35,24,'#bbc7bf',MAT.distant);
      m.beam([x,h+24,z],[x,h+57,z],1.7,.15,5,'#c1ccc4');
    }
  }
  function surroundings(world) {
    const m=world.mesh;
    for(const id of ['starHouse','regent','musea','peninsula']) {
      const f=data.footprints[id];if(!f)continue;
      const color=id==='peninsula'?'#dbd6bd':id==='musea'?'#a69376':'#c2c5bb';
      body(world,id,f,color,f.height);
      const face=A.facade(world,f.cx,f.cz+f.depth/2+.04,0,1);
      for(let y=4;y<f.height-2;y+=4.5) {
        face.piece(0,y,.04,f.width-3,2.2,.10,id==='regent'?'#416e79':'#58777c',MAT.glass);
      }
      for(let x=-f.width/2+2;x<f.width/2-1;x+=6.1) face.piece(x,f.height/2,.13,.58,f.height,.15,color);
      m.box(f.cx,f.height+.22,f.cz,f.width+1,.44,f.depth+1,color);
    }
  }
  function kowloonBackdrop(world) {
    const m=world.mesh,north=-2500,south=data.bounds.north,west=-3500,east=3500;
    // The playable boundary is not a coastline: Kowloon continues north of
    // Salisbury Road. This non-playable land meets the site-plan sketch
    // edge exactly, without a second coplanar surface under the playable mesh.
    flat(m,(west+east)/2,(north+south)/2,east-west,south-north,0,C.paving,MAT.paving);
    // Original schematic urban masses, not identified buildings or a surveyed
    // Kowloon model. A separate seed leaves all playable props/routes intact.
    const rng=M.random(0x4b4c4e);
    for(let row=0;row<5;row++)for(let col=0;col<13;col++) {
      const x=-2250+col*365+(row%2)*90+(rng()-.5)*65;
      const z=-345-row*410-(rng()-.5)*45,w=52+rng()*76,d=48+rng()*55,h=38+rng()*105;
      const color=['#b8bcb0','#aeb9b4','#c7c5b5','#a8b5b2'][Math.floor(rng()*4)];
      m.box(x,h/2,z,w,h,d,color,MAT.distant);
      if((row+col)%4===0)m.box(x-w*.06,h+3,z,w*.65,6,d*.7,'#a9b2a8',MAT.distant);
    }
    world.backgroundLand={west,east,north,south,
      interpretation:'Original schematic Kowloon backdrop outside the playable area; not a surveyed city model.'};
  }
  function buildGround(world,rng) {
    const m=world.mesh,north=data.bounds.north;
    flat(m,0,2000,10000,8000,-2.5,'#427c7c',MAT.water);
    kowloonBackdrop(world);
    for(let i=1;i<data.coastline.length;i++) {
      const a=data.coastline[i-1],b=data.coastline[i];
      m.face([[a[0],0,north],[a[0],0,a[1]],[b[0],0,b[1]],[b[0],0,north]],C.paving,MAT.paving,[0,1,0]);
      m.face([[a[0],0,a[1]],[a[0],-3,a[1]],[b[0],-3,b[1]],[b[0],0,b[1]]],'#8e9a94',MAT.stone,[0,0,1]);
      strip(m,[a[0],a[1]-6],[b[0],b[1]-6],11,.022,'#d8d3c3',MAT.paving);
      world.paths.push({x:(a[0]+b[0])/2,z:(a[1]+b[1])/2-6,w:b[0]-a[0],d:11});
    }
    // Conservative 4m strips sit behind the rail. They block water without
    // adding a new polygon-collision dependency or narrowing the promenade.
    for(let x=data.bounds.west;x<data.bounds.east;x+=4) {
      const east=Math.min(data.bounds.east,x+4),edge=Math.min(coastAt(x),coastAt(east))-.45;
      const south=data.bounds.south+4;
      world.block((x+east)/2,(edge+south)/2,east-x+.02,south-edge);
    }
    for(const definition of data.roads)road(world,definition);
    world.roads=data.roads;world.coastline=data.coastline;
    skyline(world,rng);
  }
  function lamp(world,x,z) {
    const m=world.mesh;
    m.beam([x,0,z],[x,5.5,z],.11,.075,8,'#6e807b');
    m.beam([x,5.2,z],[x+.7,5.7,z],.09,.065,6,'#6e807b');
    m.box(x+.7,5.67,z,.65,.14,.38,'#e5dcc1',MAT.light);
    world.round(x,z,.16);world.lamps.push([x,z]);
  }
  function arbour(world,x,z) {
    // The operator gives a 4m overall height. Only this vertical dimension is
    // measured; the original mesh's canopy outline remains an interpretation.
    // https://www.avenueofstars.com.hk/en/about-aos/
    const m=world.mesh,scale=4/6.8,start=m.vertexCount;
    m.beam([x,0,z],[x,5.1*scale,z],.30,.20,10,'#b8c7bb');world.round(x,z,.36);
    for(let i=0;i<10;i++) {
      const a=i*M.TAU/10,point=[x+Math.cos(a)*8,(6.2+Math.cos(a)*.6)*scale,z+Math.sin(a)*4.7];
      const b=(i+1)*M.TAU/10,next=[x+Math.cos(b)*8,(6.2+Math.cos(b)*.6)*scale,z+Math.sin(b)*4.7];
      // Put the round supports below the canopy, so their radius cannot push
      // the uploaded model above its published overall height.
      const underside=point.map((v,i)=>v-(i===1?.075:0));
      const nextUnderside=next.map((v,i)=>v-(i===1?.075:0));
      m.beam([x,3.4*scale,z],underside,.10,.065,7,'#c1cfbf');
      m.face([[x,6.5*scale,z],point,next],i%2?'#bac8a3':'#9dad86',MAT.leaf,[0,1,0]);
      m.beam(underside,nextUnderside,.075,.075,6,'#dae0c9');
    }
    roofShelter(world,x,z,14,8,5.5*scale);
    return {x,z,height:4,vertexStart:start,vertexEnd:m.vertexCount};
  }
  function vehicle(world,x,z,bus=true) {
    const m=world.mesh,w=bus?10.5:4.2,d=bus?2.5:1.75,h=bus?4.1:1.5;
    m.box(x,.5+h*.35,z,w,h*.65,d,bus?'#b65943':'#bb4e43');
    m.box(x,.5+h*.79,z,w*.92,h*.27,d*.91,'#a5b4b0',MAT.glass);
    if(bus)m.box(x,1.6,z,w*.95,.8,d*.98,'#517a83',MAT.glass);
    m.box(x,.5+h,z,w*.94,.16,d*.94,bus?'#d7ccad':'#d6d7cc');
    for(const xx of [-w*.34,w*.34])for(const zz of [-d/2,d/2]) {
      m.beam([x+xx,.47,z+zz-.10],[x+xx,.47,z+zz+.10],bus?.48:.32,bus?.48:.32,10,'#3e4845');
    }
    world.block(x,z,w,d);
  }
  function buildPromenade(world,rng) {
    const m=world.mesh;
    surroundings(world);
    for(let i=1;i<data.coastline.length;i++) {
      const a=data.coastline[i-1],b=data.coastline[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const bays=Math.ceil(length/5);
      for(let j=0;j<=bays;j++) {
        const x=M.mix(a[0],b[0],j/bays),z=M.mix(a[1],b[1],j/bays)-.8;
        m.beam([x,.04,z],[x,1.06,z],.052,.052,6,'#778d8b');
      }
      for(const y of [.48,1.08])m.beam([a[0],y,a[1]-.8],[b[0],y,b[1]-.8],y>1?.12:.035,y>1?.12:.035,6,
        y>1?C.wood:'#7c9391',y>1?MAT.timber:MAT.stone);
    }
    for(const x of [-80,-20,55,140,205,285,365,430,500,560,615,670])lamp(world,x,coastAt(x)-4.5);
    const arbours=[330,430,530,625].map(x=>arbour(world,x,coastAt(x)-12.5));
    for(const x of [-30,-10,12,34,56,78])tree(world,x,30,8.6+rng()*1.3,rng,true);
    for(const x of [156,181,319,388,472,512,602,672])tree(world,x,coastAt(x)-18,6+rng()*2.3,rng);
    for(const x of [85,172,348,403,577,651])seat(world,x,coastAt(x)-6.6);
    // Two reflecting pools recall the LCSD piazza plan. They are authored
    // rectangles, not surveyed pool footprints.
    for(const [x,z,w,d] of [[-42,4,17,7],[-21,-18,7,18]]) {
      m.box(x,.09,z,w,.18,d,'#a6aca1');
      flat(m,x,z,w-.5,d-.5,.19,'#567e7e',MAT.water);
      world.block(x,z,w,d);world.pools.push({x,z,w,d});
    }
    vehicle(world,-160,-42);vehicle(world,-118,-43);vehicle(world,-73,-45,false);
    for(const [x,z,words] of [[-102,-8,'天星碼頭  ←|Star Ferry'],[161,19,'香港藝術館  →|Museum of Art'],
      [382,18,'星光大道  →|Avenue of Stars']])front(world,x,z,3.1,.78,words,'#47776f',2.5);
    front(world,255,39,4.7,.81,'星光大道|AVENUE OF STARS','#426b69',2.2);
    for(const x of [290,350,410,470,570,630]) {
      const z=coastAt(x)-1.1;
      m.box(x,1.10,z,.38,.045,.29,'#b89c6b');
      ring(m,x,1.127,z,.065,.005,10,'#735c3a');
      for(let j=0;j<4;j++)m.beam([x-.057+j*.038,1.135,z-.02],
        [x-.065+j*.042,1.135,z-.095+(j%3)*.013],.012,.012,5,'#735c3a');
    }
    world.landmarkGeometry.avenue={publishedLength:440,reconstruction:data.avenueRoute,arbours,
      interpretation:'The rail plaques are original generic game symbols, not copies of named stars’ handprints.'};
  }

  // The terrain, roads and skyline are assembled below from the shared,
  // source-labelled coordinate data. Keeping this module separate preserves
  // every original campus mesh and its existing tests.
  function create(seed=20261126) {
    const world={id:'harbour',waterStyle:'harbour',far:6000,navSpacing:3,mapScaleBar:100,storageNamespace:'harbour',tutorialPlace:'ferry',
      mesh:new G.Mesh(),colliders:[],buildings:[],shelters:[],surfaces:[],paths:[],beds:[],trees:[],signs:[],lamps:[],pools:[],
      places:places.create(data.points),bounds:data.bounds,landmarkGeometry:{},clockFaces:[],
      walks:places.walks,challengeConfig:places.challengeConfig,data,
      block(x,z,w,d) {if(w>0 && d>0)this.colliders.push({kind:'box',x,z,w,d});},
      round(x,z,r) {this.colliders.push({kind:'circle',x,z,r});},
      footprint(x,z,w,d,id) {this.buildings.push({x,z,w,d,id});}
    };
    const rng=M.random(seed);
    buildGround(world,rng);
    world.casterStart=world.mesh.vertexCount;
    for(const [id,build] of Object.entries({ferry,clock,culture,space,art})) build(world,data.footprints[id]);
    garden(world,data.footprints.garden,rng);
    buildPromenade(world,rng);
    for(const place of world.places) {
      const target=world.landmarkGeometry[place.id]?.studyTarget;
      if(place.study && target) place.study.target=target.slice();
    }
    world.places.forEach((place,i)=>observationPost(world,place,i));
    world.vertices=world.mesh.finish();delete world.mesh;
    return world;
  }
  return {create,dome};
});

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports=factory(require('./math.js'),require('./meshes.js'));
  else root.CupStreetscape=factory(root.CupMath,root.CupMeshes);
})(globalThis,function (M,G) {
  'use strict';

  // Original miniature illustrations, not measured building reconstructions.
  // Storeys and defining plans follow the primary heritage descriptions;
  // dimensions, planting, neighbouring shops and colours are illustrative.
  const landmarks=Object.freeze([
    Object.freeze({id:'kowloon-tong',name:'九龍塘校園',form:'academic-courtyard',illustrative:true}),
    Object.freeze({id:'prince-edward',name:'太子花墟',form:'flower-shop-fronts',illustrative:true}),
    Object.freeze({id:'mong-kok',name:'雷生春',form:'triangular-verandahs',storeys:4,year:1931,
      source:'https://www.amo.gov.hk/en/historic-buildings/monuments/kowloon/monuments_131/index.html'}),
    Object.freeze({id:'sham-shui-po',name:'美荷樓',form:'h-plan',storeys:6,year:1954,
      source:'https://www.heritage.gov.hk/en/revitalisation-scheme/batch-i-of-revitalisation-scheme/virtual-tour-on-batch-i-historic-buildings/mei-ho-house/index.html'}),
    Object.freeze({id:'tsuen-wan',name:'三棟屋',form:'three-axial-halls',halls:3,dwellings:4,year:1786,
      source:'https://www.icho.hk/en/web/icho/sam_tung_uk_museum.html'})
  ]);
  const eye=Object.freeze([4.6,5.2,11.5]), target=Object.freeze([0,1.05,0]);
  const stone=[0.78,0.74,0.62], cream=[0.94,0.86,0.66], jade=[0.21,0.46,0.37];
  const ink=[0.13,0.24,0.24], glass=[0.61,0.75,0.73], red=[0.67,0.26,0.18];
  const safe=(v,fallback)=>Number.isFinite(v) ? M.clamp(v,0,1) : fallback;
  function normalize(value={}) {
    if(!value || typeof value!=='object') value={};
    return {districtIndex:Number.isInteger(value.districtIndex) ? M.clamp(value.districtIndex,0,4) : 0,
      daylight:safe(value.daylight,1),warmth:safe(value.warmth,0),rain:safe(value.rain,0)};
  }
  function face(b,points,color,glow=0) {
    const normal=M.unit(M.cross(M.sub(points[1],points[0]),M.sub(points[2],points[0])));
    const ids=points.map(p=>b.vertex(p,normal,color,[glow,0]));
    for(let i=1;i<ids.length-1;i++) b.tri(ids[0],ids[i],ids[i+1]);
  }
  function box(b,x,y,z,w,h,d,color,glow=0) {
    const a=x-w/2,c=x+w/2,e=z-d/2,f=z+d/2,t=y+h;
    face(b,[[a,y,f],[c,y,f],[c,t,f],[a,t,f]],color,glow);
    face(b,[[c,y,e],[a,y,e],[a,t,e],[c,t,e]],color,glow);
    face(b,[[c,y,f],[c,y,e],[c,t,e],[c,t,f]],color,glow);
    face(b,[[a,y,e],[a,y,f],[a,t,f],[a,t,e]],color,glow);
    face(b,[[a,t,f],[c,t,f],[c,t,e],[a,t,e]],color,glow);
    face(b,[[a,y,e],[c,y,e],[c,y,f],[a,y,f]],color,glow);
  }
  function roof(b,x,y,z,w,d,rise,color) {
    const a=x-w/2,c=x+w/2,e=z-d/2,f=z+d/2;
    face(b,[[a,y,f],[c,y,f],[c,y+rise,z],[a,y+rise,z]],color);
    face(b,[[c,y,e],[a,y,e],[a,y+rise,z],[c,y+rise,z]],color);
    face(b,[[a,y,e],[a,y,f],[a,y+rise,z]],color);
    face(b,[[c,y,f],[c,y,e],[c,y+rise,z]],color);
  }
  function tree(b,x,z,size=1) {
    box(b,x,0,z,0.13*size,0.8*size,0.13*size,[0.36,0.29,0.20]);
    box(b,x,0.52*size,z,0.66*size,0.68*size,0.58*size,jade);
    roof(b,x,1.20*size,z,0.66*size,0.58*size,0.35*size,[0.28,0.54,0.39]);
  }
  function windows(b,x,y,z,width,floors,columns,step=0.53) {
    for(let level=0;level<floors;level++) for(let col=0;col<columns;col++) {
      const px=x-width/2+(col+0.5)*width/columns;
      box(b,px,y+level*step,z,width/columns*0.54,step*0.48,0.035,glass,1);
    }
  }
  function shophouse(b,x,z,width,floors,color) {
    const height=floors*0.53;
    box(b,x,0,z,width,height,1.08,color);
    windows(b,x,0.68,z+0.56,width,floors-1,3);
    box(b,x,0.04,z+0.565,width*0.86,0.48,0.04,ink);
    box(b,x,0.55,z+0.69,width*1.04,0.12,0.48,red);
    for(let level=1;level<=floors;level++) box(b,x,level*0.53-0.025,z+0.58,width*1.03,0.055,0.12,cream);
  }
  function sourcePlan(landmark,size) {
    const ring=landmark?.outline;
    if(!Array.isArray(ring) || ring.length<4 || !ring.every(p=>p.length>=2 && p.slice(0,2).every(Number.isFinite))) return null;
    // Local tangent-plane approximation only determines this small miniature's
    // shape. It is not used for route distances or the separately scaled map.
    const latitude=ring.reduce((sum,p)=>sum+p[1],0)/ring.length;
    const origin=ring[0],eastScale=Math.cos(latitude*Math.PI/180);
    let plan=ring.slice(0,-1).map(p=>[(p[0]-origin[0])*eastScale,p[1]-origin[1]]);
    const mean=plan.reduce((sum,p)=>[sum[0]+p[0]/plan.length,sum[1]+p[1]/plan.length],[0,0]);
    plan=plan.map(p=>[p[0]-mean[0],p[1]-mean[1]]);
    const xx=plan.reduce((s,p)=>s+p[0]*p[0],0),zz=plan.reduce((s,p)=>s+p[1]*p[1],0),xz=plan.reduce((s,p)=>s+p[0]*p[1],0);
    const angle=Math.atan2(2*xz,xx-zz)/2,cos=Math.cos(angle),sin=Math.sin(angle);
    plan=plan.map(([e,n])=>[-sin*e+cos*n,cos*e+sin*n]);
    const low=[0,1].map(k=>Math.min(...plan.map(p=>p[k]))),high=[0,1].map(k=>Math.max(...plan.map(p=>p[k])));
    const scale=size/Math.max(high[0]-low[0],high[1]-low[1]);
    if(!Number.isFinite(scale)) return null;
    plan=plan.map(p=>p.map((v,k)=>(v-(low[k]+high[k])/2)*scale));
    plan=plan.filter((p,i)=>Math.hypot(...M.sub(p,plan[(i+plan.length-1)%plan.length]))>1e-7);
    if(area(plan)<0) plan.reverse();
    return plan;
  }
  function area(plan) {
    return plan.reduce((sum,p,i)=>{ const q=plan[(i+1)%plan.length]; return sum+p[0]*q[1]-q[0]*p[1]; },0)/2;
  }
  function triangulate(plan) {
    const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    const remaining=plan.map((_,i)=>i),triangles=[];
    let budget=plan.length*plan.length;
    while(remaining.length>3 && budget-->0) {
      let found=false;
      for(let i=0;i<remaining.length;i++) {
        const a=remaining[(i+remaining.length-1)%remaining.length],b=remaining[i],c=remaining[(i+1)%remaining.length];
        if(cross(plan[a],plan[b],plan[c])<=1e-11) continue;
        const contains=remaining.some(n=>n!==a && n!==b && n!==c &&
          cross(plan[a],plan[b],plan[n])>=-1e-11 && cross(plan[b],plan[c],plan[n])>=-1e-11 && cross(plan[c],plan[a],plan[n])>=-1e-11);
        if(contains) continue;
        triangles.push([a,b,c]); remaining.splice(i,1); found=true; break;
      }
      if(!found) throw new RangeError('The landmark outline must be a simple counter-clockwise polygon');
    }
    if(remaining.length===3) triangles.push(remaining.slice());
    return triangles;
  }
  function extrusion(b,plan,triangles,x,y,z,height,color,scale=1) {
    const points=plan.map(p=>[x+p[0]*scale,y,z+p[1]*scale]);
    const top=points.map(p=>b.vertex([p[0],y+height,p[2]],[0,1,0],color));
    for(const [a,c,d] of triangles) b.tri(top[a],top[d],top[c]);
    for(let i=0;i<points.length;i++) {
      const a=points[i],c=points[(i+1)%points.length];
      face(b,[c,a,[a[0],y+height,a[2]],[c[0],y+height,c[2]]],color);
    }
  }
  function outlinedBuilding(b,landmark,x,z,size,storeys,step,veranda) {
    const plan=sourcePlan(landmark,size);
    if(!plan) return false;
    let triangles;
    try { triangles=triangulate(plan); } catch (_) { return false; }
    // Official plan reference; decorative setbacks, floor heights and windows
    // are intentionally schematic. The protected Sam Tung Uk site is excluded.
    const setback=veranda ? 0.86 : 1;
    extrusion(b,plan,triangles,x,0,z,storeys*step,[0.83,0.76,0.60],setback);
    for(let level=0;level<=storeys;level++) {
      extrusion(b,plan,triangles,x,level*step,z,0.055,cream,veranda ? 1 : 1.035);
      if(level===storeys) continue;
      for(let i=0;i<plan.length;i++) {
        const a=plan[i],c=plan[(i+1)%plan.length],dx=c[0]-a[0],dz=c[1]-a[1],length=Math.hypot(dx,dz);
        const count=Math.floor(length/0.3);
        if(count<1) continue;
        const nx=dz/length,nz=-dx/length;
        for(let window=0;window<count;window++) {
          const t=(window+0.5)/count,px=x+(a[0]+dx*t)*setback+nx*0.012,pz=z+(a[1]+dz*t)*setback+nz*0.012;
          const half=Math.min(0.09,length/count*0.28),vx=dx/length*half,vz=dz/length*half,y=level*step+0.2;
          face(b,[[px+vx,y,pz+vz],[px-vx,y,pz-vz],[px-vx,y+step*0.40,pz-vz],[px+vx,y+step*0.40,pz+vz]],glass,1);
          if(veranda) box(b,px+nx*0.15,level*step+0.06,pz+nz*0.15,0.055,step-0.055,0.055,cream);
        }
      }
    }
    return true;
  }
  function ground(b) {
    box(b,0,-0.16,0,20,0.15,8,[0.54,0.60,0.53]);
    box(b,0,-0.004,2.0,20,0.025,1.66,[0.29,0.36,0.36]);
    box(b,0,0.025,1.01,20,0.025,0.19,stone);
    // Schematic foreground road, deliberately separate from the measured map.
    for(let x=-9;x<=9;x+=1.3) box(b,x,0.025,2.0,0.65,0.009,0.035,[0.91,0.83,0.58]);
    box(b,0,0.025,1.22,20,0.009,0.025,[0.90,0.70,0.29]);
  }
  function campus(b) {
    box(b,-4.8,0,-0.8,3.2,2.5,1.6,[0.75,0.63,0.49]);
    box(b,-3.9,0,-1.9,1.5,1.85,1.4,cream);
    windows(b,-4.8,0.25,0.02,2.95,4,5,0.56);
    for(let level=1;level<=4;level++) box(b,-4.8,level*0.56,0.08,3.4,0.065,0.2,cream);
    box(b,4.6,0,-1.0,3.7,1.8,1.4,[0.79,0.76,0.65]);
    windows(b,4.6,0.25,-0.28,3.3,3,6,0.5);
    for(const [x,z,s] of [[-6.8,0.5,1.1],[-2.7,0.4,0.8],[3.1,0.5,1.1],[6.7,-0.3,1.25]]) tree(b,x,z,s);
  }
  function flowers(b) {
    for(const [x,color] of [[-5.8,[0.72,0.77,0.61]],[-3.7,[0.88,0.69,0.54]],[3.7,[0.79,0.71,0.59]],[5.8,[0.70,0.77,0.72]]]) {
      shophouse(b,x,-0.7,1.9,4,color);
      for(let band=0;band<6;band++) box(b,x-0.95+(band+0.5)*1.9/6,0.58,0.18,1.9/6,0.08,0.65,
        band%2 ? cream : jade);
      for(let row=0;row<2;row++) for(let pot=0;pot<7;pot++) {
        const px=x-0.77+pot*0.25,pz=0.43+row*0.23;
        box(b,px,0,pz,0.17,0.20,0.17,red);
        box(b,px,0.18,pz,0.045,0.19,0.045,jade);
        const colors=[[0.91,0.46,0.47],[0.95,0.77,0.31],[0.77,0.56,0.80]];
        box(b,px,0.32+((pot+row)%2)*0.04,pz,0.17,0.12,0.16,colors[(pot+row)%3]);
      }
    }
  }
  function triangularFloor(b,x,y,z,scale,height,color) {
    // A rounded triangle keeps the curved corner and two receding street faces
    // legible; it is an original abstraction of Lui Seng Chun's triangular site.
    const plan=[[-1,-0.72],[1,-0.72],[0.8,0],[0.45,0.67],[0.18,0.89],[-0.18,0.89],[-0.45,0.67],[-0.8,0]];
    const points=plan.map(([a,c])=>[x+a*scale,y,z+c*scale]);
    face(b,points.map(p=>[p[0],p[1]+height,p[2]]).reverse(),color);
    for(let i=0;i<points.length;i++) {
      const a=points[i],c=points[(i+1)%points.length];
      face(b,[c,a,[a[0],y+height,a[2]],[c[0],y+height,c[2]]],color);
    }
  }
  function luiSengChun(b,landmarks=[]) {
    const x=-4.6,z=-0.65,step=0.66;
    const measured=outlinedBuilding(b,landmarks.find(p=>p.id==='lui-seng-chun'),x,z,3.6,4,step,true);
    // Four occupied levels, with broad horizontal veranda plates above them.
    if(!measured) {
      triangularFloor(b,x,0,z,1.38,step*4,[0.86,0.80,0.65]);
      for(let level=0;level<4;level++) {
        const y=level*step;
        triangularFloor(b,x,y,z,1.65,0.08,cream);
        for(const px of [-1.12,-0.56,0,0.56,1.12]) {
          const pz=z+(Math.abs(px)>0.8 ? 0.46 : 1.06);
          box(b,x+px,y+0.09,pz,0.085,step-0.08,0.085,cream);
          if(level>0) box(b,x+px,y+0.1,pz+0.035,0.5,0.15,0.055,[0.69,0.63,0.51]);
        }
        windows(b,x,y+0.2,z+1.115,1.9,1,4,0.54);
      }
      triangularFloor(b,x,step*4,z,1.68,0.11,cream);
    }
    shophouse(b,4.3,-0.5,2.0,5,[0.64,0.73,0.66]);
    shophouse(b,6.25,-1.2,1.65,4,[0.84,0.70,0.57]);
  }
  function meiHo(b,landmarks=[]) {
    // Two parallel wings and a central cross-piece make a real H footprint.
    // Six distinct open-corridor bands express the verified six-storey form.
    const center=-4.45,step=0.51,height=step*6;
    const measured=outlinedBuilding(b,landmarks.find(p=>p.id==='mei-ho-house'),center,-0.75,4.0,6,step,false);
    if(!measured) {
      for(const x of [center-1.15,center+1.15]) {
        box(b,x,0,-0.75,0.95,height,3.0,[0.83,0.73,0.54]);
        for(let level=0;level<6;level++) {
          const y=level*step;
          box(b,x,y+0.01,-0.75,1.12,0.055,3.12,cream);
          box(b,x,y+0.10,0.825,1.11,0.12,0.045,cream);
          windows(b,x,y+0.23,0.775,0.9,1,3,0.4);
          for(const side of [-1,1]) {
            box(b,x+side*0.55,y+0.10,-0.75,0.045,0.12,3.12,cream);
            for(let door=0;door<6;door++) box(b,x+side*0.49,y+0.21,-2.0+door*0.47,
              0.035,0.22,0.22,glass,1);
          }
        }
      }
      box(b,center,0,-0.75,1.5,height,0.66,[0.76,0.66,0.47]);
      for(let level=1;level<=6;level++) box(b,center,level*step-0.04,-0.75,1.57,0.055,0.78,cream);
    }
    shophouse(b,4.8,-0.9,2.6,5,[0.69,0.76,0.69]);
    tree(b,6.7,0.1,1.1);
  }
  function samTungUk(b) {
    const x=-4.65,z=-0.35,wall=[0.59,0.61,0.57],tiles=[0.31,0.38,0.36];
    // Entrance, middle and ancestral halls share the central axis. The four
    // small dwellings sit in two pairs; long side/back rows enclose the court.
    for(const dz of [1.05,-0.25,-1.55]) {
      box(b,x,0,z+dz,3.25,0.84,0.56,wall);
      roof(b,x,0.84,z+dz,3.55,0.8,0.40,tiles);
      box(b,x,0,z+dz+0.292,0.44,0.62,0.035,ink);
    }
    for(const dx of [-0.9,0.9]) for(const dz of [0.37,-0.93]) {
      box(b,x+dx,0,z+dz,0.75,0.66,0.62,stone);
      roof(b,x+dx,0.66,z+dz,0.87,0.77,0.28,tiles);
    }
    for(const dx of [-1.78,1.78]) {
      box(b,x+dx,0,z-0.27,0.44,0.75,3.4,wall);
      roof(b,x+dx,0.75,z-0.27,0.6,3.6,0.26,tiles);
    }
    box(b,x,0,z-2.04,3.8,0.78,0.38,wall);
    roof(b,x,0.78,z-2.04,4.0,0.64,0.30,tiles);
    for(const [px,h,color] of [[3.3,3.5,[0.72,0.78,0.73]],[5.1,4.1,[0.76,0.71,0.62]],[6.8,3.0,[0.65,0.74,0.70]]]) {
      box(b,px,0,-1.7,1.45,h,1.45,color);
      windows(b,px,0.3,-0.95,1.3,Math.floor(h/0.43),3,0.43);
    }
    tree(b,-7.0,0.2,1.25);
  }
  // Fixed-camera painter order lets this background avoid depth writes. Cup
  // orbiting and zooming can never place a landmark in front of the specimen.
  function ordered(mesh,groundIndexCount=0) {
    const direction=M.unit(M.sub(eye,target)),v=mesh.vertices,triangles=[];
    for(let i=groundIndexCount;i<mesh.indices.length;i+=3) {
      const ids=Array.from(mesh.indices.subarray(i,i+3));
      const depth=ids.reduce((total,n)=>total+M.dot(Array.from(v.subarray(n*G.STRIDE,n*G.STRIDE+3)),direction),0);
      triangles.push({ids,depth});
    }
    triangles.sort((a,b)=>a.depth-b.depth);
    // Wide ground triangles cannot be ordered safely by centroid together
    // with small flowers/windows: a nearer centroid can paint the whole road
    // over a nearer facade. Lay the complete ground down first, then scenery.
    const ground=Array.from(mesh.indices.subarray(0,groundIndexCount));
    return {...mesh,indices:new Uint16Array([...ground,...triangles.flatMap(item=>item.ids)])};
  }
  function build(sourceLandmarks=[]) {
    const sky=new G.Builder();
    const ids=[[-1,-1,0,0], [1,-1,1,0], [1,1,1,1], [-1,1,0,1]]
      .map(([x,y,u,v])=>sky.vertex([x,y,0],[0,0,1],[1,1,1],[u,v]));
    sky.quad(...ids);
    const counter=new G.Builder();
    box(counter,0,-0.34,5.2,24,0.22,4.4,[0.83,0.84,0.72]);
    const districts=[campus,flowers,luiSengChun,meiHo,samTungUk].map(make=>{
      const b=new G.Builder(); ground(b);
      const groundIndexCount=b.indices.length,groundVertexCount=b.vertices.length/G.STRIDE;
      make(b,sourceLandmarks);
      return {...ordered(b.finish(),groundIndexCount),groundIndexCount,groundVertexCount};
    });
    return {sky:sky.finish(),counter:ordered(counter.finish()),districts};
  }
  function camera(width,height) {
    const aspect=width/height,span=Math.max(7.8,15/aspect);
    return {eye,viewProjection:M.multiply(M.ortho(-span*aspect/2,span*aspect/2,-span/2,span/2,0.1,50),M.lookAt(eye,target))};
  }
  return {landmarks,normalize,build,camera,sourcePlan,triangulate};
});

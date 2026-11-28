/* Metre-scale street dioramas. The retained near side is a theatrical cutaway. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./math.js'), require('./meshes.js'), require('./hk-geography.js'), require('./streetscape.js'), require('./last-orders.js'));
  else root.VanScene = factory(root.CupMath, root.CupMeshes, root.CupGeography, root.CupStreetscape, root.LastOrders);
})(globalThis, function (M, G, geo, heritage, game) {
  'use strict';
  const cream=[0.97,0.85,0.62], jade=[0.23,0.61,0.50], vermilion=[0.94,0.31,0.16];
  const ink=[0.105,0.18,0.21], glass=[0.22,0.46,0.49], gold=[1,0.78,0.34];
  const palettes=[[0.73,0.53,0.41],[0.51,0.63,0.58],[0.72,0.67,0.54],[0.52,0.58,0.66],[0.69,0.54,0.51]];
  // Negative texture coordinates select inexpensive flat, window, lamp and pavement materials.
  const solid=-1, windows=-2, light=-3, asphalt=-4, paving=-5, tailLight=-6;
  const atlasCols=2, atlasRows=8;
  function face(b, pts, color, mat=solid, tile) {
    const n=M.unit(M.cross(M.sub(pts[1],pts[0]),M.sub(pts[2],pts[0])));
    const corners=[[0,0],[1,0],[1,1],[0,1]];
    const ids=pts.map((p,i)=>{
      let uv=[mat,0];
      if (tile !== undefined) {
        const [u,v]=corners[i];
        uv=[(tile%atlasCols+0.008+u*0.984)/atlasCols, 1-(Math.floor(tile/atlasCols)+0.012+(1-v)*0.976)/atlasRows];
      }
      return b.vertex(p,n,color,uv);
    });
    b.tri(ids[0],ids[1],ids[2]);
    if (ids.length===4) b.tri(ids[0],ids[2],ids[3]);
  }
  const at=(p,y)=>[p[0],y,p[1]];
  function corners(x,z,w,d,angle=0) {
    const c=Math.cos(angle), s=Math.sin(angle);
    return [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]].map(([u,v])=>[x+u*c-v*s,z+u*s+v*c]);
  }
  function area(ring) {
    return ring.reduce((sum,p,i)=>{const q=ring[(i+1)%ring.length];return sum+p[0]*q[1]-p[1]*q[0];},0)/2;
  }
  function prism(b,ring,base,height,color,mat=solid) {
    const pts=area(ring)>0 ? ring : [...ring].reverse(), top=base+height;
    for (let i=0;i<pts.length;i++) {
      const a=pts[i], c=pts[(i+1)%pts.length];
      face(b,[at(a,base),at(a,top),at(c,top),at(c,base)],color,mat);
    }
    const triangles=pts.length===4 ? [[2,1,0],[3,2,0]] : heritage.triangulate(pts).map(t=>[...t].reverse());
    for (const t of triangles) {
      const p=t.map(i=>at(pts[i],top));
      if (M.cross(M.sub(p[1],p[0]),M.sub(p[2],p[0]))[1]<0) p.reverse();
      face(b,p,color);
    }
  }
  function box(b,x,y,z,w,h,d,color,angle=0,mat=solid) {
    prism(b,corners(x,z,w,d,angle),y,h,color,mat);
  }
  function ribbon(b,a,c,half,y,color,mat=solid) {
    const dx=c[0]-a[0], dz=c[1]-a[1], length=Math.hypot(dx,dz);
    if (length<0.005) return;
    const x=-dz/length*half, z=dx/length*half;
    face(b,[[a[0]+x,y,a[1]+z],[c[0]+x,y,c[1]+z],[c[0]-x,y,c[1]-z],[a[0]-x,y,a[1]-z]],color,mat);
  }
  function disc(b,x,y,z,rx,rz,color,mat=solid,sides=12) {
    const p=i=>[x+Math.cos(i*M.TAU/sides)*rx,y,z+Math.sin(i*M.TAU/sides)*rz];
    for (let i=0;i<sides;i++) face(b,[[x,y,z],p(i+1),p(i)],color,mat);
  }
  function sign(b,x,y,z,w,h,angle,tile) {
    const dx=Math.cos(angle)*w/2, dz=Math.sin(angle)*w/2;
    face(b,[[x-dx,y,z-dz],[x+dx,y,z+dz],[x+dx,y+h,z+dz],[x-dx,y+h,z-dz]],[1,1,1],solid,tile);
  }
  function buildingShadow(b,ring,height) {
    // Project the silhouette onto the pavement in the key light's direction.
    // These faces lie under street markings and reuse the static city buffer.
    const reach=Math.min(7,height*0.3), color=[0.29,0.35,0.35];
    for(let i=0;i<ring.length;i++) {
      const a=ring[i],c=ring[(i+1)%ring.length],dx=reach,dz=-reach*0.68;
      if(Math.abs((c[0]-a[0])*dz-(c[1]-a[1])*dx)<0.001) continue;
      const strip=[at(a,0.006),at(c,0.006),[c[0]+dx,0.006,c[1]+dz],[a[0]+dx,0.006,a[1]+dz]];
      if(M.cross(M.sub(strip[1],strip[0]),M.sub(strip[2],strip[0]))[1]<0) strip.reverse();
      face(b,strip,color);
    }
  }
  // Liang–Barsky clipping retains the surveyed direction even for a long
  // segment with both endpoints outside the diorama.
  function clip(a,c,bounds) {
    const dx=c[0]-a[0], dz=c[1]-a[1];
    let lo=0, hi=1;
    for (const [p,q] of [[-dx,a[0]-bounds.x0],[dx,bounds.x1-a[0]],[-dz,a[1]-bounds.z0],[dz,bounds.z1-a[1]]]) {
      if (Math.abs(p)<1e-10) { if(q<0) return null; continue; }
      const t=q/p;
      if (p<0) lo=Math.max(lo,t); else hi=Math.min(hi,t);
      if (hi<=lo) return null;
    }
    return [[a[0]+lo*dx,a[1]+lo*dz],[a[0]+hi*dx,a[1]+hi*dz]];
  }
  const blockBounds=course=>({x0:-course.approach-58,x1:65,z0:-118,z1:46});
  function streetSegments(course) {
    const bounds=blockBounds(course), lines=[];
    const active=new Set(course.roads.map(Math.abs));
    for (const road of geo.roads) {
      const pts=road.points.map(course.local);
      for (let i=1;i<pts.length;i++) {
        const pair=clip(pts[i-1],pts[i],bounds);
        if (!pair) continue;
        const [a,c]=pair, len=Math.hypot(c[0]-a[0],c[1]-a[1]);
        if (len<0.05) continue;
        const main=active.has(road.id), half=main ? 5.0 : /Primary/.test(road.type) ? 4.8 : 3.0;
        lines.push({a,c,len,half,id:road.id,main});
      }
    }
    return lines.sort((a,c)=>Number(c.main)-Number(a.main));
  }
  function inside(p,ring) {
    let within=false;
    for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
      const a=ring[i],b=ring[j];
      if ((a[1]>p[1])!==(b[1]>p[1]) && p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]) within=!within;
    }
    return within;
  }
  function makeShops(b,course,lines,ring) {
    const rand=M.random(331+course.site), placed=[];
    for (const {a,c,len,half} of lines) {
      const dx=(c[0]-a[0])/len, dz=(c[1]-a[1])/len;
      for (let step=6;step<len-2;step+=12) for (const side of [-1,1]) {
        const w=6+rand()*4, d=6+rand()*4, radius=Math.hypot(w,d)/2;
        const offset=side*(half+radius+1.15);
        const x=a[0]+dx*step-dz*offset, z=a[1]+dz*step+dx*offset;
        if (z>-4 || z< -108 || x< -course.approach-40 || x>50 || placed.length>=70) continue;
        if (placed.some(p=>Math.hypot(x-p.x,z-p.z)<radius+p.radius+0.45)) continue;
        if (lines.some(s=>game.nearest([x,z],s.a,s.c).distance<s.half+radius+0.5)) continue;
        if (inside([x,z],ring) || ring.some((p,i)=>game.nearest([x,z],p,ring[(i+1)%ring.length]).distance<radius+0.5)) continue;
        placed.push({x,z,radius});
        const angle=Math.atan2(dz,dx)+(dx<0 ? Math.PI : 0);
        const floors=course.site===0 ? 2+Math.floor(rand()*3) : 3+Math.floor(rand()*(z< -38 ? 10 : 4));
        const h=floors*3.0, color=palettes[Math.floor(rand()*palettes.length)];
        buildingShadow(b,corners(x,z,w,d,angle),h);
        box(b,x,0,z,w,h,d,color,angle,windows);
        box(b,x,h-0.16,z,w+0.28,0.32,d+0.28,cream,angle);
        box(b,x+0.35,h+0.16,z-0.4,w*0.42,1.3,d*0.43,color,angle);
        if (z< -50) continue;
        const nx=-Math.sin(angle), nz=Math.cos(angle), front=d/2+0.09;
        const fx=x+nx*front, fz=z+nz*front;
        box(b,fx,0.15,fz,w*0.9,2.7,0.18,ink,angle);
        sign(b,fx+nx*0.16,2.25,fz+nz*0.16,w*0.94,1.16,angle,course.site===1 ? 2 : placed.length%5);
        if (placed.length%3===1) {
          const bx=fx+Math.cos(angle)*w*0.38,bz=fz+Math.sin(angle)*w*0.38;
          const blade=angle+0.58;
          box(b,bx+nx*0.7,6.65,bz+nz*0.7,0.14,0.14,1.55,ink,angle);
          box(b,bx+nx*1.45,3.65,bz+nz*1.45,1.14,3.2,0.17,ink,blade);
          sign(b,bx+nx*1.45-Math.sin(blade)*0.10,3.73,bz+nz*1.45+Math.cos(blade)*0.10,
            1.02,3.04,blade,8+placed.length%2);
        }
        for (let stripe=0;stripe<6;stripe++) {
          const along=w*((stripe+0.5)/6-0.5);
          box(b,fx+Math.cos(angle)*along+nx*0.55,2.0,fz+Math.sin(angle)*along+nz*0.55,
            w/6,0.18,1.2,stripe%2 ? cream : course.site===1 ? jade : vermilion,angle);
        }
      }
    }
    return placed;
  }
  function drawLandmark(b,course,ring) {
    if (!ring.length) return;
    if (course.landmark.id==='sam-tung-uk') {
      // The source is a protected *site*. Leave courtyards between three
      // freestanding halls inside an inscribed rectangle on its long axis.
      prism(b,ring,0.12,0.12,[0.70,0.65,0.52]);
      const centre=course.local(course.landmark.coord);
      const edges=ring.map((p,i)=>M.sub(ring[(i+1)%ring.length],p)).sort((a,c)=>Math.hypot(...c)-Math.hypot(...a));
      const angle=Math.atan2(edges[0][1],edges[0][0]), dx=Math.cos(angle), dz=Math.sin(angle);
      for (const offset of [-12,0,12]) {
        const x=centre[0]+dx*offset, z=centre[1]+dz*offset;
        const plan=corners(x,z,5.4,20,angle);
        if (!plan.every(p=>inside(p,ring))) continue;
        prism(b,plan,0.24,3.0,[0.71,0.66,0.56]);
        const roof=corners(x,z,6.2,21,angle), ridge=[[x+dz*10.5,5.1,z-dx*10.5],[x-dz*10.5,5.1,z+dx*10.5]];
        const tiles=[0.27,0.38,0.39];
        face(b,[at(roof[0],3.24),at(roof[3],3.24),ridge[1],ridge[0]],tiles);
        face(b,[at(roof[2],3.24),at(roof[1],3.24),ridge[0],ridge[1]],tiles);
        face(b,[at(roof[1],3.24),at(roof[0],3.24),ridge[0]],cream);
        face(b,[at(roof[3],3.24),at(roof[2],3.24),ridge[1]],cream);
      }
      return;
    }
    const verandas=course.landmark.id==='lui-seng-chun', floors=heritage.landmarks[course.site].storeys, floorH=3.2;
    const centre=course.local(course.landmark.coord);
    const inset=ring.map(p=>p.map((v,i)=>M.lerp(centre[i],v,verandas ? 0.83 : 0.97)));
    buildingShadow(b,ring,floors*floorH);
    prism(b,inset,0.09,floors*floorH,verandas ? [0.73,0.66,0.51] : [0.82,0.66,0.42],windows);
    for (let i=1;i<=floors;i++) {
      prism(b,ring,i*floorH-0.20,0.28,cream);
      if (verandas && i<floors) prism(b,ring,i*floorH+0.14,0.33,[0.83,0.77,0.65]);
    }
    if (verandas) for (let i=0;i<ring.length;i++) {
      const p=ring[i],q=ring[(i+1)%ring.length],n=Math.ceil(Math.hypot(q[0]-p[0],q[1]-p[1])/3.5);
      for (let k=0;k<n;k++) box(b,M.lerp(p[0],q[0],k/n),0.12,M.lerp(p[1],q[1],k/n),0.28,floors*floorH,0.28,cream);
    }
  }
  function block(course) {
    const b=new G.Builder(), lines=streetSegments(course), bounds=blockBounds(course);
    const ring=course.landmark.outline.slice(0,-1).map(course.local);
    face(b,[[-220,-0.05,65],[130,-0.05,65],[130,-0.05,-170],[-220,-0.05,-170]],[0.53,0.53,0.47],paving);
    for (const s of lines) {
      for (const [extra,y,col,mat] of [[1.5,0.014,[0.66,0.65,0.57],solid],[0,0.045,[0.24,0.31,0.33],asphalt]]) {
        ribbon(b,s.a,s.c,s.half+extra,y,col,mat);
        for (const p of [s.a,s.c]) disc(b,p[0],y,p[1],s.half+extra,s.half+extra,col,mat,8);
      }
    }
    // Distances along the entire road determine the dash spacing through bends.
    function marking(a,c,half,y,color) {
      const segment=clip(a,c,bounds);
      if(segment) ribbon(b,segment[0],segment[1],half,y,color);
    }
    for (let m=1-course.startM;m<course.lengthM-course.startM-3;m+=7) {
      const p=course.pose(m,0), q=course.pose(m+2.9,0);
      marking([p.x,p.z],[q.x,q.z],0.095,0.082,[0.86,0.82,0.66]);
    }
    for (let i=1;i<course.points.length;i++) {
      const a=course.points[i-1],c=course.points[i],dx=c[0]-a[0],dz=c[1]-a[1],len=Math.hypot(dx,dz);
      for (const offset of [-4.45,-4.72,4.45,4.72]) marking([a[0]-dz/len*offset,a[1]+dx/len*offset],
        [c[0]-dz/len*offset,c[1]+dx/len*offset],0.06,0.078,[0.92,0.70,0.35]);
    }
    const shops=makeShops(b,course,lines,ring);
    drawLandmark(b,course,ring);
    // Street furniture stays on the pavement. Give each delivery a recognisable shopfront.
    for (let m=4;m<=course.approach+26;m+=15) {
      const p=course.pose(m,-6.05), x=p.x,z=p.z;
      box(b,x,0,z,0.14,4.4,0.14,ink);
      box(b,x,4.34,z+0.51,0.16,0.11,1.14,ink);
      box(b,x,4.20,z+1.02,0.38,0.17,0.55,cream,0,light);
      if (course.site===0 || course.site===1) {
        const count=course.site===0 ? 1 : 4;
        for (let j=0;j<count;j++) {
          const tx=x+1+j*0.62, tz=z-0.8;
          box(b,tx,0.1,tz,0.48,0.55,0.52,[0.65,0.36,0.24]);
          box(b,tx,0.6,tz,0.19,course.site===0 ? 1.9 : 0.36,0.18,ink);
          box(b,tx,course.site===0 ? 2.1 : 0.88,tz,course.site===0 ? 3.2 : 0.65,course.site===0 ? 2.6 : 0.48,
            course.site===0 ? 2.9 : 0.64,course.site===0 ? jade : [vermilion,gold,jade,cream][j]);
        }
      }
    }
    const stop=course.pose(course.approach,-5.86);
    box(b,stop.x,0,stop.z,0.20,3.6,0.20,ink);
    box(b,stop.x,2.84,stop.z,4.1,0.95,0.15,ink);
    sign(b,stop.x,2.88,stop.z+0.09,4.0,0.86,0,7);
    box(b,stop.x,1.65,stop.z,2.0,0.80,0.16,ink);
    sign(b,stop.x,1.68,stop.z+0.10,1.94,0.74,0,6);
    return {mesh:b.finish(),lines,shops,ring};
  }
  function bay(course,half) {
    const b=new G.Builder(), start=course.approach-half, end=course.approach+half;
    const point=(m,offset,y)=>{const p=course.pose(m,-game.laneM+offset);return [p.x,y,p.z];};
    function strip(a,c,left,right,y,col,mat) {
      const p=[point(a,left,y),point(c,left,y),point(c,right,y),point(a,right,y)];
      face(b,p.reverse(),col,mat);
    }
    for (let a=start;a<end-0.001;a+=1) {
      const c=Math.min(end,a+1);
      strip(a,c,-1.75,1.75,0.108,[0.15,0.53,0.43],solid);
      strip(a,c,-1.75,-1.59,0.135,cream,light);
      strip(a,c,1.59,1.75,0.135,cream,light);
      if (Math.round(a-start)%2===0) strip(a,Math.min(c,a+0.32),-1.56,1.56,0.127,[0.38,0.69,0.54],solid);
    }
    for (const m of [start,end-0.15,course.approach]) strip(m,m+0.15,-1.75,1.75,0.14,cream,light);
    return b.finish();
  }
  function wheel(b,x,z) {
    const outer=z+Math.sign(z)*0.20, dark=[0.09,0.13,0.16], y=0.60, radius=0.56;
    const p=(a,r,depth)=>[x+Math.cos(a)*r,y+Math.sin(a)*r,depth];
    for (let i=0;i<14;i++) {
      const a=i*M.TAU/14, c=(i+1)*M.TAU/14;
      face(b,[p(a,radius,z),p(c,radius,z),p(c,radius,outer),p(a,radius,outer)],dark);
      face(b,[p(a,radius,outer),p(c,radius,outer),[x,y,outer]],dark);
      const cap=outer+Math.sign(z)*0.012;
      face(b,[p(a,0.27,cap),p(c,0.27,cap),[x,y,cap]],[0.82,0.80,0.67]);
    }
  }
  function van() {
    const b=new G.Builder();
    disc(b,0,0.03,0,2.95,1.34,[0.13,0.20,0.21]);
    box(b,-0.1,0.44,0,4.92,0.47,2.05,ink);
    box(b,-0.05,0.72,0,5.02,1.16,2.10,vermilion);
    box(b,-0.80,1.76,0,3.50,1.00,2.08,cream);
    box(b,-0.83,2.72,0,3.56,0.13,2.18,[0.32,0.58,0.48]);
    // A sloping windscreen joins the short cab to the flat cargo roof.
    const back=0.87, front=2.42;
    for (const side of [-1,1]) {
      const z=side*1.037;
      face(b,[[back,1.75,z],[front,1.75,z],[1.94,2.62,z],[back,2.62,z]],cream);
      face(b,[[1.03,1.85,z*1.004],[2.28,1.85,z*1.004],[1.87,2.52,z*1.004],[1.03,2.52,z*1.004]],glass);
      box(b,1.16,1.57,side*1.065,0.3,0.07,0.035,ink);
    }
    face(b,[[front,1.76,1.03],[front,1.76,-1.03],[1.94,2.62,-1.03],[1.94,2.62,1.03]],glass);
    box(b,1.40,2.60,0,1.18,0.13,2.13,cream);
    box(b,2.49,0.62,0,0.15,0.22,2.14,cream);
    for (const z of [-0.73,0.73]) box(b,2.47,1.26,z,0.10,0.23,0.42,gold,0,light);
    box(b,-2.59,0.76,0,0.13,0.19,2.13,cream);
    for (const x of [-1.59,1.55]) for (const z of [-0.98,0.98]) wheel(b,x,z);
    for (const z of [-1.04,1.04]) box(b,-2.48,1.12,z,0.18,0.44,0.07,vermilion,0,tailLight);
    sign(b,-0.78,1.86,1.052,2.95,0.77,0,5);
    // Roof-mounted takeaway cup, tapered paper, printed band and paper rim.
    const seg=20;
    for (const [lo,hi,r0,r1,color] of [[2.84,3.09,0.41,0.47,cream],[3.09,3.48,0.47,0.57,vermilion],[3.48,3.67,0.57,0.62,cream],[3.67,3.75,0.66,0.66,jade]]) {
      for(let i=0;i<seg;i++) {
        const p=(k,r,h)=>[-0.83+Math.cos(k*M.TAU/seg)*r,h,Math.sin(k*M.TAU/seg)*r];
        face(b,[p(i,r0,lo),p(i,r1,hi),p(i+1,r1,hi),p(i+1,r0,lo)],color);
      }
    }
    disc(b,-0.83,3.754,0,0.66,0.66,cream);
    return b.finish();
  }
  function marker() {
    const b=new G.Builder();
    ribbon(b,[0,-1.5],[0,1.5],0.18,0.19,gold,light);
    for(const side of [-1,1]) face(b,[[-0.8,0.2,side*2.15],[0.8,0.2,side*2.15],[0,0.2,side*1.4]],gold,light);
    return b.finish();
  }
  function camera(p,width,height) {
    const aspect=width/height, span=Math.max(20,32/aspect);
    const target=[p.x+3.0,2.65,p.z-2.7];
    const eye=M.add(target,[10,14,32]);
    return M.multiply(M.ortho(-span*aspect/2,span*aspect/2,-span/2,span/2,0.2,230),M.lookAt(eye,target));
  }
  // A successful delivery reveals the actual extent of its landmark. Fit in
  // camera space to keep both the near van and the more distant roof on screen.
  function arrivalCamera(course,p,width,height) {
    const aspect=width/height, site=course.landmark;
    const ring=site.outline.length ? site.outline.slice(0,-1).map(course.local) : [course.local(site.coord)];
    const storeys=heritage.landmarks[course.site].storeys,top=storeys ? storeys*3.2+0.1 : 5.2;
    const points=[[p.x-3,0,p.z-1.3],[p.x+3,3.8,p.z+1.3]];
    for (const xy of ring) points.push(at(xy,0),at(xy,top));
    const view=M.lookAt([21,26,52],[0,0,0]);
    const projected=points.map(point=>M.transform(view,point));
    const xs=projected.map(q=>q[0]), ys=projected.map(q=>q[1]);
    const l=Math.min(...xs),r=Math.max(...xs),b=Math.min(...ys),t=Math.max(...ys);
    const span=Math.max(21,(r-l+3)/(aspect*0.87),(t-b+2)/0.78);
    const x=(l+r)/2-span*aspect*0.025,y=(b+t)/2;
    return M.multiply(M.ortho(x-span*aspect/2,x+span*aspect/2,y-span/2,y+span/2,0.15,260),view);
  }
  return {block,bay,van,marker,camera,arrivalCamera,clip,streetSegments,atlasRows,atlasCols};
});

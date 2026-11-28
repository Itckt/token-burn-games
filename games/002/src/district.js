(() => {
  "use strict";
  const node=typeof module==="object" && module.exports;
  const Site=node ? require("./site-data.js") : Slipwake.siteData;
  const Flight=node ? require("./courier.js") : Slipwake.courier;
  const Art=node ? require("./art.js") : Slipwake.art;
  const {Builder,TAU}=node ? require("./mesh.js") : Slipwake.mesh;
  const {clamp}=node ? require("./math.js") : Slipwake.math;
  const scale=Site.metresPerUnit;
  const footprint=feature=>feature.local.map(([x,z])=>[x/scale,z/scale]);
  const landmarks=Object.fromEntries(Site.landmarks.map(f=>[f.kind,f]));
  const flightWays=new Set(Flight.wayIds);

  // Simplify only the district display. Route timing always follows the original
  // nodes. Keep junctions shared by ways even on an almost straight stretch.
  const counts=new Map();
  for (const road of Site.roads) for (const point of road.local) {
    const key=point.join(",");
    counts.set(key,(counts.get(key)||0)+1);
  }
  function simplify(points) {
    const keep=new Set([0,points.length-1]);
    function split(first,last) {
      const [x,z]=points[first],dx=points[last][0]-x,dz=points[last][1]-z;
      let farthest=0.65, index=-1;
      for (let i=first+1;i<last;i++) {
        if (counts.get(points[i].join(","))>1) { index=i; break; }
        const px=points[i][0]-x,pz=points[i][1]-z;
        const t=clamp((px*dx+pz*dz)/(dx*dx+dz*dz || 1),0,1);
        const distance=Math.hypot(px-dx*t,pz-dz*t);
        if (distance>farthest) { farthest=distance; index=i; }
      }
      if (index>=0) { keep.add(index); split(first,index); split(index,last); }
    }
    split(0,points.length-1);
    return points.filter((_,i)=>keep.has(i));
  }
  const roads=Site.roads.map(feature=>({feature,points:simplify(feature.local).map(([x,z])=>[x/scale,z/scale])}));
  function heightMetres(feature) {
    const measured=Number.parseFloat(feature.tags.height), levels=Number(feature.tags["building:levels"]);
    if (measured>0) return measured;
    if (levels>0) return levels*3.5;
    return feature.kind==="pool-building" ? 14.4 : 10;
  }
  function building(b,feature) {
    const p=footprint(feature), h=heightMetres(feature)/scale;
    Art.extrude(b,p,0,h,"#d6d5b8","#a9b5a3");
    for (let i=1;i<p.length;i++) {
      const [x,z]=p[i-1],[ex,ez]=p[i],len=Math.hypot(ex-x,ez-z);
      b.beam([x,h,z],[ex,h,ez],.22,.32,"#ebdfba");
      if (len<3) continue;
      const dx=(ex-x)/len,dz=(ez-z)/len;
      for (let s=1.3;s<len-1;s+=3.1) {
        const ax=x+dx*s,az=z+dz*s,bx=ax+dx*1.5,bz=az+dz*1.5;
        b.beam([ax,h*.59,az],[bx,h*.59,bz],.20,h*.38,"#527873");
      }
    }
  }
  function street(b,{feature,points}) {
    const elevated=feature.kind==="flyover";
    const lanes=clamp(Number(feature.tags.lanes)||2,1,4), width=lanes*3.25/scale;
    const y=elevated ? 3.8 : .14;
    const active=flightWays.has(feature.osmId);
    for (let i=1;i<points.length;i++) {
      const [x,z]=points[i-1],[ex,ez]=points[i],len=Math.hypot(ex-x,ez-z);
      if (len<0.01) continue;
      const dx=(ex-x)/len,dz=(ez-z)/len;
      b.line(x,z,ex,ez,width+.66,elevated ? "#bdc4b3" : "#cfccb2",y-.06);
      b.line(x,z,ex,ez,width,active ? "#425d60" : elevated ? "#87958e" : "#768580",y);
      for (const side of [-1,1]) {
        const off=(width/2-.12)*side;
        b.line(x-dz*off,z+dx*off,ex-dz*off,ez+dx*off,.085,elevated ? "#e9e2bd" : "#d7b461",y+.025);
      }
      if (lanes>1) for (let d=.55;d<len-.3;d+=4.3) {
        const end=Math.min(len,d+1.8);
        b.line(x+dx*d,z+dz*d,x+dx*end,z+dz*end,.105,"#dedcc6",y+.028);
      }
      if (elevated) {
        b.beam([x,y-.33,z],[ex,y-.33,ez],width+.52,.52,"#9da99b");
        if (len>4) b.box((x+ex)/2,y/2-.12,(z+ez)/2,.78,y-.24,.94,"#a1ab9a");
      }
      // The small junction cap closes the outside of each bend.
      if (i<points.length-1) b.drum(ex,y-.016,ez,width/2,.028,width/2,10,active ? "#425d60" : elevated ? "#87958e" : "#768580");
    }
  }
  const crossings=[
    [12994155832,114.1306504,22.2859358,"H373"],
    [6195914153,114.1349795,22.2874102,"H273"],
    [5015459054,114.1354333,22.2868121,"H160"],
    [5015459055,114.1354393,22.2868358,"H160"],
    [5015459056,114.1353867,22.2868223,"H160"],
    [5015459057,114.1353412,22.2868582,"H160"]
  ];
  function waterfront(b) {
    const shore=[...footprint(Site.coastline[1]).slice(0,-1),...footprint(Site.coastline[0])];
    Art.extrude(b,[...shore,[490,shore.at(-1)[1]],[490,-620],[-720,-620],[-720,-324]],-1.9,-.1,"#a6b4a1","#a49b7d");
    for (const f of Site.landRings) Art.extrude(b,footprint(f),-1.9,0,"#b8b69e","#bdaf8f");
    for (const kind of ["market-site","tram-depot","pool-site"]) {
      Art.extrude(b,footprint(landmarks[kind]),.012,.065,kind==="pool-site" ? "#83a79b" : "#b6ad92","#a49f89");
    }
    for (const road of roads) street(b,road);
    Art.swimmingPool(b);
    building(b,landmarks["port-office"]);
    building(b,landmarks["market-building"]);
    for (const [,lon,lat] of crossings) {
      const {x,z}=Site.toStage(lon,lat);
      b.drum(x,.95,z,.08,1.9,.08,6,"#726e5f");
      b.box(x,2,z,.28,.64,.23,"#313f40");
      b.box(x,1.84,z+.125,.14,.12,.028,"#86d8a5",.6);
    }
    // Yard equipment and depot rolling stock are illustrative props on their mapped sites.
    for (const x of [-50,-23,4,31,58]) {
      if (x===-23 || x===31) b.at(x,.02,6.4,0,()=>Art.mobileCrane(b));
      for (const [i,col] of ["#bd795d","#60818c","#5c8e80"].entries()) {
        const cx=x+i*3.8;
        b.box(cx,.68,-5,3.4,1.34,1.4,col);
        for (const end of [-1,1]) b.box(cx+end*1.47,1.37,-5,.13,.06,1.44,"#cebf99");
      }
    }
    const [, ,a,c]=footprint(landmarks["tram-depot"]);
    const yaw=Math.atan2(a[0]-c[0],a[1]-c[1]);
    b.at((a[0]+c[0])/2+9*Math.cos(yaw),.09,(a[1]+c[1])/2-9*Math.sin(yaw),yaw,()=>{
      for (const x of [-2,1.4]) {
        for (const side of [-1,1]) b.line(x+side*.31,-10,x+side*.31,11,.09,"#646f68",.04);
        b.bevel(x,1.1,0,1.17,2.03,5.15,x<0 ? "#447465" : "#c79956",.12,.08);
        for (const y of [.74,1.63]) for (let z=-1.9;z<=2;z+=.73) b.box(x,y,z,1.2,.46,.57,"#385a60");
        b.box(x,2.15,0,1.26,.14,5.2,"#e2d9b7");
      }
    });
    // Evenly spaced roadside lamps follow the course tangents.
    for (let at=14;at<Flight.finish+30;at+=32) {
      const p=Flight.position(at,6.5);
      b.at(p.x/scale,0,p.z/scale,p.yaw,()=>{
        b.drum(0,2,0,.075,4,.075,6,"#73867d");
        b.beam([0,3.97,0],[.85,4.25,0],.11,.1,"#a3aba0");
        b.box(.77,4.25,0,.68,.11,.23,"#f9e2a9",.28);
      });
    }
  }
  function world() { const b=new Builder(); waterfront(b); return b.finish(); }
  function drone() {
    const b=new Builder(), cream="#f3e7bc", ink="#283f47", red="#e27850", mint="#75e9cf";
    b.bevel(0,0,0,.95,.46,1.50,red,.20,.08);
    b.bevel(0,.23,.08,.79,.21,1.11,cream,.17,.06);
    b.bevel(0,.21,.51,.61,.17,.36,"#325e68",.09,.04);
    b.box(0,-.31,-.08,.61,.38,.73,"#d6a65a");
    b.box(0,-.33,-.08,.16,.40,.75,cream);
    for (const end of [-1,1]) for (const side of [-1,1]) {
      const x=side*.85,z=end*.64;
      b.beam([side*.25,0,end*.32],[x,.11,z],.13,.13,ink);
      b.drum(x,.11,z,.125,.18,.125,8,ink);
      b.ring(x,.19,z,.39,.46,16,end>0 ? cream : red);
      b.at(x,.22,z,side*end*.6,()=>b.box(0,0,0,.68,.035,.085,"#496261"));
      b.box(x,.27,z,.12,.055,.12,end>0 ? mint : "#ffaf71",.8);
    }
    return b.finish();
  }
  function gate(delivery) {
    const b=new Builder(), radius=delivery ? 1.88 : 1.58;
    const bright=delivery ? "#ffbd54" : "#79ffce", trim=delivery ? "#fff1c9" : "#d5ffe8";
    for (let i=0;i<8;i++) {
      const pt=a=>[radius*Math.sin(a),radius*Math.cos(a),0];
      const a=(i+.5)*TAU/8;
      b.beam(pt(a),pt(a+TAU/8),.24,.28,"#334d51");
      const lit=t=>{ const [x,y]=pt(t); return [x,y,-.16]; };
      b.beam(lit(a+.035),lit(a+TAU/8-.035),.12,.085,i%3 ? bright : trim,.88);
    }
    b.box(0,radius+.28,0,.98,.52,.16,bright,.65);
    if (delivery) {
      for (const s of [-1,1]) b.beam([s*.40,radius+.47,-.11],[0,radius+.22,-.11],.07,.07,"#885927");
    } else {
      b.box(0,radius+.28,-.10,.44,.10,.05,"#286851");
      b.box(0,radius+.28,-.11,.10,.35,.05,"#286851");
    }
    return b.finish();
  }
  const api={roads,crossings,heightMetres,world,drone,gate};
  if (node) module.exports=api;
  else (globalThis.Slipwake ||= {}).district=api;
})();

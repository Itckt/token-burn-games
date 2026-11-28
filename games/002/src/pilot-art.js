(() => {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const P = node ? require("./pilot.js") : Slipwake.pilot;
  const Site = node ? require("./site-data.js") : Slipwake.siteData;
  const Art = node ? require("./art.js") : Slipwake.art;
  const {Builder,TAU} = node ? require("./mesh.js") : Slipwake.mesh;
  const scale = Site.metresPerUnit, seaY = -1.93;
  const cream = "#f5e6be", orange = "#ed8042", ink = "#273e45", glass = "#335e68";
  function launch() {
    const b = new Builder();
    // A pointed bow (+Z), square working stern and a flared rubbing strake.
    const hull = [[-.69,-1.91],[-.79,-1.62],[-.79,.62],[-.63,1.29],[-.33,1.78],
      [0,2.13],[.33,1.78],[.63,1.29],[.79,.62],[.79,-1.62],[.69,-1.91]];
    const inset = size => hull.map(([x,z]) => [x*size,z*size]);
    b.layers(0,0,[[-.30,inset(.78)],[.08,inset(.97)]],"#214c56");
    b.layers(0,0,[[.08,inset(.97)],[.44,hull]],orange);
    b.layers(0,0,[[.39,inset(1.018)],[.48,inset(1.018)]],ink);
    b.layers(0,0,[[.48,hull],[.52,inset(.97)]],cream);
    b.bevel(0,.55,-1.06,1.26,.08,1.40,"#9d8b6b",.08);
    for (let x=-.47;x<.55;x+=.19) b.line(x,-1.68,x,-.45,.014,"#655f4f",.599);
    b.bevel(0,.78,.22,1.21,.51,1.56,cream,.13,.04);
    b.bevel(0,1.1,.19,1.13,.43,1.39,glass,.13,.035);
    b.bevel(0,1.36,.15,1.37,.13,1.62,cream,.14,.035);
    for (const side of [-1,1]) {
      b.box(side*.565,1.09,.30,.03,.44,.054,cream);
      b.box(side*.566,1.09,-.22,.03,.44,.045,cream);
      b.box(side*.47,1.46,.46,.15,.11,.23,side>0 ? "#f56746" : "#66d4a2",.8);
      for (const z of [-1.58,-.75]) b.beam([side*.65,.53,z],[side*.65,.84,z],.042,.042,ink);
      b.beam([side*.65,.84,-1.62],[side*.65,.84,-.71],.05,.05,cream);
      for (const z of [-1.31,.72]) Art.tyre(b,side*.77,.34,z,.22,side*Math.PI/2);
      b.beam([side*.53,.54,1.24],[side*.53,.79,1.24],.038,.038,ink);
      b.beam([side*.53,.79,1.24],[0,.82,1.96],.044,.044,cream);
    }
    b.box(0,1.09,.894,.047,.43,.04,cream);
    b.beam([-.42,.95,.90],[-.19,1.23,.90],.038,.018,"#a8d4cd");
    b.ring(0,1.432,.24,.20,.32,16,orange);
    for (let i=0;i<4;i++) b.ring(0,1.435,.24,.20,.32,3,cream,i*TAU/4-.16,i*TAU/4+.16);
    b.drum(0,1.65,-.43,.046,.49,.046,6,ink);
    b.box(0,1.87,-.43,.51,.07,.08,cream);
    b.drum(0,1.96,-.43,.064,.10,.064,8,"#ffe3a1",.9);
    b.ring(-.28,.613,-1.19,.14,.25,14,"#e6c98f");
    b.box(.31,.67,-1.26,.37,.16,.54,"#556f6a");
    b.drum(0,.62,1.55,.10,.15,.10,8,ink);
    return b.finish();
  }

  function quay() {
    const b = new Builder();
    // Leave the two charted open-water edges clear and buoy the play limit.
    for (const edge of P.edges) {
      const {a,dx,dz,length2} = edge, length = Math.sqrt(length2);
      if (edge.open) {
        const count = Math.ceil(length/32);
        for (let i=0;i<count;i++) {
          const t=i/count, x=(a.x+dx*t)/scale, z=(a.z+dz*t)/scale;
          b.drum(x,seaY+.15,z,.44,.38,.44,8,"#c89544");
          b.drum(x,seaY+.53,z,.13,.54,.13,6,cream);
          b.drum(x,seaY+.86,z,.15,.13,.15,6,"#f6b155",.55);
        }
        continue;
      }
      const x=a.x/scale,z=a.z/scale, ex=edge.b.x/scale,ez=edge.b.z/scale;
      const nx=dz/length,nz=-dx/length;
      b.line(x+.32*nx,z+.32*nz,ex+.32*nx,ez+.32*nz,.82,"#294c50",seaY+.035);
      b.line(x-.24*nx,z-.24*nz,ex-.24*nx,ez-.24*nz,.24,"#d4bb88",.08);
      for (let s=2.5;s<length-1;s+=8.5) {
        const px=(a.x+dx*s/length)/scale,pz=(a.z+dz*s/length)/scale;
        b.line(px+nx*.23,pz+nz*.23,px+dx/length*1.3+nx*.35,pz+dz/length*1.3+nz*.35,.09,"#99c1b5",seaY+.048);
      }
    }
    for (const dock of P.berths) {
      b.at(dock.x/scale,0,dock.z/scale,dock.yaw,() => {
        const workStop = P.stops.includes(dock);
        b.at(-1.45,.06,0,Math.PI/2,() => {
          b.tile(0,0,0,3.75,2.10,workStop ? "#e3b764" : "#506461");
          Art.digits(b,dock.ref.slice(-2),0,0,1.38,workStop ? ink : cream);
        });
        if (workStop) {
          for (const z of [-2.75,2.75]) {
            Art.bollard(b,-.5,.05,z);
            Art.tyre(b,.12,-.64,z,.45,Math.PI/2);
          }
          b.box(-2.0,1.0,2.5,.16,2,.16,ink);
          b.box(-2.0,2.10,2.5,.49,.28,.49,cream,.8);
        } else {
          b.drum(-.52,.24,0,.25,.44,.25,6,ink);
          b.box(-.52,.49,0,.64,.11,.43,ink);
          for (const z of [-1.9,1.9]) b.box(.08,-.64,z,.24,1.24,.32,"#354644");
        }
        // Pallets and covered loads dress the inland side of the basin.
        if (dock.vertex>=16 && dock.vertex%3===1) {
          b.bevel(-4.6,.73,-1.5,2.6,1.38,4.8,"#799d92",.14,.09);
          for (const z of [-3.1,.1]) b.box(-4.6,1.44,z,2.56,.065,.17,cream);
          b.box(-4.4,.32,2.7,2.75,.59,2.2,"#b29268");
        }
      });
    }
    return b.finish();
  }

  const amber = [1,.77,.38], mint = [.52,1,.83], foam = [.83,.96,.87];
  function waterMarks(batch,run,dock,mark,clock) {
    if (!dock) return;
    const {stop,ready} = dock, limits=P.watches[run.watch];
    const x=stop.target.x/scale,z=stop.target.z/scale,y=seaY+.085;
    const corner=(side,end) => [x+stop.nx*side+stop.tx*end,z+stop.nz*side+stop.tz*end];
    const w=limits.width/scale,h=limits.length/scale, col=ready ? mint : amber;
    for (const side of [-1,1]) for (const end of [-1,1]) {
      const [px,pz]=corner(side*w,end*h),[ax,az]=corner(side*w,end*(h-1.7));
      const [bx,bz]=corner(side*(w-.82),end*h);
      batch.strip(ax,az,px,pz,y,.24,col,.98);
      batch.strip(bx,bz,px,pz,y,.24,col,.98);
    }
    batch.strip(...corner(0,-h+.65),...corner(0,h-.65),y,.10,col,.76);
    const mx=mark.x/scale,mz=mark.z/scale,dx=mx-run.x/scale,dz=mz-run.z/scale,d=Math.hypot(dx,dz);
    if (mark===P.turningMark) batch.ring(mx,y,mz,2.4,.25,amber,.95,0,TAU,4);
    if (!dock.inside && d>2) {
      const ux=dx/d,uz=dz/d;
      for (let s=3+(clock*.9)%2;s<Math.min(d-1,26);s+=3.4) {
        const px=run.x/scale+s*ux,pz=run.z/scale+s*uz;
        for (const sign of [-1,1]) {
          batch.strip(px-ux*.6+uz*sign*.42,pz-uz*.6-ux*sign*.42,px,pz,y,.12,amber,.82);
        }
      }
    }
    if (run.hold>0) {
      batch.ring(run.x/scale,y+.02,run.z/scale,2.8,.22,mint,1,0,TAU*run.hold/P.tieTime,28);
      for (const side of [-1,1]) {
        const bowSign = Math.cos(run.yaw-stop.yaw)>=0 ? side : -side;
        const bx=(stop.x-stop.nx)/scale+side*stop.tx*2.75, bz=(stop.z-stop.nz)/scale+side*stop.tz*2.75;
        batch.cable(run.x/scale+bowSign*1.6*Math.sin(run.yaw),seaY+.57,run.z/scale+bowSign*1.6*Math.cos(run.yaw),
          bx,.45,bz,.085,foam,1,0);
      }
    }
  }
  const api={launch,quay,waterMarks,seaY};
  if (node) module.exports=api;
  else (globalThis.Slipwake ||= {}).pilotArt=api;
})();

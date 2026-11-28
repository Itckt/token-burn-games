(function (root) {
  "use strict";
  const common = typeof module === "object" && module.exports;
  const world = common ? require("./harbour-world.js") : root.Isobar.harbourWorld;
  const voyage = common ? require("./harbour-voyage.js") : root.Isobar.harbourVoyage;

  function fit(width, height) {
    const scale = Math.min(width/865,height/485);
    return { width, height, scale, ox: width/2-86*scale, oy: height/2-87*scale };
  }
  function pixel(view, x, z) { return [view.ox+x*view.scale,view.oy+z*view.scale]; }
  function position(view, x, y) { return { x:(x-view.ox)/view.scale, z:(y-view.oy)/view.scale }; }
  function line(ctx, view, points, closed) {
    for (let i = 0; i < points.length; i++) {
      const p = pixel(view,...points[i]);
      if (i) ctx.lineTo(...p); else ctx.moveTo(...p);
    }
    if (closed) ctx.closePath();
  }
  function base(ctx, v, data, ratio) {
    const { width:w, height:h, scale } = v, large = w > 265;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.fillStyle = "#18444c"; ctx.fillRect(0,0,w,h);
    ctx.fillStyle = "#4c665e"; ctx.strokeStyle = "#aebca0"; ctx.lineWidth = large ? 2 : 1;
    for (const loops of data.land) {
      ctx.beginPath(); for (const loop of loops) line(ctx,v,loop,true);
      ctx.fill("evenodd"); ctx.stroke();
    }
    const nw = position(v,0,0), se = position(v,w,h);
    if (large) {
      ctx.strokeStyle = "#9b9d81"; ctx.lineWidth = Math.max(1,scale*2.6);
      ctx.beginPath(); for (const r of data.roads) line(ctx,v,r.points,false); ctx.stroke();
      for (const b of data.buildings) {
        if (b.box[2] < nw.x || b.box[0] > se.x || b.box[3] < nw.z || b.box[1] > se.z) continue;
        ctx.fillStyle = b.top > 50 ? "#9baf98" : "#758c7b";
        ctx.beginPath(); for (const loop of b.rings) line(ctx,v,loop,true); ctx.fill("evenodd");
      }
    }
    ctx.lineWidth = .6; ctx.strokeStyle = "#a3bba13e"; ctx.beginPath();
    for (let x = Math.ceil(nw.x/100)*100; x <= se.x; x += 100) {
      const px = pixel(v,x,0)[0]; ctx.moveTo(px,0); ctx.lineTo(px,h);
    }
    for (let z = Math.ceil(nw.z/100)*100; z <= se.z; z += 100) {
      const py = pixel(v,0,z)[1]; ctx.moveTo(0,py); ctx.lineTo(w,py);
    }
    ctx.stroke(); ctx.setLineDash(large ? [5,6] : [2,3]);
    ctx.strokeStyle = "#c3cfaf"; ctx.lineWidth = large ? 1.4 : 1;
    ctx.beginPath(); line(ctx,v,[voyage.spawn,...voyage.route].map(p=>[p.x,p.z]),false); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = (large ? "bold 13px" : "bold 9px") + " Consolas, monospace";
    ctx.fillStyle = "#f1e9bf"; ctx.textAlign = "right"; ctx.fillText("N ↑",w-8,large ? 22 : 13);
    ctx.textAlign = "left";
    if (large) {
      ctx.font = "bold 12px 'Microsoft JhengHei',sans-serif";
      for (const stop of voyage.route) {
        const [ax,az] = world.metres(stop.anchor), [x,y] = pixel(v,ax,az);
        ctx.fillStyle = "#233e3e"; ctx.fillRect(x-3,y-4,6,6);
        ctx.fillText(stop.name,x+5,y-5);
      }
      ctx.fillStyle = "#a7c5ba"; ctx.font = "12px Consolas, monospace";
      ctx.fillText("VICTORIA HARBOUR",14,h-42);
    }
    const ruler = (large ? 100 : 50)*scale;
    ctx.fillStyle = "#e4e3bc"; ctx.fillRect(w-10-ruler,h-10,ruler,1.5);
    ctx.font = (large ? 10 : 8) + "px Consolas, monospace"; ctx.textAlign = "right";
    ctx.fillText(large ? "100 m" : "50 m",w-10,h-14); ctx.textAlign = "left";
  }

  function overlay(ctx, v, s, ratio) {
    const large = v.width > 265;
    ctx.setTransform(ratio,0,0,ratio,0,0); ctx.clearRect(0,0,v.width,v.height);
    for (const [i, target] of voyage.route.entries()) {
      const [x,y] = pixel(v,target.x,target.z), radius = Math.max(3.5,target.radius*v.scale);
      const done = i < s.results.length, active = !done && i === s.leg;
      ctx.fillStyle = active ? "#f6c45c32" : "#0c343d9e";
      ctx.strokeStyle = active ? "#ffcc62" : done ? "#98ebc1" : "#a9c3b7";
      ctx.lineWidth = active ? 2 : 1;
      ctx.beginPath(); ctx.arc(x,y,radius,0,Math.PI*2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = active ? "#ffdf8b" : "#d6e7d7";
      ctx.font = "bold " + (large ? 13 : 8) + "px Consolas, monospace"; ctx.textAlign = "center";
      ctx.fillText(done ? "✓" : String(i+1),x,y+(large?4:3));
    }
    const [x,y] = pixel(v,s.x,s.z), k = large ? 1 : .67;
    ctx.save(); ctx.translate(x,y); ctx.rotate(s.heading);
    ctx.beginPath(); ctx.moveTo(0,-10*k); ctx.lineTo(6*k,7*k); ctx.lineTo(0,4*k); ctx.lineTo(-6*k,7*k); ctx.closePath();
    ctx.fillStyle = "#ff9561"; ctx.strokeStyle = "#fff5ce"; ctx.lineWidth = 1.6; ctx.fill(); ctx.stroke(); ctx.restore();
  }
  const api = { fit, pixel, position, base, overlay };
  if (common) module.exports = api;
  else (root.Isobar ||= {}).harbourChart = api;
})(globalThis);

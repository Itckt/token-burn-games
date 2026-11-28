(() => {
  "use strict";
  const {courier:F,siteData:Site,hud:{element:e,label,clockText},siteGuide:{mapProjection}}=Slipwake;
  const byId=id=>document.getElementById(id);
  const cues={
    charge:["充電環 / Recharge",460,760], bypass:["錯過充電環 · Ring missed",270,220],
    clean:["正中郵戳 / Clean delivery",570,1140], posted:["已交件 · Parcel stamped",410,820],
    early:["未到金環 · Too early",260,205], lane:["轉去指定線再交件 · Change lanes",270,195],
    hold:["等緊交件 · Line up and press Space",350,245]
  };
  const sideName=side=>side<0 ? "A ← 左線 / Left" : "右線 / Right → D";
  function cueText({kind,gain}) {
    const text=cues[kind][0];
    if (kind!=="charge" && kind!=="clean") return text;
    return text+(gain<.05 ? " · Boost full" : " · Boost +"+Number(gain.toFixed(1))+" s");
  }

  function drawChart(canvas,compact=false) {
    const ctx=canvas.getContext("2d");
    if (!ctx) return;
    const width=canvas.width=compact ? 184 : 640,height=canvas.height=compact ? 60 : 170;
    const route=F.segments.filter(s=>s.start<F.finish).map(s=>Site.geographic(s.a));
    const end=F.position(F.finish);
    route.push(Site.geographic(end.x,end.z));
    const lons=route.map(p=>p[0]),lats=route.map(p=>p[1]);
    const map=mapProjection([Math.min(...lons),Math.min(...lats),Math.max(...lons),Math.max(...lats)],width,height,compact ? 7 : 18);
    function path(coords,color,stroke=1,fill=false) {
      ctx.beginPath();
      coords.forEach((p,i)=>{ const q=map.point(...p); if (i) ctx.lineTo(q.x,q.y); else ctx.moveTo(q.x,q.y); });
      if (fill) { ctx.closePath();ctx.fillStyle=color;ctx.fill(); }
      else { ctx.strokeStyle=color;ctx.lineWidth=stroke;ctx.stroke(); }
    }
    ctx.fillStyle=compact ? "#294742" : "#193b3e";ctx.fillRect(0,0,width,height);
    for (const f of Site.landRings) path(f.coordinates,"#526960",1,true);
    for (const f of Site.landmarks) if (f.geometryType==="Polygon" && f.kind!=="island") path(f.coordinates,"#61786c",1,true);
    for (const f of Site.roads) path(f.coordinates,f.kind==="flyover" ? "#9f9f80" : "#77877a",compact ? .7 : 1.5);
    for (const f of Site.coastline) path(f.coordinates,"#80afa1",compact ? .7 : 1.6);
    path(route,"#213a37",compact ? 3.7 : 7);path(route,"#f8c760",compact ? 1.7 : 3.4);
    F.stops.forEach((stop,i)=>{
      const g=F.position(stop.at),p=map.point(...Site.geographic(g.x,g.z));
      ctx.beginPath();ctx.arc(p.x,p.y,compact ? 3 : 9,0,2*Math.PI);ctx.fillStyle="#ffe0a0";ctx.fill();
      if (!compact) {
        ctx.font="bold 12px monospace";ctx.textAlign="center";ctx.fillStyle="#293f39";ctx.fillText(String(i+1),p.x,p.y+4);
      }
    });
    if (!compact) {
      ctx.textAlign="left";ctx.font="bold 12px monospace";ctx.fillStyle="#d3e4d8";
      ctx.fillText("↑ N",12,18);ctx.fillRect(14,height-12,100*map.scale,2);ctx.fillText("100 m",14,height-18);
    }
  }
  class CourierSession {
    constructor(menus,requestFrame,leave,tone) {
      this.menus=menus; this.requestFrame=requestFrame; this.leave=leave; this.tone=tone;
      this.screen="idle"; this.shift="regular"; this.best={regular:null,express:null};
      this.ui=Object.fromEntries(["score","count","clock","stamps","hud","leg","name","en","progress","range","side",
        "road","road-en","callout","speed","charge","battery","left","right","boost","brake","drop","help"].map(k=>[k,byId("post-"+k)]));
      this.clearInput();
      drawChart(byId("post-ticket-map"),true);
      label(byId("post-ticket-length"),Math.round(F.finish)+" m");
      for (const [id,side] of [["left",-1],["right",1]]) this.ui[id].addEventListener("click",()=>this.control(()=>{ this.side=side; }));
      for (const key of ["boost","brake"]) this.ui[key].addEventListener("click",()=>this.control(()=>{
        this.latch=this.latch===key ? null : key;
      }));
      this.ui.drop.addEventListener("click",()=>this.control(()=>{ this.post=true; }));
      this.ui.help.addEventListener("click",()=>{ if (this.screen==="flight") this.pause(); });
    }
    clearInput() {
      this.keys=new Set(); this.side=0; this.latch=null; this.post=false; this.accumulated=0; this.previous=null;
    }
    control(fn) {
      if (this.screen!=="flight") return;
      fn(); byId("arena").focus({preventScroll:true});
    }
    setScreen(screen) {
      this.screen=screen;
      byId("game").dataset.postScreen=screen;
      byId("game").classList.toggle("on-route",screen!=="idle");
      this.clearInput();
      this.requestFrame();
    }
    exit() { this.setScreen("idle"); this.leave(); }
    instructions() {
      const sheet=e("dl","post-instructions");
      for (const [key,text] of [
        ["A / D","揀左、右航線 · Choose a lane"],
        ["Space","入金環交件 · Post inside each amber gate"],
        ["W / S","按住加速／慢飛 · Hold to boost or brake"]
      ]) sheet.append(e("dt","",key),e("dd","",text));
      return sheet;
    }
    brief() {
      this.setScreen("brief");
      const manifest=e("section","post-manifest"),chart=e("canvas","post-chart"),places=e("ol","post-itinerary");
      chart.setAttribute("aria-label","Three stops along Shing Sai Road and Connaught Road West, north up.");
      drawChart(chart);
      for (const stop of F.stops) {
        const item=e("li");item.append(e("b","",stop.name),e("span","",Math.round(stop.at)+" m"));places.append(item);
      }
      const choices=e("div","post-shifts"),summary=e("p","post-summary"),buttons=[];
      choices.setAttribute("role","group");choices.setAttribute("aria-label","Shift difficulty");
      const select=id=>{
        this.shift=id;this.run=F.create(id);
        for (const [key,button] of buttons) button.setAttribute("aria-pressed",String(key===id));
        const best=this.best[id];
        label(summary,"3 件郵包 · "+Math.round(F.finish)+" m · "+this.run.limit+" s"+(best===null ? "" : " · 最快 "+best.toFixed(1)+" s"));
        this.update();
        this.requestFrame();
      };
      for (const [id,shift] of Object.entries(F.shifts)) {
        const button=e("button","",shift.name+" / "+shift.en);
        button.type="button";button.addEventListener("click",()=>select(id));
        choices.append(button);buttons.push([id,button]);
      }
      select(this.shift);
      manifest.append(summary,chart,places,choices,this.instructions(),
        e("p","post-rule","Deliver all three parcels before the clock runs out. Mint rings recharge boost. 薄荷綠環補電，三次正中交件攞金郵戳。"),
        e("small","post-attribution","(c) OpenStreetMap contributors · ODbL 1.0"));
      this.menus.modal("西環空郵 / Harbour Post",[manifest],[["起飛 · Launch",()=>this.start()],["返回貨場",()=>this.exit()]]);
    }
    start() {
      this.run=F.create(this.shift);this.newRecord=false;this.approach=-1;
      this.resume();
    }
    resume() {
      this.setScreen("flight");this.menus.dismiss();this.update();
      byId("arena").focus({preventScroll:true});
    }
    pause() {
      this.setScreen("pause");
      const sheet=e("section","post-manifest");
      sheet.append(e("p","post-summary",clockText(this.run.limit-this.run.elapsed)+" · "+this.run.slips.length+" / 3 已交件"),
        this.instructions(),e("p","post-rule","點加速／慢飛掣可以切換。飛過金環會停低等你交件，郵班繼續計時。"));
      this.menus.modal("郵班暫停 / Paused",[sheet],[["繼續飛行",()=>this.resume()],["重新起飛",()=>this.start()],["返回貨場",()=>this.exit()]]);
    }
    escape() {
      if (this.screen==="flight") this.pause();
      else if (this.screen==="pause") this.resume();
      else this.exit();
    }
    restore() {
      if (this.screen==="brief") this.brief();
      else if (this.screen==="result") this.result();
      else this.pause();
    }
    key(e) {
      if (e.code==="Escape" || ((e.code==="Slash" || e.key==="?") && ["flight","pause"].includes(this.screen))) {
        e.preventDefault();this.escape();return;
      }
      if (this.screen!=="flight" || (e.target?.tagName==="BUTTON" && e.code==="Space")) return;
      if (!["KeyA","KeyD","KeyW","KeyS","ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Space"].includes(e.code)) return;
      e.preventDefault();
      this.keys.add(e.code);
      if (e.code==="KeyA" || e.code==="ArrowLeft") this.side=-1;
      if (e.code==="KeyD" || e.code==="ArrowRight") this.side=1;
      if (e.code==="Space") this.post=true;
    }
    held(action) {
      return this.latch===action || (action==="boost" ? this.keys.has("KeyW") || this.keys.has("ArrowUp")
        : this.keys.has("KeyS") || this.keys.has("ArrowDown"));
    }
    update() {
      const r=this.run, ui=this.ui, index=r.slips.length,stop=F.stops[Math.min(index,F.stops.length-1)];
      const left=Math.max(0,r.limit-r.elapsed),gap=Math.max(0,stop.at-r.distance);
      label(ui.count,index+" / 3");label(ui.clock,clockText(left));
      ui.score.classList.toggle("urgent",left<=12);
      for (let i=0;i<3;i++) ui.stamps.children[i].classList.toggle("stamped",i<index);
      label(ui.leg,"NEXT DROP · "+Math.min(index+1,3)+" / 3");label(ui.name,stop.name);label(ui.en,stop.en);
      label(ui.range,Math.ceil(gap)+" m");label(ui.side,sideName(stop.side));
      const road=F.position(r.distance).road;
      label(ui.road,road.nameZh);label(ui["road-en"],road.name);
      ui.progress.style.transform="scaleX("+Math.min(1,r.distance/F.finish)+")";
      ui.charge.style.transform="scaleX("+r.charge/F.capacity+")";
      ui.battery.setAttribute("aria-valuenow",r.charge.toFixed(1));
      label(ui.speed,Math.round(r.speed*3.6)+" km/h");
      for (const [id,pressed] of [["left",r.side===-1],["right",r.side===1],["boost",this.held("boost")],["brake",this.held("brake")]]) {
        const value=String(pressed);
        if (ui[id].getAttribute("aria-pressed")!==value) ui[id].setAttribute("aria-pressed",value);
      }
      const inWindow=F.inWindow(r), aligned=F.aligned(r.offset,stop.side);
      ui.drop.classList.toggle("post-ready",inWindow && aligned);
      if (this.screen==="flight" && r.phase==="flying" && gap<30 && this.approach!==index) {
        this.approach=index;
        label(byId("announcer"),stop.name+" · "+sideName(stop.side)+" · Press Space at the amber gate.");
        this.tone(680,840);
      }
      let text,kind;
      if (inWindow && aligned) { text="Space 交件 / POST NOW"; kind="post"; }
      else if (inWindow || gap<30) { text=sideName(stop.side)+" · 金環交件 / Delivery"; kind="post"; }
      else {
        const ring=F.rings[r.ringIndex];
        if (ring && ring.at<stop.at) {
          text=sideName(ring.side)+" · 充電環 / Charge "+Math.ceil(Math.max(0,ring.at-r.distance))+" m";kind="charge";
        } else { text=sideName(stop.side)+" · 接近收件點 / Approach";kind="post"; }
      }
      // Keep the live posting window visible even after an early tap or lane error.
      if (r.notice && r.notice.until>r.elapsed && !(inWindow && aligned)) {
        text=cueText(r.notice);kind=r.notice.kind;
      }
      ui.callout.dataset.kind=kind;label(ui.callout,text);
    }
    result() {
      this.setScreen("result");
      const r=this.run, won=r.phase==="delivered", sheet=e("section","post-manifest");
      const clean=r.slips.filter(s=>s.grade==="clean").length;
      const medal=clean===3 ? "金 / Gold" : clean>=1 ? "銀 / Silver" : "銅 / Bronze";
      sheet.append(e("p","post-summary",won ? medal+" · "+r.elapsed.toFixed(1)+" s" : r.slips.length+" / 3 已交件 · Shift closed"));
      const list=e("ol","post-itinerary"),grades={clean:"正中",posted:"送達",recovered:"補送"};
      F.stops.forEach((stop,i)=>{
        const li=e("li"),slip=r.slips[i];
        li.append(e("b","",stop.name),e("span","",slip ? grades[slip.grade]+" · "+slip.time.toFixed(1)+" s" : "待送"));list.append(li);
      });
      sheet.append(list,e("p","post-rule","充電環 "+r.caught+" / "+F.rings.length+" · 正中 "+clean+" / 3"));
      if (this.best[this.shift]!==null) sheet.append(e("p","post-best",(this.newRecord ? "新紀錄 / New best" : "本節最快 / Session best")+" · "+this.best[this.shift].toFixed(1)+" s"));
      this.menus.modal(won ? "郵件全數送達" : "郵班時間到",[sheet],[["再飛一轉 · Retry",()=>this.start()],["揀郵班",()=>this.brief()],["返回貨場",()=>this.exit()]]);
    }
    frame(time,renderer) {
      const flying=this.screen==="flight";
      const dt=flying && this.previous!==null ? Math.min(.1,Math.max(0,(time-this.previous)/1000)) : 0;
      this.previous=time;
      if (flying) {
        this.accumulated+=dt;
        const step=Slipwake.game.RULES.step;
        while (this.accumulated+1e-9>=step && this.run.phase==="flying") {
          const serial=this.run.serial;
          F.step(this.run,{side:this.side,boost:this.held("boost"),brake:this.held("brake"),post:this.post},step);
          this.post=false;this.accumulated-=step;
          if (this.run.serial!==serial) {
            const [,from,to]=cues[this.run.notice.kind];
            this.tone(from,to);label(byId("announcer"),cueText(this.run.notice));
          }
        }
        this.update();
      }
      renderer.renderCourier(this.run,dt,this.screen==="brief");
      if (flying && this.run.phase!=="flying") {
        const best=this.best[this.shift];
        this.newRecord=this.run.phase==="delivered" && (best===null || this.run.elapsed<best);
        if (this.newRecord) this.best[this.shift]=this.run.elapsed;
        this.result();
      } else if (flying) this.requestFrame();
    }
  }
  Slipwake.courierUI={CourierSession};
})();

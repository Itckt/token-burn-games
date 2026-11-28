(function (root) {
  "use strict";
  const D = root.FoundryDistrict, Post = root.FoundryPost;
  const {byId,setText} = root.FoundryPanels;
  const glyph = {perfect:"◎", stamped:"✓", early:"×", missed:"×"};
  const verdict = {perfect:"正中", stamped:"蓋到", early:"太早", missed:"錯過"};

  function ticketMap() {
    const canvas=byId("post-map"), ctx=canvas.getContext("2d");
    if (!ctx) return;
    const route=D.route(D.COLLECTION.id), [lo,hi]=D.DATA.bounds, w=canvas.width, h=canvas.height;
    const cx=(lo[0]+hi[0])/2, cy=(lo[1]+hi[1])/2, scale=Math.min(w/550,h/255);
    const depth=p=>(p[0]-cx)*0.32-(p[1]-cy)*0.947;
    const project=(p,elevation=0)=>[w/2+scale*((p[0]-cx)*0.947+(p[1]-cy)*0.32),
      h*0.67+scale*(depth(p)*0.49-elevation*0.86)];
    ctx.fillStyle="#112b38"; ctx.fillRect(0,0,w,h);
    const stroke=(line,colour,width)=>{
      ctx.beginPath();
      line.forEach((p,i)=>{ if (i) ctx.lineTo(...p); else ctx.moveTo(...p); });
      ctx.strokeStyle=colour; ctx.lineWidth=width; ctx.stroke();
    };
    for (const road of D.DATA.roads) stroke(road.points.map(p=>project(p)),"#375962",Math.max(1,road.widthMetres*scale*0.65));
    const shape=(points,colour)=>{
      ctx.beginPath(); points.forEach(([x,y],i)=>{ if (i) ctx.lineTo(x,y); else ctx.moveTo(x,y); });
      ctx.fillStyle=colour; ctx.fill();
    };
    const buildings=D.DATA.buildings.map(b=>{
      const outline=b.rings[0], base=b.baseHeight-D.DATA.groundDatum, top=b.topHeight-D.DATA.groundDatum;
      return {b,outline,base,top,depth:outline.reduce((sum,p)=>sum+depth(p),0)/outline.length};
    }).sort((a,b)=>a.depth-b.depth || a.base-b.base);
    for (const {b,outline,base,top} of buildings) {
      const roof=outline.map(p=>project(p,top)), height=(top-base)*scale*0.86;
      const winding=Math.sign(roof.reduce((sum,p,i)=>{const q=roof[(i+1)%roof.length];return sum+p[0]*q[1]-q[0]*p[1];},0));
      for (let i=0; i<roof.length-1; i++) {
        const a=roof[i], c=roof[i+1], dx=c[0]-a[0], dy=c[1]-a[1];
        if (dx*winding>=0) continue;
        shape([a,c,[c[0],c[1]+height],[a[0],a[1]+height]],dx*dy>0 ? "#365356" : "#213e47");
        if (Math.abs(dx)>8 && height>9 && i%2===0) {
          ctx.fillStyle=b.id%3 ? "#c59e68" : "#83bbb2";
          for (let y=3; y<height-2; y+=5) for (let t=0.22; t<0.9; t+=0.29)
            ctx.fillRect(a[0]+dx*t,a[1]+dy*t+y,1.6,1.2);
        }
      }
      ctx.beginPath();
      for (const ring of b.rings) ring.forEach((p,i)=>{
        const at=project(p,top); if (i) ctx.lineTo(...at); else ctx.moveTo(...at);
      });
      ctx.fillStyle=["#466466","#597475","#526b6c"][b.id%3]; ctx.fill("evenodd");
    }
    const line=route.course.path.map(f=>project(D.toSurvey(f.p),D.ELEVATION*route.metresPerUnit));
    stroke(line,"#193d45",8); stroke(line,"#73e6bd",3.7);
    ctx.textAlign="center"; ctx.font="bold 12px monospace";
    for (const stop of route.checkpoints) {
      const at=project(D.toSurvey(stop.frame.p),D.ELEVATION*route.metresPerUnit);
      ctx.beginPath(); ctx.arc(...at,9,0,2*Math.PI); ctx.fillStyle="#ffce7f"; ctx.fill();
      ctx.fillStyle="#172e37"; ctx.fillText(String(stop.index+1),at[0],at[1]+4);
    }
  }
  function mount(action, nextRoute) {
    ticketMap();
    const hud=byId("post-hud"), tokens=byId("post-marks"), meter=byId("post-meter");
    const needle=byId("post-needle"), button=byId("post-action"), nextButton=byId("post-next");
    button.addEventListener("click",action);
    nextButton.addEventListener("click",nextRoute);
    const pin=byId("post-pin");
    let displayedRoute=null;
    function project(run,view,width,height) {
      const gate=run?.next;
      const at=gate && root.FoundryDistrictPanel.projectPoint(view.vp,root.FoundryTrack.point(gate.frame,0,2.65),width,height);
      pin.hidden=!at || at.y<70 || at.y>height-160 || at.x<16 || at.x>width-16;
      if (!pin.hidden) {
        setText("post-pin",String(gate.index+1));
        pin.style.setProperty("left",at.x.toFixed(1)+"px");
        pin.style.setProperty("top",at.y.toFixed(1)+"px");
      }
    }
    function refresh({route,run,best,online,reviewing,paused,busy}) {
      hud.hidden=!route || reviewing || (busy && !run);
      if (hud.hidden || !online || run?.state!=="rolling") pin.hidden=true;
      if (hud.hidden) return;
      if (displayedRoute!==route) {
        displayedRoute=route;
        tokens.textContent="";
        for (const gate of route.checkpoints) {
          const token=document.createElement("span");
          token.title=gate.zh; tokens.append(token);
        }
        meter.style.setProperty("--bull-width",(50*route.bullseyeMetres/route.windowMetres)+"%");
      }
      const live=run?.state==="rolling", stop=live && run.next;
      const ready=!run, result=run && !live;
      const phase=ready ? "ready" : result ? "result" : paused ? "paused" : run.inWindow ? "open" : "rolling";
      if (hud.dataset.phase!==phase) hud.dataset.phase=phase;
      for (let i=0; i<route.checkpoints.length; i++) {
        const kind=run?.marks[i]?.kind, el=tokens.children[i];
        const state=kind || (stop?.index===i ? "next" : "empty");
        if (el.dataset.state===state) continue;
        el.dataset.state=state; el.textContent=glyph[kind] || String(i+1);
        el.setAttribute("aria-label",route.checkpoints[i].zh+" · "+(verdict[kind] || "未蓋印"));
      }
      const bestText=best===undefined ? "首航" : "最佳 "+best;
      setText("post-score",ready ? bestText : run.score+" / "+route.checkpoints.length*Post.POINTS.perfect);
      meter.hidden=!stop;
      button.disabled=!online || (live && (paused || !stop));
      nextButton.hidden=!result || !run.delivered;
      nextButton.disabled=!online;
      if (ready) {
        setText("post-en",route.id==="apliu" ? "MARKET MAIL · 普通" : "EXPRESS MAIL · 進階");
        setText("post-title","四站集印，三印交件");
        setText("post-distance","±"+route.windowMetres+" m");
        setText("post-verb","開始集印");
        setText("post-hint","白針入綠格時按 J 或點「蓋印」。每站一次，正中金格得 100 分。");
        setText("post-call","");
      } else if (live) {
        setText("post-en",stop ? "0"+(stop.index+1)+" / 04  ·  "+stop.en : "RETURN MAIL · 終點");
        setText("post-title",stop ? stop.zh : "收好郵袋，準備交件");
        setText("post-verb",paused ? "已暫停" : "蓋印");
        const finish=(route.course.sections.at(-1).startDistance+route.course.finish.s)*route.metresPerUnit;
        const remaining=stop ? run.remaining : Math.max(0,finish-run.metres);
        setText("post-distance",Math.abs(Math.round(remaining))+" m");
        if (stop) {
          const x=Math.min(100,Math.max(0,50-25*remaining/route.windowMetres)).toFixed(1)+"%";
          if (needle.style.getPropertyValue("left")!==x) needle.style.setProperty("left",x);
        }
        setText("post-hint",paused ? "按 P 繼續。" : !stop ? "今程攞到 "+run.hits+" / 4 印。" :
          run.inWindow ? "入格！而家可以蓋印。" : "等白針入綠格再蓋印。");
        const last=run.marks.at(-1);
        const offset=last && Post.POINTS[last.kind] ? " +"+Post.POINTS[last.kind]+" · "+
          (Math.abs(last.offset)<0.05 ? "正中央" : (last.offset<0 ? "早 " : "遲 ")+Math.abs(last.offset).toFixed(1)+" m") : "";
        setText("post-call",last ? last.gate.zh+" · "+verdict[last.kind]+offset : "");
      } else {
        setText("post-en",run.delivered ? "DELIVERED · "+bestText : "END OF RUN · "+bestText);
        setText("post-title",run.delivered ? (run.score===400 ? "四站正中！" : "郵袋已送達") :
          run.state==="finished" ? "到站，郵袋欠印" : "郵袋未送到");
        setText("post-distance",run.hits+" / 4 印");
        setText("post-verb","再試一程");
        setText("post-hint",run.state==="finished" ? "用時 "+run.ball.run.time.toFixed(2)+" 秒 · "+
          (run.delivered ? "個人最佳 "+best+" 分。" : "四站需要三印。可以用半速練習。") :
          "試用建議起步速度 "+route.speed+" 模型單位/s，再行一次。");
        setText("post-call","");
        setText("post-next",route.id==="apliu" ? "接福華進階線 →" : "返回鴨寮線 →");
      }
    }
    return {refresh,project};
  }
  root.FoundryPostPanel={mount};
})(globalThis);

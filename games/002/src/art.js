(() => {
  "use strict";
  const node=typeof module === "object" && module.exports;
  const {Builder,TAU}=node ? require("./mesh.js") : Slipwake.mesh;
  const M=node ? require("./math.js") : Slipwake.math;
  const A=node ? require("./arena.js") : Slipwake.arena;
  const Relay=node ? require("./relay.js") : Slipwake.relay;
  const Signal=node ? require("./signal.js") : Slipwake.signal;
  const Freight=node ? require("./freight.js") : Slipwake.freight;
  const Site=node ? require("./site-data.js") : Slipwake.siteData;
  const C={ink:"#243940",deep:"#354c51",steel:"#647a7b",edge:"#9caba3",white:"#d8d6b9",
    gold:"#efa948",pale:"#ffd375",cyan:"#5bdfcc",red:"#ff8666",tar:"#334448"};
  const teamPaint=[
    {shell:"#36ac9e",light:"#81ead1",dark:"#27676a",visor:"#bcffe9",trim:"#f8b352"},
    {shell:"#e56e4d",light:"#ffb47d",dark:"#984c42",visor:"#ffe6ae",trim:"#e8cf9a"}
  ];
  function cargo(b,w,h,d,paint) {
    const palette={
      green:["#387d79","#62a198","#285957"], gold:["#ce913a","#edb355","#996b33"],
      red:["#a85f4f","#d48162","#794e48"],blue:["#526f7f","#7f9ba2","#3f5867"]
    };
    const [base,light,dark]=palette[paint];
    b.bevel(0,h/2,0,w,h,d,base,0.095,0.04);
    const count=Math.floor(w/0.37);
    for (let i=0;i<count;i++) {
      const x=(i-(count-1)/2)*(w-0.48)/count;
      b.box(x,h+0.018,0,0.10,0.035,d-0.24,light);
      for (const side of [-1,1]) b.box(x,h*0.51,side*d/2,0.095,h-0.3,0.085,light);
    }
    for (const side of [-1,1]) {
      b.box(0,0.11,side*d/2,w,0.14,0.13,dark);
      b.box(0,h-0.07,side*d/2,w,0.12,0.13,base);
      for (const end of [-1,1]) {
        const x=end*(w/2-0.085),z=side*(d/2-0.055);
        b.box(x,h/2,z,0.16,h+0.06,0.18,dark);
        b.box(x,h+0.025,z,0.17,0.09,0.19,C.edge);
        b.box(end*(w/2+0.025),h*0.5,side*d*0.22,0.07,h*0.82,0.055,C.white);
      }
    }
    b.tile(-w*0.30,h+0.043,0,0.65,d*0.6,dark);
    for (let i=0;i<3;i++) b.tile(-w*0.30+(i-1)*0.14,h+0.048,0,0.056,d*0.34,C.white);
    b.box(w*0.25,h*0.64,d/2+0.053,0.69,0.24,0.018,C.white);
    b.box(w*0.25-0.07,h*0.65,d/2+0.066,0.4,0.052,0.012,dark);
  }
  function crate(b,w,h,d,small=false) {
    const amber=small ? "#82918b" : "#d69d4e", frame=small ? "#485e61" : "#855f3a";
    b.bevel(0,h/2,0,w,h,d,amber,0.12,0.08);
    for (const side of [-1,1]) {
      b.box(side*(w/2-0.13),h/2,0,0.14,h+0.025,d,frame);
      b.box(0,h/2,side*(d/2-0.10),w,h+0.02,0.12,frame);
      b.box(0,h*0.16,side*d/2,w,0.20,0.075,C.ink);
      b.box(0,h*0.86,side*d/2,w,0.13,0.075,amber);
    }
    const v=w/2-0.23,k=d/2-0.2;
    b.line(-v,-k,v,k,0.11,C.pale,h+0.027);
    b.line(-v,k,v,-k,0.11,C.pale,h+0.029);
    b.beam([-v,0.25,d/2+0.015],[v,h-0.19,d/2+0.015],0.07,0.12,frame);
    b.beam([-v,h-0.19,d/2+0.016],[v,0.25,d/2+0.016],0.07,0.12,frame);
    b.tile(0,h+0.035,0,0.34,0.26,C.white);
  }
  function cooler(b,w,h,d) {
    b.bevel(0,h/2,0,w,h,d,"#516b70",0.15,0.09);
    b.bevel(0,h*0.88,0,w+0.035,0.20,d+0.035,"#9caaa1",0.12,0.045);
    for (const s of [-1,1]) {
      b.box(0,h*0.5,s*d/2,w-0.3,0.43,0.045,C.ink);
      for (let i=0;i<10;i++) b.box((i-4.5)*(w-0.4)/10,h*0.5,s*(d/2+0.035),0.08,0.39,0.045,C.steel);
    }
    for (const x of [-w*0.225,w*0.225]) {
      b.drum(x,h+0.045,0,0.52,0.11,0.52,16,C.deep);
      b.ring(x,h+0.11,0,0.43,0.50,20,C.edge);
      for (let i=0;i<6;i++) b.at(x,h+0.106,0,i*TAU/6,()=>{
        b.quad([-0.05,0,0.09],[-0.19,0,0.30],[0.03,0,0.41],[0.11,0,0.13],"#819394");
      });
      b.drum(x,h+0.135,0,0.12,0.07,0.12,8,C.tar);
    }
    b.box(0,h*0.6,d/2+0.07,0.30,0.23,0.035,C.gold);
  }
  function barrier(b,w,h,d) {
    b.bevel(0,h/2,0,w,h,d,"#9ba9a0",0.16,0.12);
    b.box(0,h*0.70,d/2,w-0.3,h*0.32,0.025,C.ink);
    for (let i=-2;i<=2;i++) {
      const x=i*0.47,y=h*0.70,z=d/2+0.022;
      b.quad([x-0.17,y-0.15,z],[x+0.02,y-0.15,z],[x+0.2,y+0.15,z],[x+0.01,y+0.15,z],C.gold);
    }
    b.tile(0,h+0.008,0,w-0.45,0.16,C.white);
    for (const s of [-1,1]) b.box(s*(w/2-0.34),0.12,0,0.47,0.22,d+0.28,C.deep);
  }
  function bolt(b,x,y,z,r=0.065) { b.drum(x,y,z,r,0.045,r,6,C.deep); }
  function bollard(b,x,y,z) {
    b.drum(x,y+0.08,z,0.34,0.16,0.34,8,C.tar);
    b.drum(x,y+0.28,z,0.20,0.39,0.20,8,"#303c3e");
    b.drum(x,y+0.51,z,0.26,0.13,0.26,8,C.ink);
  }
  function rail(b,x,z,len,yaw=0) {
    b.at(x,0,z,yaw,()=>{
      for (const px of [-len/2,0,len/2]) {
        b.box(px,0.03,0,0.27,0.12,0.27,C.ink);
        b.box(px,0.32,0,0.105,0.63,0.105,C.edge);
      }
      b.box(0,0.59,0,len+0.1,0.09,0.1,C.gold);
      b.box(0,0.30,0,len,0.045,0.055,C.steel);
    });
  }
  function chevrons(b,x,z,yaw,col,count=3,scale=1,y=0.035) {
    b.at(x,y,z,yaw,()=>{
      for (let i=0;i<count;i++) {
        const v=(i-(count-1)/2)*0.48*scale;
        b.line(v-0.20*scale,-0.45*scale,v+0.16*scale,0,0.13*scale,col,0);
        b.line(v+0.16*scale,0,v-0.20*scale,0.45*scale,0.13*scale,col,0);
      }
    });
  }
  function digits(b,value,x,z,size,col) {
    const parts=[[-0.32,-0.56,0.32,-0.56],[0.36,-0.5,0.36,-0.05],[0.36,0.05,0.36,0.50],
      [-0.32,0.56,0.32,0.56],[-0.36,0.05,-0.36,0.50],[-0.36,-0.5,-0.36,-0.05],[-0.32,0,0.32,0]];
    const glyphs=[[0,1,2,3,4,5],[1,2],[0,1,6,4,3],[0,1,2,3,6],[5,6,1,2],
      [0,5,6,2,3],[0,5,6,4,2,3],[0,1,2],[0,1,2,3,4,5,6],[0,1,2,3,5,6]];
    [...value].forEach((char,i)=>{
      for (const k of glyphs[char]) {
        const [ax,az,bx,bz]=parts[k],off=(i-(value.length-1)/2)*size*0.95;
        b.line(x+off+ax*size,z+az*size,x+off+bx*size,z+bz*size,0.12*size,col,0.035);
      }
    });
  }
  function deck(b) {
    const rand=M.rng(81244);
    // The fictional contest markings sit on a real, continuous working quay.
    // The symmetric playfield and its existing cover are intentionally unchanged.
    b.bevel(0,-0.085,0,27.95,0.165,16.82,"#465b5c",0.22,0.025);
    const shades=["#969a8f","#93988e","#969a90","#92988d","#999c91","#91978d"];
    for (let j=0;j<6;j++) for (let i=0;i<8;i++) {
      const w=3.46,d=2.75,x=(i-3.5)*w,z=(j-2.5)*d;
      b.tile(x,0.002,z,w-0.023,d-0.023,shades[Math.floor(rand()*shades.length)]);
      if ((i+j)%2===0) for (const s of [-1,1]) b.tile(x+s*(w/2-0.12),0.009,z+d/2-0.14,0.064,0.064,"#50635f");
    }
    // Court paint is cut around the access panels and worn in the traffic lanes.
    for (const s of [-1,1]) {
      const tint=s<0 ? "#537f78" : "#987d6c";
      b.tile(s*11.67,0.012,0,3.15,15.9,tint);
      b.tile(s*9.99,0.016,0,0.11,15.9,C.white);
      b.tile(s*13.28,0.015,0,0.10,15.9,C.white);
      for (let i=-6;i<=6;i+=2) b.tile(s*10.18,0.024,i,0.35,0.06,C.white);
      digits(b,s<0 ? "01" : "02",s*11.66,0,1.48,"#c3c9b6");
      chevrons(b,s*11.45,3.0,s<0 ? 0 : Math.PI,s<0 ? "#8fc4ae" : "#d3ab8b",3,0.9);
      for (const side of [-1,1]) {
        b.line(s*9.85,side*7.86,s*1.45,side*7.86,0.07,C.white);
        b.line(s*9.88,side*7.79,s*9.88,side*6.6,0.10,C.white);
        b.line(s*1.45,side*7.86,s*0.98,side*7.35,0.08,C.white);
      }
    }
    b.drum(0,0.007,0,2.62,0.012,2.62,48,"#697c79");
    b.ring(0,0.023,0,2.45,2.52,64,"#c5c7ae");
    for (let k=0;k<4;k++) {
      b.ring(0,0.029,0,2.13,2.22,14,k%2 ? "#d5ad66" : "#adb8a7",k*Math.PI/2+0.12,(k+1)*Math.PI/2-0.12);
      b.at(0,0,0,k*Math.PI/2,()=>b.tile(0,0.031,2.46,0.19,0.42,C.white));
    }
    // The crossed relay mark is stencilled into the centre plate.
    for (const s of [-1,1]) {
      b.at(0,0,0,s<0 ? Math.PI : 0,()=>{
        b.quad([-0.96,0.035,-0.18],[-0.32,0.035,0.55],[0.83,0.035,0.55],[0.45,0.035,0.15],"#c5c8b2");
      });
      for (let z=3.12;z<7.45;z+=0.83) b.tile(0,0.021,s*z,0.075,0.47,"#c0c3a9");
    }
    for (let i=0;i<82;i++) {
      const x=(rand()-0.5)*26,z=(rand()-0.5)*15,len=0.09+rand()*0.48;
      b.line(x,z,x+len,z+len*0.18,0.014+rand()*0.018,"#81928a",0.038);
    }
    for (const sz of [-1,1]) {
      for (let x=-12;x<=12;x+=4) {
        bolt(b,x,-0.008,sz*8.72,0.07);
      }
      for (const x of [-10.8,-4.4,4.4,10.8]) {
        b.tile(x,-0.012,sz*8.72,3.65,0.43,C.tar);
        for (let k=-3;k<=3;k++) b.line(x+k*0.47-0.14,sz*8.72-0.19,x+k*0.47+0.14,sz*8.72+0.19,0.205,C.gold,-0.005);
      }
      if (sz<0) for (const x of [-10,0,10]) rail(b,x,-9.22,x===0 ? 4.8 : 4.1);
    }
    for (const sx of [-1,1]) {
      const team=sx<0 ? C.cyan : C.red;
      for (const sz of [-1,1]) {
        rail(b,sx*14.81,sz*5.83,3.35,Math.PI/2);
        b.bevel(sx*14.33,0.19,sz*2.4,0.71,0.46,0.72,C.deep,0.12);
        b.bevel(sx*14.33,0.57,sz*2.4,0.46,0.42,0.51,C.steel,0.08);
        b.box(sx*14.33,0.83,sz*2.4,0.43,0.17,0.47,team,0.66);
        bollard(b,sx*14.24,-0.016,sz*8.6);
      }
      b.tile(sx*14.27,-0.013,0,0.67,3.78,C.tar);
      for (let i=-4;i<=4;i++) b.tile(sx*14.27,-0.006,i*0.40,0.59,0.13,C.steel);
      b.box(sx*15.21,-0.85,0,0.15,0.55,2.65,C.ink);
    }
    for (const x of [-6.25,6.25]) {
      for (const side of [-1,1]) b.box(x+side*0.28,-0.78,9.10,0.07,1.68,0.11,"#7c8077");
      for (let y=-1.45;y<0;y+=0.29) b.box(x,y,9.16,0.62,0.058,0.065,C.steel);
    }
    for (const block of A.blocks) {
      const {x,z,w,h,d,kind}=block;
      b.at(x,0,z,0,()=>{
        b.tile(0,0.042,0,w+0.18,d+0.18,"#566963");
        if (kind==="cargo") cargo(b,w,h,d,block.paint);
        if (kind==="vent") cooler(b,w,h,d);
        if (kind==="crate" || kind==="case") crate(b,w,h,d,kind==="case");
        if (kind==="barrier") barrier(b,w,h,d);
      });
    }
  }
  function tyre(b,x,y,z,r=0.31,yaw=0) {
    // An open ring, not a solid black disc: the quay photos show hanging tyres.
    b.at(x,y,z,yaw,()=>{
      for (let i=0;i<10;i++) {
        const a=i*TAU/10,c=(i+1)*TAU/10;
        const at=(t,k,d)=>[Math.sin(t)*r*k,Math.cos(t)*r*k,d];
        b.quad(at(a,.54,.09),at(c,.54,.09),at(c,1,.09),at(a,1,.09),"#283234");
        b.quad(at(a,1,-.09),at(a,1,.09),at(c,1,.09),at(c,1,-.09),"#344042");
        b.quad(at(a,.54,.09),at(a,.54,-.09),at(c,.54,-.09),at(c,.54,.09),"#1f2b2e");
      }
    });
  }
  function mobileCrane(b) {
    // A representative mobile lattice crane from the official location photos;
    // the machine's placement is authored, not a claim about parked equipment.
    b.bevel(0,.38,0,4.1,.52,1.72,"#c6a046",.12);
    for (const x of [-1.38,1.25]) for (const side of [-1,1]) {
      tyre(b,x,.39,side*.88,.40,side<0 ? Math.PI : 0);
      b.box(x,.72,side*.84,.92,.10,.31,"#746c4d");
    }
    for (const x of [-1.8,1.8]) {
      b.box(x,.37,0,.16,.15,2.65,"#303b3c");
      for (const side of [-1,1]) b.box(x,.10,side*1.23,.45,.16,.42,"#323c3e");
    }
    b.drum(-.25,.84,0,.72,.32,.72,10,"#343e3e");
    b.bevel(-.65,1.25,-.16,1.85,.75,1.28,"#d3a944",.11);
    b.bevel(-1.31,1.50,.61,.94,1.22,.73,"#b99d53",.09);
    b.box(-1.31,1.70,1.00,.75,.57,.025,"#4f686c");
    b.box(-.82,1.70,.62,.035,.57,.57,"#516c6f");
    b.box(-1.30,2.14,.61,1.05,.12,.88,"#d7c697");
    b.box(-1.66,1.12,-.52,.12,.64,.12,"#374344");
    for (const z of [-.26,.26]) {
      const low=t=>[.05+5.7*t,1.35+3.75*t,z];
      const high=t=>[.05+5.7*t,2.00+3.50*t,z];
      b.beam(low(0),low(1),.105,.11,"#39494b");
      b.beam(high(0),high(1),.105,.11,"#4d5756");
      for (let i=0;i<8;i++) {
        const a=i/8,c=(i+1)/8;
        b.beam(low(a),high(a),.05,.055,"#59615c");
        b.beam(i%2 ? high(a) : low(a),i%2 ? low(c) : high(c),.06,.06,"#55625d");
      }
      b.beam([-.80,1.60,z],[.20,3.10,z],.075,.075,"#343e40");
      b.beam([.20,3.10,z],[5.25,5.18,z],.022,.024,"#26373b");
    }
    b.box(5.75,5.3,0,.24,.3,.66,"#817957");
    for (const z of [-.15,.15]) b.beam([5.75,5.25,z],[5.75,1.1,z],.025,.025,"#25373a");
    b.bevel(5.75,1.0,0,.35,.28,.43,"#d4a849",.05);
    b.beam([5.75,.9,0],[5.75,.64,0],.08,.09,"#334045");
    b.beam([5.75,.64,0],[5.94,.70,0],.08,.09,"#334045");
  }
  function forklift(b) {
    b.bevel(0,.35,0,1.65,.55,.95,"#cc9e40",.12);
    b.bevel(-.57,.60,0,.57,.71,.91,"#e0b64f",.13);
    for (const x of [-.58,.55]) for (const side of [-1,1]) tyre(b,x,.32,side*.53,.31,side<0 ? Math.PI : 0);
    b.box(-.12,.75,0,.43,.17,.61,"#293638");
    b.box(-.33,1.02,0,.12,.48,.59,"#293638");
    for (const x of [-.65,.5]) for (const z of [-.43,.43]) b.beam([x,.7,z],[x,1.9,z],.055,.055,"#3e4c4b");
    b.box(-.07,1.94,0,1.41,.13,1.04,"#d4b455");
    for (const z of [-.34,.34]) {
      b.beam([.87,.15,z],[.81,2.15,z],.13,.12,"#324347");
      b.box(1.44,.18,z,1.12,.075,.15,"#697571");
    }
    b.box(.84,1.95,0,.14,.14,.83,"#33484a");
    b.box(.91,.43,0,.15,.35,.77,"#596865");
    b.box(-.39,2.06,0,.13,.15,.13,"#e7aa40",.7);
  }
  function lighter(b) {
    const hull=[[-6.4,-1.83],[-6.8,-1.10],[-6.8,1.10],[-6.4,1.83],[6.1,1.83],[6.8,1.15],[6.8,-1.15],[6.1,-1.83]];
    b.layers(0,0,[[-.15,hull.map(([x,z])=>[x*.96,z*.88])],[.50,hull]],"#453f36");
    b.layers(0,0,[[.50,hull],[.79,hull]],"#2c3839");
    b.tile(0,.8,0,12.45,3.28,"#847c64");
    b.at(-2.5,.8,0,0,()=>cargo(b,4.35,1.35,1.75,"red"));
    b.at(2.3,.8,-.47,0,()=>cargo(b,4.35,1.35,1.75,"green"));
    b.bevel(4.9,1.48,.54,1.75,1.34,1.19,"#c9c6ab",.12);
    b.box(4.9,1.74,1.15,1.36,.42,.03,"#405c65");
    b.bevel(4.9,2.20,.54,1.96,.16,1.42,"#a9aa96",.09);
    b.beam([4.6,2.23,.54],[4.6,3.12,.54],.06,.06,C.ink);
    for (const side of [-1,1]) for (const x of [-5.3,-1.7,1.7,5.3]) tyre(b,x,.60,side*1.88,.33,side<0 ? Math.PI : 0);
    for (const x of [-5.5,5.5]) bollard(b,x,.78,-1.17);
  }
  function harbourFerry(b) {
    // A small original double-deck commuter ferry; no operator branding or borrowed model.
    const hull=[[-3.35,-0.83],[-3.86,0],[-3.35,0.83],[3.35,0.83],[3.86,0],[3.35,-0.83]];
    b.layers(0,0,[[-0.10,hull.map(([x,z])=>[x*0.94,z*0.75])],[0.34,hull]],"#326b5d");
    b.layers(0,0,[[0.34,hull],[0.47,hull]],"#e6dab8");
    b.bevel(0,0.77,0,5.8,0.59,1.54,"#efe1bc",0.12,0.04);
    b.bevel(0,1.13,0,6.18,0.14,1.80,"#467d64",0.15,0.035);
    b.bevel(0,1.46,0,5.36,0.56,1.42,"#eee4c8",0.10,0.035);
    b.bevel(0,1.80,0,5.72,0.13,1.71,"#447c63",0.12,0.04);
    for (const side of [-1,1]) {
      for (const y of [0.80,1.48]) for (let i=-3;i<=3;i++) {
        b.box(i*0.68,y,side*(y<1 ? 0.78 : 0.72),0.46,0.32,0.035,"#304f55");
        b.box(i*0.68-0.09,y+0.045,side*(y<1 ? 0.802 : 0.742),0.035,0.23,0.012,"#a2c5b5");
      }
      for (const end of [-1,1]) {
        b.beam([end*2.98,0.51,side*0.65],[end*2.98,1.05,side*0.65],0.055,0.055,C.white);
        b.beam([end*2.98,1.05,side*0.65],[end*3.40,1.05,side*0.43],0.055,0.055,C.white);
      }
      for (const x of [-2.52,2.52]) {
        b.box(x,1.44,side*0.76,0.26,0.29,0.065,"#d47a41");
        b.box(x,1.44,side*0.805,0.12,0.13,0.03,C.white);
      }
    }
    b.bevel(0,1.93,0,1.44,0.15,0.66,"#c6c5ab",0.08);
    b.beam([-0.72,1.87,0],[-0.72,2.44,0],0.055,0.055,C.ink);
    b.box(-0.72,2.28,0,0.53,0.045,0.04,C.white);
    b.box(-0.69,2.43,0,0.10,0.08,0.08,C.gold,0.6);
    b.box(0,0.60,0.825,1.24,0.14,0.028,"#346f58");
    b.at(0,1.865,0,0,()=>digits(b,"12",0,0,0.48,"#cfccb3"));
  }
  const CONTEXT=Object.freeze({left:-72,right:82,back:-82,front:24});
  const stagePoints=feature=>feature.local.map(([x,z])=>[x/Site.metresPerUnit,z/Site.metresPerUnit]);
  const cross2=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  function clipPolygon(points) {
    let out=points.slice();
    for (const [axis,edge,sign] of [[0,CONTEXT.left,1],[0,CONTEXT.right,-1],[1,CONTEXT.back,1],[1,CONTEXT.front,-1]]) {
      const input=out; out=[];
      for (let i=0;i<input.length;i++) {
        const a=input[i],c=input[(i+1)%input.length],insideA=sign*(a[axis]-edge)>=0,insideC=sign*(c[axis]-edge)>=0;
        if (insideA) out.push(a);
        if (insideA!==insideC) {
          const t=(edge-a[axis])/(c[axis]-a[axis]);
          out.push([M.mix(a[0],c[0],t),M.mix(a[1],c[1],t)]);
        }
      }
    }
    return out;
  }
  function polygonPoints(points) {
    const p=points.filter((v,i)=>!i || Math.hypot(v[0]-points[i-1][0],v[1]-points[i-1][1])>1e-5);
    if (p.length>1 && Math.hypot(p[0][0]-p.at(-1)[0],p[0][1]-p.at(-1)[1])<1e-5) p.pop();
    for (let i=p.length-1;i>=0 && p.length>3;i--) {
      if (Math.abs(cross2(p[(i+p.length-1)%p.length],p[i],p[(i+1)%p.length]))<1e-6) p.splice(i,1);
    }
    const area=p.reduce((a,v,i)=>a+v[0]*p[(i+1)%p.length][1]-p[(i+1)%p.length][0]*v[1],0);
    return area>0 ? p.reverse() : p;
  }
  function polygon(b,points,y,color) {
    // Ear clipping retains the actual concave shoreline; a triangle fan would
    // incorrectly fill the harbour basin with land.
    const p=polygonPoints(points), remaining=p.map((_,i)=>i);
    while (remaining.length>3) {
      let clipped=false;
      for (let k=0;k<remaining.length;k++) {
        const ai=remaining[(k+remaining.length-1)%remaining.length],bi=remaining[k],ci=remaining[(k+1)%remaining.length];
        const a=p[ai],c=p[bi],d=p[ci];
        if (cross2(a,c,d)>=-1e-8) continue;
        if (remaining.some(j=>j!==ai && j!==bi && j!==ci && cross2(a,c,p[j])<=1e-8 && cross2(c,d,p[j])<=1e-8 && cross2(d,a,p[j])<=1e-8)) continue;
        b.tri([a[0],y,a[1]],[c[0],y,c[1]],[d[0],y,d[1]],color);
        remaining.splice(k,1);clipped=true;break;
      }
      if (!clipped) throw new Error("Invalid scene polygon");
    }
    if (remaining.length===3) b.tri(...remaining.map(i=>[p[i][0],y,p[i][1]]),color);
    return p;
  }
  function extrude(b,points,bottom,top,color,side=color) {
    const p=polygon(b,points,top,color);
    for (let i=0;i<p.length;i++) {
      const a=p[i],c=p[(i+1)%p.length];
      b.quad([a[0],bottom,a[1]],[c[0],bottom,c[1]],[c[0],top,c[1]],[a[0],top,a[1]],side);
    }
  }
  function clipSegment(a,c) {
    const dx=c[0]-a[0],dz=c[1]-a[1];let low=0,high=1;
    for (const [p,q] of [[-dx,a[0]-CONTEXT.left],[dx,CONTEXT.right-a[0]],[-dz,a[1]-CONTEXT.back],[dz,CONTEXT.front-a[1]]]) {
      if (Math.abs(p)<1e-9) { if (q<0) return null; continue; }
      const t=q/p;
      if (p<0) low=Math.max(low,t); else high=Math.min(high,t);
      if (low>high) return null;
    }
    const result=[[a[0]+dx*low,a[1]+dz*low],[a[0]+dx*high,a[1]+dz*high]];
    return Math.hypot(result[1][0]-result[0][0],result[1][1]-result[0][1])>.05 ? result : null;
  }
  const roadSegments=[];
  for (const road of Site.roads) {
    const points=stagePoints(road), lanes=M.clamp(Number(road.tags.lanes)||2,1,4);
    for (let i=1;i<points.length;i++) {
      const clipped=clipSegment(points[i-1],points[i]);
      if (clipped) roadSegments.push(Object.freeze({sourceId:road.id,name:road.name,nameZh:road.nameZh,kind:road.kind,lanes,width:lanes*1.625,points:clipped}));
    }
  }
  const labels=Site.roadLabels.map(label=>({id:label.sourceId,text:label.nameZh,en:label.name,x:label.local[0]/Site.metresPerUnit,y:label.name.includes("flyover") ? 3.8 : .8,z:label.local[1]/Site.metresPerUnit,source:"OpenStreetMap"}));
  const poolFeature=Site.landmarks.find(f=>f.kind==="pool-building");
  if (poolFeature) labels.push({id:poolFeature.id,text:poolFeature.nameZh,en:poolFeature.name,
    x:poolFeature.labelLocal[0]/Site.metresPerUnit,y:4.5,z:poolFeature.labelLocal[1]/Site.metresPerUnit,source:"OpenStreetMap footprint; authored roof profile"});
  const realScene=Object.freeze({
    axisBearing:Site.axisBearing,metresPerUnit:Site.metresPerUnit,context:CONTEXT,
    labels:Object.freeze(labels.map(Object.freeze)),roads:Object.freeze(roadSegments),
    note:"Road centre lines and land footprint use unwarped OSM coordinates; widths use 3.25m per tagged lane. Heights, equipment and the symmetric contest markings are authored interpretations.",
    props:Object.freeze([{kind:"mobile-crane",x:-18,z:4.2},{kind:"forklift",x:16.7,z:5.6},{kind:"lighter",x:-20,z:13.6},{kind:"ferry",x:8.4,z:11.6}].map(Object.freeze))
  });
  function ribbon(b,a,c,yA,yC,width,color) {
    const dx=c[0]-a[0],dz=c[1]-a[1],length=Math.hypot(dx,dz),nx=-dz/length*width/2,nz=dx/length*width/2;
    b.quad([a[0]-nx,yA,a[1]-nz],[a[0]+nx,yA,a[1]+nz],[c[0]+nx,yC,c[1]+nz],[c[0]-nx,yC,c[1]-nz],color);
  }
  function roadNetwork(b) {
    for (const road of roadSegments) {
      const [a,c]=road.points,dx=c[0]-a[0],dz=c[1]-a[1],length=Math.hypot(dx,dz),nx=-dz/length,nz=dx/length;
      const flyover=road.kind==="flyover";
      const height=p=>flyover ? .07+3.1*M.clamp((8-p[0])/44,0,1) : .035;
      const yA=height(a),yC=height(c),w=road.width;
      ribbon(b,a,c,yA,yC,w,"#59625f");
      for (const side of [-1,1]) {
        const ax=a[0]+nx*side*w/2,az=a[1]+nz*side*w/2,cx=c[0]+nx*side*w/2,cz=c[1]+nz*side*w/2;
        if (flyover) {
          b.beam([ax,yA-.16,az],[cx,yC-.16,cz],.17,.34,"#a1a295");
          b.beam([ax,yA+.15,az],[cx,yC+.15,cz],.08,.12,"#c3c2ab");
        } else {
          b.beam([ax,.04,az],[cx,.04,cz],.16,.14,"#b4b3a0");
        }
      }
      for (let lane=1;lane<road.lanes;lane++) {
        const offset=(lane/road.lanes-.5)*w;
        for (let d=.3;d<length;d+=2.3) {
          const e=Math.min(length,d+1.15),u=d/length,v=e/length;
          const p=[M.mix(a[0],c[0],u)+nx*offset,M.mix(a[1],c[1],u)+nz*offset];
          const q=[M.mix(a[0],c[0],v)+nx*offset,M.mix(a[1],c[1],v)+nz*offset];
          ribbon(b,p,q,M.mix(yA,yC,u)+.014,M.mix(yA,yC,v)+.014,.055,"#ddd7b8");
        }
      }
      if (flyover && Math.max(yA,yC)>1.5 && length>4) {
        const x=(a[0]+c[0])/2,z=(a[1]+c[1])/2,h=(yA+yC)/2;
        b.box(x,h/2-.15,z,.55,h-.3,.72,"#a3a293");
        b.box(x,h-.29,z,w*.86,.27,.63,"#a3a293");
      }
    }
    // Twin-arm lamps are visible in the government waterfront photographs.
    for (const x of [-39,-11,21,54]) {
      const candidates=roadSegments.filter(r=>r.name==="Shing Sai Road");
      let point=null,nearest=Infinity;
      for (const r of candidates) for (const p of r.points) if (Math.abs(p[0]-x)<nearest) { nearest=Math.abs(p[0]-x);point=p; }
      if (!point) continue;
      const z=point[1]-2.0;
      b.drum(point[0],2.8,z,.065,5.6,.065,6,"#7a8580");
      for (const side of [-1,1]) {
        b.beam([point[0],5.55,z],[point[0]+side*.72,5.76,z],.055,.055,"#929b8d");
        b.box(point[0]+side*.70,5.74,z,.47,.075,.18,"#d8d6b7");
      }
    }
  }
  function swimmingPool(b) {
    if (!poolFeature) return;
    const points=stagePoints(poolFeature),ring=polygonPoints(points);
    // Farrells describes a shell-shaped, zinc-clad roof on this triangular site.
    // Its map footprint is exact to the offline source; the low-poly roof height
    // and facets are a visual interpretation, not a measured building survey.
    extrude(b,ring,.10,2.15,"#bac3b8","#809a97");
    const crown=[42,7.2,-48];
    for (let i=0;i<ring.length;i++) {
      const a=ring[i],c=ring[(i+1)%ring.length];
      const at=p=>[p[0],2.8+1.2*Math.sin(Math.PI*M.clamp(p[0]/69,0,1)),p[1]];
      const aa=at(a),cc=at(c),tint=i%4===0 ? "#d4d9c9" : i%3===0 ? "#a4b4ab" : "#bac6bb";
      b.tri(crown,aa,cc,tint);
      b.quad([a[0],2.15,a[1]],[c[0],2.15,c[1]],cc,aa,"#718e90");
      b.beam(aa,cc,.07,.08,"#d0d3c2");
      if (Math.hypot(c[0]-a[0],c[1]-a[1])>10) b.beam(crown,aa,.065,.07,"#d1d7c8");
    }
  }
  function surroundings(b) {
    // Only this source crop is drawn; the full, metre-correct coastline and
    // offshore landmarks remain available in the accompanying geographic map.
    // Continue the actual coast inland, past the camera's far plane. Ending a
    // rectangle at the view crop would falsely put water behind the roads.
    const shore=stagePoints(Site.coastline[0]);
    extrude(b,[...shore,[shore.at(-1)[0],-250],[shore[0][0],-250]],-1.88,-.045,"#a5aa9d","#9c947d");
    for (const land of Site.landRings) {
      const points=clipPolygon(stagePoints(land));
      if (points.length>=3) extrude(b,points,-1.88,-.035,"#a2a495","#9d947c");
    }
    for (let x=-60;x<=60;x+=20) for (const z of [-16,0]) {
      if (z===0 && Math.abs(x)<16) continue;
      b.tile(x,-.027,z,19.86,z===0 ? 15.84 : 9.72,(x+z)%40 ? "#a4a696" : "#9fa394");
    }
    for (const z of [-11.0,-11.28]) b.line(-66,z,76,z,.045,"#c2b781",-.014);
    // Low vegetation at the landward boundary is deliberately generic. It is
    // colour/scale context from the location photos, not a mapped landmark.
    for (const x of [-55,-43,-31,-19,-7,5,17,29,41,53]) {
      b.drum(x,.65,-19,.12,1.3,.12,5,"#6b7160");
      b.drum(x,1.62,-19,.82,1.36,.71,6,"#70816b");
    }
    // Stone joints, tide stains, hanging tyres and black mooring heads replace
    // the old metal-sided island. They follow the mapped straight quay segment.
    for (let x=-68;x<=80;x+=4) {
      for (const y of [-.45,-.95,-1.45]) {
        b.quad([x,y,9.018],[x+3.94,y,9.018],[x+3.94,y+.018,9.018],[x,y+.018,9.018],"#73796b");
        b.box(x+(y<-.8 ? 1.9 : 0),y+.22,9.025,.022,.44,.025,"#777b6c");
      }
      if ([-52,-36,-20,-12,-4,4,12,20,36,52,68].includes(x)) {
        bollard(b,x,-.025,8.52);
        tyre(b,x,-.68,9.09,.37);
        b.beam([x,-.03,8.78],[x,-.47,9.10],.025,.025,"#56615b");
      }
    }
    b.box(5,-1.63,9.025,150,.29,.055,"#58675d");
    for (const x of [-12,-4,4,12]) {
      b.bevel(x,-.005,8.85,.70,.12,.28,"#555e55",.03,.015);
      b.bevel(x+.85,-.005,8.85,.70,.12,.28,"#c1bc9e",.03,.015);
    }
    roadNetwork(b);
    swimmingPool(b);
    b.at(-18,0,4.2,-Math.PI/2,()=>mobileCrane(b));
    b.at(16.7,0,5.6,.20,()=>forklift(b));
    b.at(-20,-1.72,13.6,.015,()=>lighter(b));
    // This original ferry is incidental harbour traffic, not a mapped route.
    b.at(8.4,-1.67,11.6,-.055,()=>harbourFerry(b));
    for (const [x,z,paint] of [[19.8,-3.2,"blue"],[25.2,-3.2,"red"],[-20.2,-7.3,"green"]]) {
      b.at(x,0,z,.015,()=>cargo(b,4.36,1.63,1.82,paint));
    }
    for (const [x,z,w] of [[-18,-2.6,3.5],[19.4,-8.5,4.2],[28.4,3.4,3.7]]) {
      b.bevel(x,.22,z,w,.45,2.05,"#8a8469",.03);
      b.bevel(x,.82,z,w-.12,.84,1.88,"#557267",.09,.035);
      for (const s of [-1,1]) b.beam([x+s*w*.31,.39,z-1.04],[x+s*w*.31,1.30,z+1.01],.035,.035,"#c0bba0");
    }
    // Open-backed yard shelters are representative cargo equipment, not invented
    // street-front buildings. Keep them outside every playable lane.
    for (const x of [-11.5,1,13.5]) {
      b.bevel(x,1.08,-14.5,5.6,2.15,2.65,"#a4a697",.04,.03);
      b.box(x,1.02,-13.15,4.95,1.64,.04,"#53675f");
      b.bevel(x,2.22,-14.5,6.0,.18,3.05,"#608178",.03,.02);
      for (let i=-2;i<=2;i++) b.box(x+i*1.02,1.08,-13.10,.055,1.92,.055,"#9b9f8c");
      b.at(x,.02,-11.93,0,()=>crate(b,1.30,.70,1.12,true));
    }
  }
  function world() {
    const b=new Builder();
    surroundings(b); deck(b);
    return b.finish();
  }
  function relayCore() {
    const b=new Builder();
    const hex=r=>Array.from({length:6},(_,i)=>[Math.sin(i*TAU/6)*r,Math.cos(i*TAU/6)*r]);
    b.layers(0,0,[[-0.38,hex(0.09)],[-0.12,hex(0.34)],[0.15,hex(0.34)],[0.41,hex(0.08)]],C.gold,0.8);
    b.drum(0,0.035,0,0.36,0.115,0.36,6,C.ink);
    b.drum(0,0.046,0,0.37,0.034,0.37,6,"#fff0b8",1);
    for (let i=0;i<3;i++) b.at(0,0,0,i*TAU/3,()=>{
      b.beam([0,-0.33,0.14],[0,-0.19,0.46],0.082,0.085,C.steel);
      b.beam([0,-0.19,0.46],[0,0.22,0.46],0.082,0.085,C.white);
      b.beam([0,0.22,0.46],[0,0.36,0.13],0.082,0.085,C.steel);
      b.box(0,0.025,0.49,0.075,0.17,0.03,C.cyan,0.85);
    });
    return b.finish();
  }
  function relayGates() {
    const b=new Builder(), r=Relay.RULES.gateRadius;
    Relay.gates.forEach((gate,team)=>{
      const color=team ? C.red : C.cyan;
      b.at(gate.x,0.055,gate.z,team ? 0 : Math.PI,()=>{
        b.ring(0,0,0,r-0.14,r,48,C.ink);
        for (let i=0;i<8;i++) {
          const start=i*TAU/8;
          b.ring(0,0.006,0,r-0.095,r-0.025,6,color,start+0.06,start+TAU/8-0.06,0.65);
        }
        chevrons(b,0,0,0,color,2,1,0.012);
        for (const side of [-1,1]) {
          b.bevel(0,0.10,side*(r+0.15),0.72,0.20,0.27,C.ink,0.06);
          b.box(0,0.22,side*(r+0.15),0.54,0.055,0.13,color,0.85);
        }
      });
    });
    return b.finish();
  }
  function signalPads() {
    const b=new Builder(), r=Signal.RULES.radius;
    for (const site of Signal.stations) b.at(site.x,0.048,site.z,0,()=>{
      b.drum(0,0.016,0,r,0.032,r,48,"#475659");
      b.ring(0,0.039,0,r-0.18,r,48,C.ink);
      b.ring(0,0.043,0,r-0.065,r-0.035,48,"#96a3a4");
      // Inlaid radio tracks keep the footing level across the whole capture circle.
      for (let i=0;i<4;i++) b.at(0,0,0,i*TAU/4,()=>{
        b.ring(0,0.042,0,r-0.38,r-0.34,10,i%2===0 ? "#8d929f" : "#a8ada2",0.10,1.38);
        b.bevel(0,0.035,r+0.07,0.49,0.07,0.22,C.deep,0.045);
        b.tile(0,0.074,r+0.07,0.30,0.075,"#c7b8f0",0.5);
      });
      b.drum(0,0.045,0,0.17,0.022,0.17,8,"#ded5ed");
      for (const angle of [-Math.PI/2,Math.PI/2]) for (const radius of [0.39,0.67]) {
        b.ring(0,0.044,0,radius-0.07,radius,10,"#a9a2b5",angle-0.79,angle+0.79);
      }
    });
    return b.finish();
  }
  function supplyCrate() {
    const b=new Builder(), shell="#467e99", lamp="#b9efff";
    b.bevel(0,0.12,0,1.14,0.18,0.92,C.ink,0.12);
    b.bevel(0,0.42,0,1.08,0.58,0.88,shell,0.12,0.065);
    b.bevel(0,0.72,0,1.17,0.13,0.97,"#c4d4ca",0.11);
    for (const side of [-1,1]) {
      b.box(side*0.40,0.43,0,0.085,0.61,0.91,C.deep);
      b.box(side*0.40,0.79,0,0.085,0.033,0.86,C.ink);
      b.box(0,0.44,side*0.45,0.36,0.075,0.035,lamp,0.8);
      b.box(0,0.44,side*0.45,0.082,0.28,0.038,lamp,0.8);
      b.beam([side*0.24,0.78,0],[side*0.14,1.02,0],0.075,0.10,C.deep);
    }
    b.beam([-0.16,1.02,0],[0.16,1.02,0],0.08,0.10,lamp,0.45);
    return b.finish();
  }
  function freightTrack() {
    const b = new Builder(), end = Freight.RULES.terminal;
    const sleepers = Math.floor(end/0.75);
    for (let i=-sleepers; i<=sleepers; i++) b.tile(i*0.75,0.046,0,0.15,0.97,C.deep);
    for (const side of [-1,1]) {
      b.tile(0,0.050,side*0.35,2*end+1.8,0.13,C.ink);
      b.tile(0,0.054,side*0.35,2*end+1.8,0.045,C.edge);
      const x = side*end, color = side>0 ? C.cyan : C.red;
      for (const z of [-0.78,0.78]) {
        b.bevel(x,0.12,z,1.65,0.15,0.26,C.deep,0.05);
        b.tile(x,0.198,z,1.4,0.09,color,0.85);
      }
      chevrons(b,x-side*1.25,0,side>0 ? 0 : Math.PI,color,2,0.65,0.057);
    }
    return b.finish();
  }
  function freightCart() {
    const b = new Builder();
    for (const side of [-1,1]) {
      b.bevel(0,0.18,side*0.35,1.7,0.24,0.22,C.ink,0.09);
      b.box(0,0.17,side*0.47,1.35,0.055,0.04,"#bce7d6",0.65);
    }
    b.bevel(0,0.37,0,1.94,0.25,1.22,"#de8e52",0.16);
    b.bevel(0,0.51,0,1.77,0.10,1.07,C.deep,0.12);
    // A pair of insulated lunch tins rides in the sling.
    for (const side of [-1,1]) {
      const x = side*0.40;
      b.drum(x,0.75,0,0.37,0.42,0.37,12,side>0 ? "#66aaa0" : "#d19b63");
      for (const y of [0.63,0.81,0.95]) b.drum(x,y,0,0.38,0.043,0.38,12,C.white);
      b.drum(x,1.00,0,0.29,0.08,0.29,12,C.steel);
      b.bevel(x,1.07,0,0.21,0.085,0.095,C.ink,0.03);
      for (const z of [-0.49,0.49]) b.box(side*0.77,0.53,z,0.15,0.11,0.085,"#fff1af",0.9);
    }
    return b.finish();
  }
  function runner(team,variant=0) {
    const p=teamPaint[team],body=new Builder(),leg=new Builder(),gun=new Builder();
    // A short, broad silhouette keeps the visor and shoulders readable from above.
    body.bevel(0,0.71,0,0.66,0.34,0.50,C.ink,0.11,0.065);
    body.bevel(0,1.00,0,0.90,0.58,0.59,p.shell,0.15,0.09);
    body.bevel(0,1.02,0.28,0.55,0.32,0.13,p.dark,0.07,0.04);
    body.box(-0.12,1.10,0.36,0.18,0.075,0.042,p.visor,0.50);
    body.box(0,0.74,0.24,0.58,0.105,0.13,"#3b4342");
    body.box(0.03,0.74,0.32,0.16,0.12,0.045,p.trim);
    body.bevel(0,1.10,-0.36,0.66,0.58,0.34,C.deep,0.09);
    for (const s of [-1,1]) {
      body.drum(s*0.23,1.11,-0.49,0.126,0.58,0.13,8,p.trim);
      body.bevel(s*0.46,1.02,0.055,0.31,0.47,0.41,p.dark,0.08);
      body.bevel(s*0.48,1.16,0.03,0.36,0.28,0.46,s<0 ? p.light : p.shell,0.09,0.065);
      body.bevel(s*0.47,0.90,0.23,0.22,0.22,0.27,"#344448",0.07);
    }
    body.bevel(0,1.56,0.02,0.85,0.66,0.71,p.shell,0.17,0.1);
    body.bevel(0,1.55,0.13,0.875,0.27,0.62,"#26373b",0.17,0.035);
    body.bevel(0,1.57,0.36,0.65,0.13,0.21,p.visor,0.065,0.024,0.55);
    body.bevel(0,1.77,-0.008,0.84,0.23,0.74,p.light,0.17,0.078);
    body.bevel(-0.18,1.885,-0.03,0.11,0.045,0.43,p.trim,0.035,0.016);
    for (const s of [-1,1]) body.bevel(s*0.425,1.55,0,0.12,0.26,0.32,C.deep,0.046);
    if (variant===0) {
      body.beam([-0.32,1.73,-0.23],[-0.36,2.03,-0.27],0.064,0.066,C.ink);
      body.box(-0.36,2.035,-0.27,0.082,0.075,0.081,p.trim,0.4);
    } else if (variant===1) {
      body.bevel(0,1.88,-0.02,0.34,0.17,0.6,p.dark,0.1);
      body.bevel(-0.49,0.98,0.17,0.22,0.65,0.63,p.shell,0.10);
    } else {
      for (const s of [-1,1]) body.bevel(s*0.33,1.82,-0.10,0.14,0.27,0.40,p.trim,0.055);
    }
    leg.bevel(0,0.45,0,0.33,0.49,0.38,p.dark,0.075);
    leg.bevel(0,0.39,0.13,0.32,0.27,0.24,p.shell,0.065);
    leg.bevel(0,0.17,0.075,0.38,0.29,0.57,C.ink,0.075,0.047);
    leg.box(0,0.12,0.32,0.24,0.075,0.061,C.steel);
    gun.bevel(0.43,0.97,0.47,0.25,0.26,0.58,"#293b40",0.055);
    gun.bevel(0.43,1.045,0.65,0.275,0.21,0.51,p.trim,0.06,0.038);
    gun.bevel(0.43,1.05,0.93,0.21,0.185,0.23,C.deep,0.035,0.02);
    gun.box(0.43,1.05,1.053,0.132,0.11,0.028,p.visor,0.85);
    gun.box(0.43,1.16,0.59,0.083,0.055,0.24,C.ink);
    return {body:body.finish(),leg:leg.finish(),gun:gun.finish()};
  }
  const api={world,realScene,runner,teamPaint,relayCore,relayGates,signalPads,supplyCrate,freightCart,freightTrack,
    extrude,swimmingPool,mobileCrane,bollard,tyre,digits};
  if (node) module.exports=api;
  else (globalThis.Slipwake ||= {}).art=api;
})();

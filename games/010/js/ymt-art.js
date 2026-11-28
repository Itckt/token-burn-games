/* Original, procedurally painted view towards the Tin Hau Temple compound,
   Yau Ma Tei. This is an illustrated composition, not a surveyed view from an
   actual cafe. Street labels are diagrammatic wayfinding, not the actual
   installation positions of street signs or a geographically projected map.
   No photograph, map tile, remote font or downloaded artwork is used.

   Architectural references (researched 2026-11-26):
   AMO: amo.gov.hk/en/historic-buildings/monuments/kowloon/monuments_126/index.html
   Development Bureau's 2020 heritage appraisal, Annex B pp.24–25:
   green glazed roofs; granite porch; red-brick boundary and bamboo balusters;
   ceramic dragon-and-pearl ridge with dragon-fish finials.
   TWGHs: rho.tungwah.org.hk/tc/built-heritage/4 (five buildings, gable roofs).
   Tourism Commission / City in Time: cityintime.hk/en/article/yau-ma-tei-tin-hau-temple-ca-1955/
   (banyan trees in the open space facing the compound).
   HKTB: discoverhongkong.com/eng/place-to-go/travel.guide-shanghai-street-kitchenware.html
   (woks and bamboo steamers on Shanghai Street). */
(function () {
  'use strict';
  const WIDTH=1536, HEIGHT=448;
  const chinese='"Noto Sans HK", "Microsoft JhengHei", "PingFang HK", sans-serif';
  const serif='"Noto Serif HK", "PMingLiU", "Songti TC", serif';
  // Coordinates are composition pixels, never real-world dimensions or heights.
  const buildings=Object.freeze([
    Object.freeze({x:318,width:164,ridge:192,main:false}),
    Object.freeze({x:489,width:153,ridge:183,main:false}),
    Object.freeze({x:650,width:286,ridge:153,main:true}),
    Object.freeze({x:944,width:157,ridge:184,main:false}),
    Object.freeze({x:1108,width:166,ridge:194,main:false})
  ]);
  const landmarks=Object.freeze({
    temple:[650,125,286,214], compound:[318,125,956,214],
    banyans:[[189,225],[1322,219]], forecourt:[234,339,1080,58],
    northWayfindingSign:[18,289,174,49], southWayfindingSign:[1338,294,174,49],
    shanghaiStreetPlaque:[1009,364,213,25],
    wayfindingIsDiagrammatic:true
  });
  function rect(c,x,y,w,h,color) { c.fillStyle=color; c.fillRect(x,y,w,h); }
  function shape(c,points,fill,stroke,width=1) {
    c.beginPath(); c.moveTo(...points[0]);
    for (const p of points.slice(1)) c.lineTo(...p);
    c.closePath(); c.fillStyle=fill; c.fill();
    if (stroke) { c.strokeStyle=stroke; c.lineWidth=width; c.stroke(); }
  }
  function ellipse(c,x,y,rx,ry,color) {
    c.beginPath(); c.ellipse(x,y,rx,ry,0,0,2*Math.PI); c.fillStyle=color; c.fill();
  }
  function line(c,points,color,width=1) {
    c.beginPath(); c.moveTo(...points[0]);
    for (const p of points.slice(1)) c.lineTo(...p);
    c.strokeStyle=color; c.lineWidth=width; c.stroke();
  }
  function type(c,text,x,y,size,color,family=chinese,weight=700) {
    c.fillStyle=color; c.font=weight+' '+size+'px '+family;
    c.textAlign='center'; c.textBaseline='middle'; c.fillText(text,x,y);
  }
  function palette(night) {
    return night ? {
      sky:['#263c56','#aa8a7b'], towers:['#4e6471','#626e79','#53666c','#746e75'],
      trim:'#9b9c91',glass:'#314b58',lit:'#e4bf7d',wall:'#a59780',stone:'#c4b9a0',
      shade:'#655d50',door:'#423c32',roof:'#2f514a',tile:'#648174',tileShade:'#233e39',
      ridge:'#b58d61',brick:'#755348',mortar:'#a37b61',bamboo:'#a69a79',
      leaf:['#254e45','#386353','#48745d','#5d7c63'],trunk:'#71634e',
      paving:'#8e9186',paveLine:'#777f79',road:'#52616a',kerb:'#c7bfa8',sign:'#e5e0cb'
    } : {
      sky:['#a1c8c6','#f1dfb6'],towers:['#adbbb1','#c9c2ad','#b1b9a6','#d5c0aa'],
      trim:'#e0d5b9',glass:'#6f8f88',lit:'#bac4a8',wall:'#c4bea5',stone:'#e1d5b6',
      shade:'#91836a',door:'#5f4c3a',roof:'#3c6b57',tile:'#85a380',tileShade:'#285343',
      ridge:'#c49a62',brick:'#a46c51',mortar:'#d1a177',bamboo:'#cab995',
      leaf:['#3f6b50','#537e56','#72935d','#8da36c'],trunk:'#8e7957',
      paving:'#d4c7a7',paveLine:'#b5b69a',road:'#87918a',kerb:'#eee0bc',sign:'#fff8e3'
    };
  }
  function tenement(c,x,top,w,p,variant,night) {
    const face=p.towers[variant%p.towers.length];
    rect(c,x,top,w,310-top,face);
    rect(c,x+4,top-6,w-8,8,p.trim); rect(c,x+9,top+3,w-18,4,p.shade);
    rect(c,x+w-11,top+8,4,292-top,p.trim);
    const columns=Math.max(2,Math.round(w/35));
    for (let row=0,y=top+19;y<294;y+=33,row++) {
      for (let col=0;col<columns;col++) {
        const xx=x+12+col*(w-17)/columns, ww=(w-26)/columns-6;
        const light=night && (row*7+col*11+variant)%5<2;
        rect(c,xx,y,ww,22,light ? p.lit : p.glass);
        rect(c,xx+ww*.49,y,1,22,p.trim);
        rect(c,xx-2,y+22,ww+4,3,p.trim);
        if ((row+col+variant)%3===0) {
          rect(c,xx+ww-8,y+16,13,8,night ? '#91958b' : '#d5d0b7');
          line(c,[[xx+ww-6,y+19],[xx+ww+3,y+19]],p.shade,1);
          line(c,[[xx+ww-6,y+22],[xx+ww+3,y+22]],p.shade,1);
        }
      }
      if (row%3===1) {
        rect(c,x+4,y+26,w-8,3,p.trim);
        for (let a=x+9;a<x+w-7;a+=8) rect(c,a,y+17,1,11,p.shade);
      }
    }
  }
  function dragonFish(c,x,y,side,p) {
    c.save(); c.translate(x,y); c.scale(side,1);
    c.beginPath(); c.moveTo(-12,4); c.quadraticCurveTo(4,0,5,-13);
    c.quadraticCurveTo(3,-18,-1,-16); c.lineTo(-5,-21); c.lineTo(3,-20);
    c.quadraticCurveTo(15,-13,10,-5); c.lineTo(18,-13); c.lineTo(15,1);
    c.quadraticCurveTo(4,8,-12,4); c.fillStyle=p.ridge; c.fill();
    ellipse(c,4,-13,1.4,1.4,p.tileShade); c.restore();
  }
  function ridge(c,x,y,w,p,main) {
    rect(c,x+13,y-4,w-26,7,p.ridge);
    rect(c,x+21,y-2,w-42,2,p.tile);
    if (main) {
      // A restrained silhouette of the documented Shiwan double-dragon crest.
      const mid=x+w/2;
      ellipse(c,mid,y-20,5.5,5.5,p.ridge);
      for (const side of [-1,1]) {
        c.save(); c.translate(mid,y); c.scale(side,1);
        c.beginPath(); c.moveTo(9,-14); c.quadraticCurveTo(28,-35,41,-16);
        c.quadraticCurveTo(51,-7,66,-10); c.strokeStyle=p.ridge; c.lineWidth=4; c.stroke();
        for (const [a,b] of [[16,-23],[31,-27],[44,-15],[57,-9]]) {
          shape(c,[[a,b],[a+4,b-7],[a+5,b+2]],p.ridge);
        }
        ellipse(c,11,-17,4,3,p.ridge); c.restore();
      }
      for (let i=0;i<11;i++) {
        const xx=x+35+i*(w-70)/10;
        rect(c,xx-2,y-9,4,7,i%2 ? p.tile : p.ridge);
        ellipse(c,xx,y-11,2,2,p.ridge);
      }
      dragonFish(c,x+17,y-4,1,p); dragonFish(c,x+w-17,y-4,-1,p);
    } else {
      for (const side of [-1,1]) {
        const xx=side<0 ? x+17 : x+w-17;
        line(c,[[xx-side*7,y],[xx,y-5],[xx+side*4,y-1]],p.ridge,3);
      }
    }
  }
  function temple(c,b,p,night) {
    const {x,width:w,ridge:y,main}=b, bottom=333, eave=y+(main ? 63 : 43), middle=x+w/2;
    // Side wall, recessed front facade, stone plinth and low front steps.
    rect(c,x+7,eave,w-14,bottom-eave,p.wall);
    rect(c,x+7,bottom-8,w-14,8,p.shade);
    rect(c,x+2,bottom,w-4,4,p.stone);
    rect(c,middle-w*.21,bottom+4,w*.42,3,p.shade);
    rect(c,middle-w*.24,bottom+7,w*.48,3,p.stone);
    for (let yy=eave+15;yy<bottom-10;yy+=10) {
      line(c,[[x+9,yy],[x+w-9,yy]],night ? '#8f826e' : '#b2ac93',.55);
    }
    const doorW=w*(main ? .28 : .31), doorTop=eave+(main ? 35 : 29);
    rect(c,middle-doorW/2-5,doorTop-5,doorW+10,bottom-doorTop+5,p.stone);
    rect(c,middle-doorW/2,doorTop,doorW,bottom-doorTop,p.door);
    rect(c,middle-doorW/2+4,doorTop+3,doorW-8,bottom-doorTop-5,night ? '#84603b' : '#302f25');
    rect(c,middle-1,doorTop+6,2,bottom-doorTop-8,night ? '#d0a161' : '#765938');
    // The granite lintel is a defining detail; only the known central name is labelled.
    rect(c,middle-w*.29,eave+7,w*.58,20,main ? p.stone : p.shade);
    if (main) type(c,'天 后 古 廟',middle,eave+17,18,night ? '#493a2b' : '#634c33',serif);
    else {
      for (let i=0;i<4;i++) line(c,[[middle-20+i*13,eave+13],[middle-17+i*13,eave+21]],p.stone,2);
    }
    for (const side of [-1,1]) {
      const cx=middle+side*w*.35;
      if (main) {
        rect(c,cx-8,bottom-22,16,22,p.shade);
        rect(c,cx-11,bottom-23,22,5,p.stone);
        rect(c,cx-4,eave+4,8,bottom-eave-26,p.stone);
        rect(c,cx-7,eave+8,14,4,p.ridge);
        rect(c,cx-7,bottom-30,14,6,p.stone);
      } else {
        rect(c,cx-10,eave+36,20,25,p.shade);
        rect(c,cx-8,eave+38,16,21,night ? '#b59b68' : '#78907b');
        rect(c,cx-1,eave+38,2,21,p.stone);
      }
      // A small painted frieze, drawn independently from simple floral shapes.
      ellipse(c,cx,eave+17,9,4,p.ridge);
      ellipse(c,cx-6,eave+16,3,2,p.roof); ellipse(c,cx+6,eave+18,3,2,p.roof);
    }
    const roof=[[x+18,y],[x+w-18,y],[x+w+3,eave-4],[x-3,eave-4]];
    shape(c,roof,p.roof,p.tileShade,1);
    c.save(); c.beginPath(); c.moveTo(...roof[0]); for(const point of roof.slice(1)) c.lineTo(...point); c.closePath(); c.clip();
    for (let xx=x-6;xx<x+w+6;xx+=5) {
      const tx=middle+(xx-middle)*.88;
      line(c,[[tx,y+3],[xx,eave-3]],p.tile,1.15);
    }
    for (let yy=y+7;yy<eave-3;yy+=7) line(c,[[x,yy],[x+w,yy]],p.tileShade,.8);
    c.restore();
    rect(c,x-3,eave-4,w+6,5,p.tileShade); rect(c,x-3,eave-1,w+6,3,p.ridge);
    for(let xx=x;xx<x+w;xx+=6) ellipse(c,xx,eave-.4,2.2,1.6,p.tile);
    ridge(c,x,y,w,p,main);
    if (main) {
      for (const side of [-1,1]) {
        const xx=middle+side*58;
        // Small stone lions flank the steps, separate from the porch columns.
        rect(c,xx-6,bottom+1,12,4,p.stone);
        ellipse(c,xx,bottom-5,5,7,p.stone); ellipse(c,xx+side*2,bottom-11,4,4,p.stone);
      }
    }
  }
  function boundary(c,x,w,p) {
    rect(c,x,312,w,33,p.brick);
    for (let y=315;y<345;y+=8) {
      line(c,[[x,y],[x+w,y]],p.mortar,.6);
      for (let xx=x+(y%16 ? 8 : 0);xx<x+w;xx+=19) line(c,[[xx,y],[xx,y+8]],p.mortar,.6);
    }
    rect(c,x,302,w,10,p.shade);
    rect(c,x,277,w,4,p.tileShade);
    for (let xx=x+7;xx<x+w-4;xx+=12) {
      rect(c,xx,282,3,21,p.bamboo);
      rect(c,xx-1,287,5,2,p.stone); rect(c,xx-1,297,5,2,p.stone);
    }
    rect(c,x-2,274,w+4,4,p.tile);
    for(let xx=x;xx<x+w;xx+=8) ellipse(c,xx,275,3,1.5,p.tileShade);
    for (const xx of [x,x+w-7]) {
      rect(c,xx,271,7,74,p.brick); rect(c,xx-2,267,11,5,p.tile);
    }
  }
  function banyan(c,x,y,scale,p,variant=0) {
    c.save(); c.translate(x,y); c.scale(scale,scale);
    ellipse(c,1,129,105,12,'rgba(43,63,42,.14)');
    // Forking trunks, long lateral branches and hanging aerial roots.
    c.strokeStyle=p.trunk; c.lineCap='round'; c.lineWidth=15;
    c.beginPath(); c.moveTo(-12,127); c.quadraticCurveTo(-3,62,-23,16);
    c.quadraticCurveTo(-49,-21,-101,-33); c.stroke();
    c.lineWidth=12; c.beginPath(); c.moveTo(13,127); c.quadraticCurveTo(14,66,43,28);
    c.quadraticCurveTo(66,8,111,-20); c.stroke();
    line(c,[[1,77],[1,21],[31,-21]],p.trunk,9);
    line(c,[[-11,40],[-50,14],[-76,-7]],p.trunk,7);
    for (let i=0;i<12;i++) {
      const xx=-82+i*15;
      line(c,[[xx,-25+(i%4)*7],[xx+Math.sin(i)*5,40+(i%5)*11]],p.trunk,.8);
    }
    const crowns=[[-97,-29,55,34],[-47,-52,65,40],[17,-49,64,42],[80,-31,67,39],
      [-65,-6,57,36],[-9,-9,76,39],[58,-2,58,34],[121,-13,43,28]];
    crowns.forEach(([a,b,rx,ry],i)=>ellipse(c,a,b,rx,ry,p.leaf[(i+variant)%3]));
    for (let i=0;i<43;i++) {
      const a=i*2.399963, radius=20+((i*23)%104);
      ellipse(c,Math.cos(a)*radius,Math.sin(a)*radius*.35-28,11+i%8,7+i%5,p.leaf[(i+variant)%4]);
    }
    for (const xx of [-11,2,13]) line(c,[[xx,117],[xx-11,130]],p.trunk,3);
    c.restore();
  }
  function streetSign(c,x,y,han,english,p,w=174) {
    rect(c,x+w/2-2,y+32,4,60,p.shade);
    rect(c,x-2,y-2,w+4,52,p.shade); rect(c,x,y,w,48,p.sign);
    type(c,han,x+w/2,y+15,19,'#354a40');
    type(c,english,x+w/2,y+36,12,'#354a40','Arial, sans-serif',600);
  }
  function kitchenShop(c,x,y,w,p,night) {
    rect(c,x,y,w,101,p.shade); rect(c,x+7,y+29,w-14,69,p.door);
    rect(c,x-3,y-3,w+6,27,night ? '#9b6c4d' : '#b96243');
    type(c,'廚 具',x+w/2,y+11,18,'#f4dfb4');
    for(let i=0;i<3;i++) {
      const xx=x+20+i*28;
      line(c,[[xx,y+30],[xx,y+42]],p.stone,2);
      ellipse(c,xx,y+51,11,11,night ? '#3b5052' : '#4e635b');
      ellipse(c,xx-2,y+49,6,6,night ? '#5e7167' : '#839284');
    }
    for(let i=0;i<4;i++) {
      rect(c,x+10,y+76+i*5,w-20,4,night ? '#b69d6c' : '#d2b47c');
      ellipse(c,x+w/2,y+76+i*5,(w-20)/2,3,p.ridge);
    }
  }
  function paint(c,width,height,night=false) {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width<=0 || height<=0) {
      throw new RangeError('A positive illustration size is required');
    }
    const p=palette(night);
    c.save(); c.scale(width/WIDTH,height/HEIGHT); c.beginPath(); c.rect(0,0,WIDTH,HEIGHT); c.clip();
    const sky=c.createLinearGradient(0,0,0,HEIGHT);
    sky.addColorStop(0,p.sky[0]); sky.addColorStop(1,p.sky[1]); rect(c,0,0,WIDTH,HEIGHT,sky);
    // Supporting residential blocks establish the dense city, without copying a facade.
    const towers=[[-34,43,162],[115,13,143],[245,55,137],[370,27,131],[488,69,154],
      [627,19,139],[756,48,122],[870,30,147],[1001,67,144],[1132,10,130],[1252,48,131],[1371,27,184]];
    towers.forEach(([x,y,w],i)=>tenement(c,x,y,w,p,i,night));
    rect(c,0,0,WIDTH,291,night ? 'rgba(47,66,85,.14)' : 'rgba(242,228,195,.18)');
    rect(c,0,298,WIDTH,105,p.paving);
    // The central hall is intentionally the largest of the five connected buildings.
    buildings.forEach(b=>temple(c,b,p,night));
    for (let i=0;i<buildings.length-1;i++) {
      const left=buildings[i].x+buildings[i].width,right=buildings[i+1].x;
      rect(c,left,244,right-left,88,p.shade); rect(c,left-2,239,right-left+4,5,p.tileShade);
    }
    boundary(c,304,414,p); boundary(c,870,417,p);
    // Forecourt paving and the unobstructed approach to the central doorway.
    for(let yy=349;yy<396;yy+=12) line(c,[[211,yy],[1328,yy]],p.paveLine,.7);
    for(let x=235;x<1330;x+=67) line(c,[[768+(x-768)*.78,342],[x,398]],p.paveLine,.7);
    for(const [x,y] of [[388,367],[1114,366]]) {
      rect(c,x,y,81,5,p.shade); rect(c,x+3,y-12,75,5,p.ridge);
      line(c,[[x+9,y-8],[x+9,y+7]],p.shade,3); line(c,[[x+70,y-8],[x+70,y+7]],p.shade,3);
    }
    banyan(c,189,225,1.07,p); banyan(c,1322,219,1.10,p,1);
    // A third, smaller crown makes the group of banyans read across the right edge.
    banyan(c,1493,244,.79,p,2);
    kitchenShop(c,13,259,110,p,night);
    // Facing east across the forecourt: north is left, south is right.
    // These are navigation labels, not a claim about real sign installations.
    streetSign(c,18,289,'← 眾坊街','Public Square St.',p);
    streetSign(c,1338,294,'街市街 →','Market Street',p);
    rect(c,0,397,WIDTH,7,p.kerb); rect(c,0,404,WIDTH,44,p.road);
    for(let x=37;x<WIDTH;x+=139) rect(c,x,434,69,3,night ? '#b3ae94' : '#d9d1ad');
    // Shanghai Street lies in front of the forecourt in this west-to-east composition.
    rect(c,1009,364,213,25,night ? '#c7c4ae' : '#e8dfc3');
    type(c,'上海街  Shanghai Street',1115,377,11,'#455a4b',chinese,600);
    for(const [x,y] of [[571,292],[1011,295]]) {
      rect(c,x-2,y,4,77,p.shade); rect(c,x-10,y-4,20,5,p.ridge);
      if(night) {
        ellipse(c,x,y+4,13,9,'rgba(255,211,139,.17)'); ellipse(c,x,y+1,5,3,'#f3d394');
        ellipse(c,x,y+76,29,5,'rgba(244,208,137,.10)');
      } else ellipse(c,x,y+1,5,3,p.stone);
    }
    c.restore();
  }
  const api={WIDTH,HEIGHT,buildings,landmarks,paint};
  if(typeof module==='object' && module.exports) module.exports=api;
  else (globalThis.PocketPlaces ||= {}).ymtArt=api;
})();

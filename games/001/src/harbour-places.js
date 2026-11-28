(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./harbour-data.js'));
  else root.Atlas.harbourPlaces = factory(root.Atlas.harbourData);
})(globalThis, function (data) {
  'use strict';

  // Facts come from the venue/operator or Hong Kong Government. Observation
  // posts, stamps and delivery tasks are original game additions, not facilities
  // represented as existing at the real locations.
  const sources = {
    ferry:{title:'運輸署 · 天星渡輪',url:'https://www.td.gov.hk/en/transport_in_hong_kong/public_transport/ferries/service_details/index.html'},
    clock:{title:'古物古蹟辦事處 · 鐘樓',url:'https://www.amo.gov.hk/en/historic-buildings/monuments/kowloon/monuments_43/index.html'},
    culture:{title:'康文署 · 香港文化中心',url:'https://www.lcsd.gov.hk/en/hkcc/35A/35A_exhibition.html'},
    space:{title:'香港太空館 · 關於我們',url:'https://hk.space.museum/en/web/spm/about-us.html'},
    art:{title:'發展局 · 藝術館外牆設計',url:'https://www.devb.gov.hk/en/home/my_blog/index_id_373.html'},
    garden:{title:'政府新聞公報 · 梳士巴利花園',url:'https://www.info.gov.hk/gia/general/201712/08/P2017120700363.htm'},
    avenue:{title:'星光大道 · 官方介紹',url:'https://www.avenueofstars.com.hk/en/about-aos/'},
    site:{title:'文化中心官方場地圖',url:'https://www.lcsd.gov.hk/en/hkcc/common/images/Maps/HKCC%20Site%20Map_202212.pdf'},
    promenade:{title:'香港旅遊發展局 · 尖沙咀海濱',url:'https://www.discoverhongkong.com/eng/place-to-go/travel.guide-tsim-sha-tsui-promenade.html'}
  };
  const content = [
    {id:'ferry',name:'Star Ferry Pier',localName:'尖沙咀天星碼頭',
      note:'天星碼頭向住維港。由呢度出發，沿海旁向東慢慢行。',
      showerNote:'碼頭簷篷提供一處遮蔭，雨線喺海上留低細細嘅痕跡。',
      nightNote:'碼頭燈光同對岸城市亮起，海面反映一條條光帶。',
      guide:'尖沙咀天星碼頭位於梳士巴利道，渡輪連接中環同灣仔。海濱步道喺附近鐘樓一帶起步，再沿九龍岸邊延伸。Star Ferry services connect this pier with Central and Wan Chai. 本作嘅觀察印記點同奶茶交收係遊戲設置。',
      sourceIds:['ferry','promenade'],
      stamp:{title:'渡海航線 · Ferry crossing',ink:'#387d73',
        note:'海港兩岸由渡輪連接；留意碼頭簷線同遠岸天際線嘅高低對比。呢個印記係今次步行嘅遊戲紀念。',
        strokes:[[[-.82,.04],[.75,.04],[.52,-.42],[-.50,-.42],[-.82,.04]],[[-.48,.04],[-.48,.43],[.40,.43],[.40,.04]],[[0,.43],[0,.79]],[[-.85,-.65],[-.45,-.56],[0,-.68],[.45,-.56],[.85,-.65]]]}}
    ,{id:'clock',name:'Former KCR Clock Tower',localName:'前九廣鐵路鐘樓',
      note:'紅磚鐘樓留喺原地，記住以前九廣鐵路總站嘅位置。',
      showerNote:'雨天嘅淺灰天空，襯得紅磚同白色鐘面更加清楚。',
      nightNote:'鐘面喺夜色中成為方向標記；試吓由塔腳退後望上去。',
      guide:'鐘樓建於 1915 年，以紅磚同花崗石建造。塔身高 44 米，上面另外有 7 米避雷針；舊總站拆卸後鐘樓保留至今，1990 年列為法定古蹟。Built in 1915, this surviving railway landmark combines red brick and granite.',
      sourceIds:['clock','site'],
      stamp:{title:'鐵路時間 · Railway time',ink:'#a36c4f',
        note:'望吓鐘面上方嘅八角鐘樓，同紅磚之間嘅白色裝飾。44 米指塔身，唔包括頂部 7 米避雷針。',
        strokes:[[[-.43,-.77],[-.43,.52],[.43,.52],[.43,-.77],[-.43,-.77]],[[-.56,-.77],[.56,-.77]],[[-.43,.52],[0,.84],[.43,.52]],[[0,.38],[-.19,.19],[0,0],[.19,.19],[0,.38]],[[0,.29],[0,.19],[.12,.19]]]}}
    ,{id:'culture',name:'Hong Kong Cultural Centre',localName:'香港文化中心',
      note:'向上翹起嘅曲線屋頂，喺鐘樓旁邊展開另一種城市輪廓。',
      showerNote:'沿有蓋通道行一段，再望返露天廣場上嘅雨。',
      nightNote:'廣場亮起燈，文化中心嘅弧線喺暗天底下更加突出。',
      guide:'香港文化中心於 1989 年 11 月 8 日開幕。康文署將佢標誌性陡斜曲線比喻為展翼大鳥；呢種輪廓同旁邊嘅歷史鐘樓形成對比。Opened in 1989, the centre is recognised for its steep curved profile.',
      sourceIds:['culture','site'],
      stamp:{title:'海邊展翼 · Harbour wings',ink:'#a3786a',
        note:'企遠少少睇，屋頂兩邊向上揚，中間較低。改變觀察方向，曲線重疊嘅層次都會改變。',
        strokes:[[[-.86,.71],[-.63,.12],[-.32,-.13],[0,-.25],[.33,-.12],[.63,.16],[.86,.71]], [[-.86,.71],[-.86,-.68],[.86,-.68],[.86,.71]],[[-.57,-.32],[-.57,-.68]],[[0,-.39],[0,-.68]],[[.57,-.32],[.57,-.68]]]}}
    ,{id:'space',name:'Hong Kong Space Museum',localName:'香港太空館',
      note:'白色蛋形穹頂一眼就認得，望天空嘅旅程亦可以喺地面開始。',
      showerNote:'濕地反光令白色圓頂嘅輪廓變得柔和。',
      nightNote:'由穹頂望向天空，試吓比較人造燈光同星空嘅亮度。',
      guide:'香港太空館於 1980 年 10 月啟用，蛋形圓頂係建築最鮮明嘅特徵。官方所講嘅 23 米直徑係館內天象廳投影幕，唔係外面圓頂嘅尺寸。The museum opened in 1980; its egg-shaped dome houses the planetarium.',
      sourceIds:['space','site'],
      stamp:{title:'地上的星空 · A sky within',ink:'#657e9b',
        note:'外面望到嘅蛋形殼，同入面呈現天空嘅投影幕，係兩樣唔同嘅結構。先觀察圓頂，再轉身望真實天空。',
        strokes:[[[-.85,-.46],[-.78,.06],[-.49,.52],[0,.76],[.49,.52],[.78,.06],[.85,-.46],[-.85,-.46]],[[-.94,-.67],[.94,-.67]],[[-.46,-.43],[-.36,.02],[0,.36],[.36,.02],[.46,-.43]]]}}
    ,{id:'art',name:'Hong Kong Museum of Art',localName:'香港藝術館',
      note:'外牆一格格摺面，將維港水波變成有陰影嘅建築表面。',
      showerNote:'陰天之下，摺面外牆嘅明暗差變柔；近睇仍見到凹凸節奏。',
      nightNote:'臨海玻璃同外牆摺面，喺夜色中分成兩種光澤。',
      guide:'藝術館翻新外牆嘅摺面靈感來自維多利亞港水波。建築署以凹凸組件令外牆隨光線變化呈現波紋效果。The renovated façade draws on Victoria Harbour waves; changing light reveals its folded surface.',
      sourceIds:['art','site'],
      stamp:{title:'水波外牆 · Folded ripples',ink:'#547f87',
        note:'由斜角望外牆，留意同一組摺面一邊亮、一邊暗。呢個光影想法來自旁邊海港嘅波紋。',
        strokes:[[[-.85,.61],[-.43,.43],[0,.61],[.43,.43],[.85,.61]],[[-.85,.19],[-.43,.01],[0,.19],[.43,.01],[.85,.19]],[[-.85,-.23],[-.43,-.41],[0,-.23],[.43,-.41],[.85,-.23]],[[-.85,-.65],[.85,-.65]]]}}
    ,{id:'garden',name:'Salisbury Garden',localName:'梳士巴利花園',
      note:'藝術館同太空館之間，梳士巴利花園為海旁留低一段綠色空間。',
      showerNote:'雨水落喺樹葉同路面，露天花園嘅顏色變深。',
      nightNote:'放慢腳步，喺樹影同海旁燈光之間搵一條安靜路線。',
      guide:'梳士巴利花園位於香港藝術館、藝術廣場同香港太空館之間。2017 年完成活化後重新開放，結合文化、園景同藝術。Salisbury Garden links the museums and Art Square with a landscaped public space.',
      sourceIds:['garden','site'],
      stamp:{title:'兩館之間 · Between museums',ink:'#628762',
        note:'花園唔係遠離城市，而係嵌喺兩間博物館同海濱步道之間。試吓同時喺畫面放入樹冠同建築輪廓。',
        strokes:[[[0,-.81],[0,.04]],[[0,-.02],[-.50,.06],[-.74,.41],[-.25,.49],[0,-.02]],[[0,.18],[.26,.69],[.75,.78],[.67,.31],[0,.18]],[[-.61,-.77],[.61,-.77]]]}}
    ,{id:'avenue',name:'Avenue of Stars',localName:'星光大道',
      note:'電影記憶留喺海旁，手印同維港天際線放喺同一條散步路上。',
      showerNote:'雨幕令對岸天際線退後，近處欄杆同路面就更搶眼。',
      nightNote:'一邊係星光大道，一邊係對岸城市光點；呢度啱影一張夜景。',
      guide:'星光大道向香港電影界致敬。2019 年翻新後，過百個影人手印嵌入木質扶手，方便近距離觀看；沿途亦有電影人物雕像。Celebrity handprints are set into the waterfront handrails. 本作以原創圖案示意，冇複製真人手印。',
      sourceIds:['avenue','promenade'],
      stamp:{title:'海旁星光 · Waterfront cinema',ink:'#a4874a',
        note:'真實星光大道將影人手印搬到扶手上，令觀賞高度更接近行人。遊戲印記用一粒原創五角星記低呢段路。',
        strokes:[[[0,.83],[.23,.25],[.83,.23],[.36,-.17],[.49,-.77],[0,-.42],[-.49,-.77],[-.36,-.17],[-.83,.23],[-.23,.25],[0,.83]]]}}
  ];
  const studies = {
    clock:{name:'鐘樓迎光',zoom:2,light:'day',brief:'喺觀察點用 2× 鏡頭，日光下將鐘面放入中央。'},
    space:{name:'地上的白色星球',zoom:1,light:'day',brief:'喺太空館觀察點，用 1× 鏡頭喺日光下將圓頂放入中央。'},
    art:{name:'水波入夜',zoom:1,light:'night',brief:'喺藝術館觀察點，用 1× 鏡頭喺夜晚將上層玻璃外牆放入中央。'}
  };
  const walks = [
    {id:'harbour-history',name:'由碼頭到藝術館',intro:'沿海旁由渡輪時代行到文化與藝術，四個外觀觀察點串起一段城市日常。',stops:[
      {id:'ferry',note:'向海望，碼頭係海岸同渡輪之間嘅接點。沿岸向東，可以行到鐘樓。'},
      {id:'clock',note:'先睇鐘面，再留意塔頂八角鐘樓。紅磚同白色裝飾互相襯托。'},
      {id:'culture',note:'退後望完整屋頂：兩側高、中間低，曲線好似展開嘅翅膀。'},
      {id:'art',note:'由唔同角度望藝術館外牆，觀察水波般摺面點樣接住光。'}]},
    {id:'harbour-sky-stars',name:'由星空到星光',intro:'由太空館經梳士巴利花園，走向電影同海港交會嘅海濱。',stops:[
      {id:'space',note:'認住白色蛋形穹頂。館內投影幕同外殼係兩個唔同結構。'},
      {id:'garden',note:'花園將藝術館、太空館同海旁步道連喺一齊。搵一個有樹亦有建築嘅角度。'},
      {id:'avenue',note:'沿欄杆望向維港。真實大道嘅手印鑲喺扶手上，呢個遊戲用原創圖案作示意。'}]}
  ];
  const challengeConfig = {
    prefix:'campus-atlas.challenge.harbour.v1.',idleTitle:'海旁小任務',deliveryTarget:360,spillPerMetre:.12,
    catalogue:[
      {id:'delivery',title:'海旁奶茶跑腿',subtitle:'沿住維港送兩杯',
        description:'由天星碼頭嘅遊戲集合點拎兩杯奶茶，送去藝術館同星光大道。交收點係遊戲設置。',
        stops:['ferry','art','avenue'],
        clues:['去天星碼頭附近嘅遊戲觀察標記按 E 拎餐；呢個交收點唔係真實店舖，拎到先計時。',
          '第一站：香港藝術館海旁觀察點。跟導航行，按 E 交收；跑得快會灑茶，慢慢行就穩陣啲。',
          '第二站：星光大道觀察點。沿海邊行到終點按 E；超過目標時間都可以完成。'],
        startMessage:'海旁跑腿開始！先去天星碼頭嘅遊戲觀察點拎兩杯奶茶。',
        pickupMessage:'奶茶拎好喇！沿海旁送去香港藝術館。計時開始。',
        progressMessage:'藝術館交收完成！仲有一杯送去星光大道。',
        completeMessage:'兩杯都送到喇！順便行咗一段尖沙咀海旁。'},
      {id:'trail',title:'海旁尋景',subtitle:'讀線索，認地標',
        description:'三條廣東話線索，分別搵鐘樓、太空館同電影海旁；想自己估，可以唔開提示。',
        stops:['clock','space','avenue'],
        clues:['火車總站已經搬走，紅磚高塔仲喺度報時。四十四米塔身，記住尖沙咀嘅鐵路年代。',
          '白色蛋殼唔會孵出雀仔，裡面反而有另一片天空。行去呢個望星星嘅地方。',
          '呢度嘅星唔一定掛喺天上，電影人嘅手印喺海邊扶手排隊。搵到邊條大道？'],
        startMessage:'海旁尋景開始：睇線索，親自搵出第一個地標。',
        completeMessage:'鐵路、星空、電影三個地標都搵齊喇！'}
    ]
  };
  function numbers(value,length) {return Array.isArray(value) && value.length===length && value.every(Number.isFinite);}
  function create(points=data.points) {
    return content.map(entry=>{
      const anchor=points[entry.id];
      if(!anchor || !numbers(anchor.point,2) || !numbers(anchor.view,4) || !numbers(anchor.stampAt,2)) {
        throw new TypeError('Missing harbour anchors for '+entry.id);
      }
      const place={...entry,point:anchor.point.slice(),view:anchor.view.slice(),
        sources:entry.sourceIds.map(id=>({...sources[id]})),
        stamp:{...entry.stamp,at:anchor.stampAt.slice(),floor:anchor.floor || 0},
        realPlace:true,gameMarker:true};
      if(anchor.geo) place.geo={...anchor.geo};
      else if(Number.isFinite(anchor.latitude) && Number.isFinite(anchor.longitude)) {
        place.geo={latitude:anchor.latitude,longitude:anchor.longitude};
      }
      if(anchor.source) place.coordinateSource=anchor.source;
      if(studies[entry.id] && numbers(anchor.studyTarget,3)) {
        place.study={...studies[entry.id],...anchor.study,target:anchor.studyTarget.slice()};
      }
      return place;
    });
  }
  return {create,content,sources,walks,challengeConfig,studies};
});

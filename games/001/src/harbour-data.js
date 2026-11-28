(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Atlas.harbourData = factory();
})(globalThis, function () {
  'use strict';
  // OSM-derived numeric anchors: © OpenStreetMap contributors, ODbL 1.0.
  // Buildings, road widths and coastline below are an authored schematic,
  // aligned to the LCSD December 2022 site plan; they are not survey polygons.
  const ORIGIN = Object.freeze({latitude:22.29359, longitude:114.16954});
  const R = 6371008.8, RAD = Math.PI / 180;
  const ATTRIBUTION = '© OpenStreetMap contributors';
  const SNAPSHOT_DATE = '2026-11-26';
  function project(latitude, longitude) {
    const x=(longitude-ORIGIN.longitude)*RAD*R*Math.cos(ORIGIN.latitude*RAD);
    const z=-(latitude-ORIGIN.latitude)*RAD*R;
    // Canonical zero keeps the editable JSON snapshot identical to runtime data.
    return [x===0?0:x,z===0?0:z];
  }
  function unproject(x,z) {
    return {latitude:ORIGIN.latitude-z/(RAD*R),
      longitude:ORIGIN.longitude+x/(RAD*R*Math.cos(ORIGIN.latitude*RAD))};
  }
  const anchors = [
    {id:'ferry',name:'尖沙咀天星碼頭',latitude:22.29354,longitude:114.16799,
      osm:'relation/14941144',source:'https://hk.geoview.info/jian_sha_ju_tian_xing_ma_tou_tsim_sha_tsui_star_ferry_pier,14941144r'},
    {id:'clock',name:'前九廣鐵路鐘樓',latitude:22.29359,longitude:114.16954,
      osm:'way/37664321',source:'https://mapcarta.com/W37664321'},
    {id:'culture',name:'香港文化中心',latitude:22.29372,longitude:114.17021,
      osm:'way/37664345',source:'https://mapcarta.com/25588672'},
    {id:'space',name:'香港太空館',latitude:22.29422,longitude:114.17187,
      osm:'way/184731574',source:'https://mapcarta.com/25588674'},
    {id:'art',name:'香港藝術館',latitude:22.29353,longitude:114.17203,
      osm:'node/10578103641',source:'https://mapcarta.com/25588676'},
    {id:'garden',name:'梳士巴利花園',latitude:22.29395,longitude:114.17279,
      osm:'way/37664698',source:'https://mapcarta.com/W37664698'},
    {id:'avenue',name:'星光大道西段',latitude:22.29320,longitude:114.17185,
      geonames:6951519,source:'https://mapcarta.com/26248716'}
  ];
  // These are safe game observation points, not real facilities or map nodes.
  const observations = {
    ferry:{view:[-106,-22,-1.8,.07],stampAt:[-104,-17]},
    clock:{view:[-25,29,.71,.52],stampAt:[-18,20],studyTarget:[0,25,0]},
    culture:{view:[149,28,-1.1,.19],stampAt:[143,27],studyTarget:[69,17,-14]},
    space:{view:[222,-115,2.74,.25],stampAt:[215,-112],studyTarget:[240,13,-70]},
    art:{view:[313,26,-1.91,.17],stampAt:[310,24],studyTarget:[257,14,7]},
    garden:{view:[364,-9,-.73,.05],stampAt:[364,-10]},
    avenue:{view:[529,-3,1.78,.03],stampAt:[529,-3],studyTarget:[605,3,-25]}
  };
  const points = Object.fromEntries(anchors.map(a=>[a.id,Object.assign({},a,{point:project(a.latitude,a.longitude)},observations[a.id])]));
  const bounds = {west:-220,east:700,north:-200,south:100};
  const coastline = [[-220,0],[-180,5],[-100,27],[-40,42],[40,48],[150,48],[240,48],[360,38],[490,18],[650,-35],[700,-58]];
  const footprints = {
    ferry:{cx:points.ferry.point[0],cz:-3,width:76,depth:28,height:12},
    clock:{cx:0,cz:0,width:9,depth:9,height:44,lightningRod:7},
    culture:{cx:points.culture.point[0],cz:points.culture.point[1],width:114,depth:66,height:34},
    space:{cx:points.space.point[0],cz:points.space.point[1],width:65,depth:46,height:21},
    art:{cx:points.art.point[0],cz:points.art.point[1],width:78,depth:43,height:27},
    garden:{cx:points.garden.point[0],cz:points.garden.point[1],width:64,depth:51,height:0},
    regent:{cx:438,cz:-64,width:115,depth:75,height:62},
    musea:{cx:580,cz:-96,width:130,depth:70,height:42},
    starHouse:{cx:-144,cz:-107,width:91,depth:63,height:70},
    peninsula:{cx:180,cz:-182,width:92,depth:55,height:69}
  };
  const roads = [
    {id:'salisbury',name:'梳士巴利道',english:'Salisbury Road',from:[-175,-145],to:[700,-145],width:23},
    {id:'canton',name:'廣東道',english:'Canton Road',from:[-76,-200],to:[-76,-69],width:18},
    {id:'nathan',name:'彌敦道',english:'Nathan Road',from:[248,-200],to:[248,-145],width:21},
    {id:'terminus',name:'天星碼頭巴士總站',english:'Star Ferry Bus Terminus',from:[-178,-43],to:[-60,-43],width:24}
  ];
  // The 440m published promenade length is a reference, not a claim that every
  // reconstructed vertex is measured. This centreline follows the official map.
  const avenueRoute = [[238,38],[360,28],[490,8],[650,-45],[669,-53]];
  const sitePlan = 'https://www.lcsd.gov.hk/en/hkcc/common/images/Maps/HKCC%20Site%20Map_202212.pdf';
  const accuracy = {
    units:'1 world unit = 1 metre',
    anchors:'OSM/GeoNames point coordinates rounded by the cited public indexes; not building footprints.',
    layout:'Road topology, coastline and building footprints reconstructed approximately from the LCSD site plan; widths, heights except the Clock Tower and observation positions are authored estimates.',
    clock:'44m tower and 7m lightning rod: Antiquities and Monuments Office.',
    avenue:'Published length 440m; the playable route is an approximate reconstruction.',
    weather:'HKO 1991–2020 climate normals plus selectable simulated rain, not live observations.'
  };
  return {ORIGIN,R,ATTRIBUTION,SNAPSHOT_DATE,project,unproject,anchors,points,bounds,coastline,footprints,roads,avenueRoute,sitePlan,accuracy};
});

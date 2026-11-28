(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.FieldAtlas = root.FieldAtlas || {};
    root.FieldAtlas.eastdamData = factory();
  }
})(globalThis, function () {
  "use strict";

  // The 71 horizontal positions below are an unshortened official AFCD/CSDI
  // LineString, not a traced map or a generated Hong Kong-looking path.
  // Copyright / IP: Government of the Hong Kong Special Administrative Region,
  // Agriculture, Fisheries and Conservation Department. Source: CSDI Portal.
  // Re-use conditions: https://portal.csdi.gov.hk/csdi-webpage/doc/TNC
  // See data/east-dam-trail.geojson and data/east-dam-provenance.json.
  // IMPORTANT: CSDI supplies 2D geometry only. Heights in `trail` and `trail3D`
  // are explicitly illustrative design heights, NOT measured elevation data.
  const origin = { lat: 22.3636534891, lon: 114.3742170793 };
  const metresPerDegree = { lat: 110735.21228310942, lon: 102996.80395974917 };
  const positions = [
    [22.362057132925298,114.37169312641731],
    [22.362080060490406,114.37170137785567],
    [22.36225396112583,114.37173655629093],
    [22.36244696422567,114.37178203634105],
    [22.36267434873942,114.37184811429624],
    [22.362980055501637,114.37195334803006],
    [22.36331057669258,114.37208738837737],
    [22.363564646717148,114.37221515750083],
    [22.363830161439896,114.37236349314824],
    [22.364122390453304,114.37254885807388],
    [22.364408848471765,114.3727650428943],
    [22.364655167237775,114.3729791160044],
    [22.36489382304239,114.37320756603795],
    [22.365113353688866,114.37344420972127],
    [22.36534723061658,114.37372996648563],
    [22.365379238700125,114.37378534857346],
    [22.365399301403883,114.37384873458092],
    [22.3654023013685,114.3738850644798],
    [22.365406653127142,114.37393776487801],
    [22.365402221899807,114.37397184442702],
    [22.365393098712715,114.37404200517028],
    [22.365366180178338,114.37409570039787],
    [22.36532358665916,114.37415739324265],
    [22.365275021930593,114.3742214845208],
    [22.36522051323007,114.37426712105277],
    [22.365104067014318,114.37433271948714],
    [22.365004033838055,114.37439673799713],
    [22.364909953299275,114.37447279339469],
    [22.364806121980642,114.37459214321181],
    [22.36473212135656,114.3747171487834],
    [22.364601214021377,114.37501851064701],
    [22.364543543607954,114.37520930126644],
    [22.36450081494807,114.37538086569025],
    [22.364458030971374,114.37559734107138],
    [22.364442208181757,114.37572563531556],
    [22.36443005366285,114.3759044606161],
    [22.364399270808285,114.37606641807494],
    [22.364379046111793,114.37613536039575],
    [22.364343124587407,114.37622994328396],
    [22.364316953309345,114.37628123284976],
    [22.364272114285935,114.3763485351294],
    [22.363998649596716,114.37671545411436],
    [22.36397101901136,114.37674027557993],
    [22.363937450784743,114.37674102963004],
    [22.363915095014693,114.37672335450794],
    [22.36390243726182,114.37670408833259],
    [22.363904723442452,114.37666559634613],
    [22.364011566755398,114.37652379812161],
    [22.364037728220236,114.376480528348],
    [22.364176973692118,114.37607331953116],
    [22.364207714141177,114.37594584777446],
    [22.364218275338715,114.37584962493347],
    [22.364222867159995,114.37575499753098],
    [22.364212565177805,114.37564029982939],
    [22.364057781817777,114.37472822545165],
    [22.36404892292928,114.37465282725088],
    [22.364051262581523,114.37456942424967],
    [22.364066093731072,114.37448557672498],
    [22.364067626661654,114.37447706893144],
    [22.36409371179305,114.37438120778258],
    [22.36415272018488,114.37413729831236],
    [22.364194688970088,114.37397833711881],
    [22.36418679673445,114.37396982866657],
    [22.363951112305546,114.37373157366629],
    [22.363731160745992,114.37355403639113],
    [22.363495379330164,114.37339589930801],
    [22.363174962654984,114.37320001408898],
    [22.36279583136267,114.37300768838428],
    [22.362501265587163,114.37290895170364],
    [22.362171710199412,114.3728004546831],
    [22.361900322524388,114.37314117482151]
  ];
  function project(lat, lon, elevation = 0) {
    return { x: (lon - origin.lon) * metresPerDegree.lon,
      y: Number.isFinite(elevation) ? elevation : 0,
      z: -(lat - origin.lat) * metresPerDegree.lat };
  }
  function unproject(x, z) {
    return { lat: origin.lat - z / metresPerDegree.lat,
      lon: origin.lon + x / metresPerDegree.lon };
  }
  const rawTrail = positions.map(p => [p[0], p[1], null]);
  const chainage = [0];
  for (let i = 1; i < positions.length; i++) {
    const a = project(...positions[i - 1]), b = project(...positions[i]);
    chainage.push(chainage[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
  }
  // Six independently authored modelling anchors, interpolated by horizontal
  // chainage. These are deliberately separate from the source coordinates.
  const elevationAnchors = [[0, 65], [18, 65], [43, 18], [62, 6], [69, 5], [70, 1]];
  const trail = positions.map((p, index) => {
    let segment = 0;
    while (segment < elevationAnchors.length - 2 && index > elevationAnchors[segment + 1][0]) segment++;
    const a = elevationAnchors[segment], b = elevationAnchors[segment + 1];
    const t = (chainage[index] - chainage[a[0]]) / (chainage[b[0]] - chainage[a[0]]);
    return [p[0], p[1], a[1] + (b[1] - a[1]) * t];
  });
  const trail3D = trail.map(p => { const q = project(...p); return [q.x, q.y, q.z]; });
  const segments = { crest: [0, 18], descent: [18, 43], columnFoot: [43, 62], damToe: [62, 69], boardwalk: [69, 70] };
  const sources = [
  {
    "id": "csdi-trail",
    "title": "漁護署：郊野公園遠足路徑 — 萬宜地質步道東壩段",
    "url": "https://portal.csdi.gov.hk/server/rest/services/common/afcd_rcd_1665568199103_4360/MapServer/0/query?f=geojson&where=TRAIL_ID%3D%27oth_55%27&outFields=%2A&outSR=4326&returnGeometry=true&returnZ=true",
    "kind": "vector",
    "capturedAt": "2026-11-26"
  },
  {
    "id": "csdi-catalogue",
    "title": "DATA.GOV.HK：郊野公園遠足路徑",
    "url": "https://data.gov.hk/en-data/dataset/hk-afcd-afcdlist-hikingtrailscp",
    "kind": "catalogue",
    "capturedAt": "2026-11-26"
  },
  {
    "id": "csdi-terms",
    "title": "CSDI 使用條款",
    "url": "https://portal.csdi.gov.hk/csdi-webpage/doc/TNC",
    "kind": "licence",
    "capturedAt": "2026-11-26"
  },
  {
    "id": "afcd-trail",
    "title": "漁護署：萬宜地質步道 — 東壩段",
    "url": "https://www.hiking.gov.hk/trail/info/id/ZFNQcUI3R0toMzhFWHAwbUdQNXBwZz09",
    "kind": "reference",
    "capturedAt": "2026-11-26"
  },
  {
    "id": "afcd-columns",
    "title": "漁護署：S 形六角形岩柱",
    "url": "https://www.hiking.gov.hk/promote/info/id/VkxUMG1za3hybXBtOEFJZ0h1VUltQT09",
    "kind": "point-reference",
    "capturedAt": "2026-11-26"
  },
  {
    "id": "geopark-guide",
    "title": "香港聯合國教科文組織世界地質公園：High Island 地質步道單張",
    "url": "https://www.geopark.gov.hk/sites/default/files/web/type/leaflet/pdf/2021-11/11-E-leaflet-High-Island-jest.pdf",
    "kind": "reference",
    "capturedAt": "2026-11-26"
  },
  {
    "id": "wsd-dam",
    "title": "水務署：萬宜水庫歷史及工程資料",
    "url": "https://www.wsd.gov.hk/filemanager/en/content_1884/G23-124%20High%20Island%20Reservoir_0511.pdf",
    "kind": "reference",
    "capturedAt": "2026-11-26"
  },
  {
    "id": "wsd-reservoir",
    "title": "水務署：水塘資料",
    "url": "https://www.wsd.gov.hk/en/water-matters/harvesting-water/02/",
    "kind": "reference",
    "capturedAt": "2026-11-26"
  }
];
  const attribution = "路線資料及相關知識產權：香港特別行政區政府（漁農自然護理署）；來源：空間數據共享平台（CSDI）／DATA.GOV.HK。";
  const licence = { name: "CSDI Portal Terms and Conditions of Use",
    url: "https://portal.csdi.gov.hk/csdi-webpage/doc/TNC",
    summary: "可按 CSDI 條款免費重用；須保留香港政府、漁護署同 CSDI 來源及知識產權聲明。" };
  const landmarks = [
    { id: "trail-start", name: "東壩步道起點", lat: positions[0][0], lon: positions[0][1],
      trailIndex: 0, source: "csdi-trail", positioning: "official-trail-endpoint" },
    { id: "s-columns", name: "S 形六角形岩柱", lat: 22.364098222222225, lon: 114.37497,
      source: "afcd-columns", positioning: "official-web-marker" },
    { id: "trail-end", name: "木棧道盡頭 · 海蝕洞方向", lat: positions[70][0], lon: positions[70][1],
      trailIndex: 70, source: "csdi-trail", reference: "geopark-guide", positioning: "official-trail-endpoint" }
  ];
  const facts = [
    { id: "trail", title: "一條有根據嘅路線", source: "csdi-trail",
      text: "呢條路線用咗漁護署公開嘅 71 個座標，完整水平線長約 1.40 公里。畫面橫向用真實米數，北面朝地圖上方。" },
    { id: "columns", title: "六角岩柱點樣嚟？", source: "afcd-trail",
      text: "東壩嘅火山岩大約有 1 億 4 千萬年歷史。岩石冷卻收縮形成柱狀節理，沿途仲見到彎曲成 S 形嘅岩柱。" },
    { id: "dolos", title: "海邊嘅混凝土巨物", source: "wsd-dam",
      text: "東壩外側用錨形消波塊抵擋海浪；水務署介紹約有 7,000 件，每件約重 25 公噸。遊戲用原創簡化模型表現互相扣連嘅形態。" },
    { id: "cave", title: "行到盡頭，望向海蝕洞", source: "geopark-guide",
      text: "官方步道單張將木棧道觀洞點列作路線終點。呢度以洞口同木棧道示意，冇將洞內空間當作實測重建。" }
  ];
  return {
    id: "eastdam", title: "萬宜水庫東壩", subtitle: "西貢 · 萬宜地質步道",
    origin, metresPerDegree, project, unproject, rawTrail, trail, trail3D, chainage, segments,
    elevationAnchors, trailElevation: "illustrative", sourceElevation: false,
    horizontalScale: 1, units: "metres", half: 264, capturedAt: "2026-11-26", sourceLastUpdated: null,
    sourceVertexCount: positions.length, sourceLengthMetres: 1401.9588256914901,
    modelHorizontalLengthMetres: chainage[chainage.length - 1],
    sources, licence, attribution, landmarks, facts,
    accuracyNote: "平面路線：官方 71 點，528 × 528 米核心區，1:1 米制；高程、山體同建築幾何：原創示意，唔係數碼地形或實地導航資料。",
    routeNote: "官方單程路線約 1.4 公里；來回約 2.8 公里。飛行玩法時間唔代表步行時間。"
  };
});

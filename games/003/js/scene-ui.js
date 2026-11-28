(function (root, factory) {
  const common = typeof module === 'object' && module.exports;
  const load = name => common ? require('./' + name + '.js') : root.Rift[name];
  const api = factory(load('place'), load('environment'));
  if (common) module.exports = api;
  else root.Rift.sceneUI = api;
})(globalThis, function (Place, Environment) {
  'use strict';

  const finitePoint = point => Array.isArray(point) && point.length >= 2 && point.every(Number.isFinite);
  function midpoint(points) {
    if (!points?.length) return null;
    const lengths = points.slice(1).map((point, i) => Math.hypot(point[0] - points[i][0], point[1] - points[i][1]));
    let left = lengths.reduce((a, b) => a + b, 0) / 2;
    for (let i = 0; i < lengths.length; i++) {
      if (left <= lengths[i] && lengths[i] > 0) {
        const f = left / lengths[i], a = points[i], b = points[i + 1];
        return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      }
      left -= lengths[i];
    }
    return points[0];
  }
  function timeLabel(preset) {
    const hours = Math.floor(preset.minutes / 60), minutes = preset.minutes % 60;
    return preset.date + ' ' + String(hours).padStart(2, '0') + ':' + String(minutes).padStart(2, '0') + ' HKT';
  }
  function namedRoads(roads) {
    const groups = new Map();
    for (const road of roads) {
      const key = road.name || road.en;
      if (!key || !road.points?.length) continue;
      const length = road.points.slice(1).reduce((sum, point, i) => sum + Math.hypot(point[0] - road.points[i][0], point[1] - road.points[i][1]), 0);
      const group = groups.get(key);
      if (!group) groups.set(key, {road, length, total:length});
      else {
        group.total += length;
        if (length > group.length) { group.road = road; group.length = length; }
      }
    }
    return [...groups.values()].sort((a, b) => b.total - a.total).map(group => group.road);
  }
  function create(doc, element) {
    const byId = id => doc.getElementById(id), menu = byId('scene-preset');
    for (const preset of Environment.PRESETS) {
      const option = element('option', '', preset.label);
      option.value = preset.id;
      menu.append(option);
    }
    const roads = namedRoads(Place.ROADS || []);
    const landmarkPriority = ['joint-sports-centre', 'bu-bridge', 'shaw-tower', 'academic-community-hall', 'wu-yee-sun-building', 'science-tower'];
    const rank = id => { const index = landmarkPriority.indexOf(id); return index < 0 ? 99 : index; };
    const landmarks = [...(Place.LANDMARKS || [])].sort((a, b) => rank(a.id) - rank(b.id));
    const features = [
      ...landmarks.map(item => ({...item, type:'landmark'})),
      ...roads.map(road => {
        const point = midpoint(road.points);
        return point ? {...road, x:point[0], z:point[1], y:road.y ?? Place.GROUND_Y + .05, type:'road'} : null;
      }).filter(Boolean)
    ];
    const marks = features.map(feature => {
      const node = element('span', 'geo-marker geo-' + feature.type), label = element('span', 'geo-label');
      label.append(element('span', '', feature.name || feature.en));
      if (feature.type === 'road' && feature.en && feature.en !== feature.name) label.append(element('small', '', feature.en));
      node.dataset.feature = feature.id;
      node.hidden = true;
      node.append(label);
      byId('district-labels').append(node);
      return {feature, node, label};
    });
    function text(node, value) { if (node.textContent !== value) node.textContent = value; }
    let lastLayout = null;
    function update({presetId, district, bus = false, racing = false, offline = false, renderer, width, height}) {
      const preset = Environment.getPreset(presetId), visible = Boolean(district && !offline);
      if (menu.value !== preset.id) menu.value = preset.id;
      const description = Environment.describe(preset.id);
      menu.title = description;
      const summary = byId('scene-summary');
      text(summary, timeLabel(preset) + ' · 離線季節預設');
      summary.title = description;
      const toggle = byId('district-toggle');
      text(toggle, district ? '返回對戰' : '街區檢視');
      toggle.setAttribute('aria-pressed', String(Boolean(district)));
      toggle.setAttribute('aria-label', district ? '返回對戰並還原之前嘅播放狀態' : '暫停對戰，檢視九龍塘真實地理');
      toggle.disabled = offline;
      text(byId('world-scale-note'), bus ? '廣播道 Broadcast Drive · 208 線站位' :
        district ? '真實地理比例 · 北向及米尺隨視角計算' :
        racing ? '浸大橋 · 訊號里程按天橋中心線計算' : '真實地理背景 · 虛構競技台另設比例');
      byId('district-labels').hidden = byId('district-scale').hidden = byId('district-north').hidden = !visible;
      if (!visible) lastLayout = null;
      if (visible && renderer && width > 0 && height > 0) {
        // Labels are fixed to the map. Only reflow them when its projection changes.
        const vp = renderer.camera?.vp;
        if (vp && lastLayout?.renderer === renderer && lastLayout.project === renderer.project &&
            width === lastLayout.width && height === lastLayout.height && vp.every((v,i) => v === lastLayout.vp[i])) return;
        project(renderer, width, height);
        lastLayout = vp ? {renderer, project:renderer.project, width, height, vp:vp.slice()} : null;
      }
    }
    function project(renderer, width, height) {
      const occupied = [], limit = width < 500 ? 5 : 9;
      let count = 0, landmarkCount = 0;
      const ordered = width < 500 ? [...marks].sort((a, b) => {
        const priority = ['joint-sports-centre', 'bu-bridge', 'academic-community-hall'];
        const score = item => { const index = priority.indexOf(item.feature.id); return index < 0 ? 99 : index; };
        return score(a) - score(b);
      }) : marks;
      for (const {feature, node, label} of ordered) {
        node.hidden = true;
        if (count >= limit) continue;
        if (feature.type === 'landmark' && landmarkCount >= (width < 500 ? 3 : 6)) continue;
        const point = renderer.project(feature.x, feature.y ?? Place.GROUND_Y, feature.z);
        if (!finitePoint(point)) continue;
        const x = point[0] * width, y = point[1] * height;
        const name = feature.name || feature.en || '';
        const bilingual = feature.type === 'road' && feature.en && feature.en !== name;
        const primaryWidth = [...name].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 11 : 6.5), 14);
        const secondaryWidth = bilingual ? feature.en.length * 5.5 + 14 : 0;
        const boxWidth = Math.max(45, Math.min(205, Math.max(primaryWidth, secondaryWidth)));
        const boxHeight = bilingual ? 39 : 25;
        let offset = null;
        const offsets = [{x:0,y:bilingual ? -29 : -20}, {x:0,y:bilingual ? 29 : 19},
          {x:boxWidth/2 + 9,y:0}, {x:-boxWidth/2 - 9,y:0}, {x:0,y:bilingual ? -54 : -41}];
        for (const candidate of offsets) {
          const box = {left:x + candidate.x - boxWidth / 2 - 4, right:x + candidate.x + boxWidth / 2 + 4,
            top:y + candidate.y - boxHeight / 2 - 3, bottom:y + candidate.y + boxHeight / 2 + 3};
          if (box.left < 7 || box.right > width - 7 || box.top < 10 || box.bottom > height - 52) continue;
          if (box.right > width - 62 && box.top < 75) continue; // North indicator.
          if (occupied.some(other => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top)) continue;
          offset = candidate;
          occupied.push(box);
          break;
        }
        if (offset === null) continue;
        node.hidden = false;
        node.style.transform = 'translate(' + x.toFixed(1) + 'px, ' + y.toFixed(1) + 'px)';
        label.style.transform = 'translate(-50%, -50%) translate(' + offset.x + 'px, ' + offset.y + 'px)';
        count++;
        if (feature.type === 'landmark') landmarkCount++;
      }
      const origin = Place.project(Place.ORIGIN[0], Place.ORIGIN[1]);
      const east = Place.project(Place.ORIGIN[0] + .001, Place.ORIGIN[1]);
      const north = Place.project(Place.ORIGIN[0], Place.ORIGIN[1] + .001);
      const p = renderer.project(origin[0], Place.GROUND_Y, origin[1]);
      const n = renderer.project(north[0], Place.GROUND_Y, north[1]);
      if (!finitePoint(p) || !finitePoint(n)) return;
      const nx = (n[0] - p[0]) * width, ny = (n[1] - p[1]) * height;
      if (Math.hypot(nx, ny) > .001) byId('district-north-arrow').style.transform = 'rotate(' + (Math.atan2(ny, nx) * 180 / Math.PI + 90).toFixed(2) + 'deg)';
      const length = Math.hypot(east[0] - origin[0], east[1] - origin[1]);
      if (!(length > 0)) return;
      const e = renderer.project(origin[0] + (east[0] - origin[0]) / length / Place.METERS_PER_UNIT,
        Place.GROUND_Y, origin[1] + (east[1] - origin[1]) / length / Place.METERS_PER_UNIT);
      if (!finitePoint(e)) return;
      const ex = (e[0] - p[0]) * width, ey = (e[1] - p[1]) * height, pixelsPerMeter = Math.hypot(ex, ey);
      if (!(pixelsPerMeter > 0)) return;
      const meters = [20, 50, 100, 200].reduce((best, value) => Math.abs(value * pixelsPerMeter - 74) < Math.abs(best * pixelsPerMeter - 74) ? value : best, 20);
      const line = byId('district-scale-line');
      line.style.width = (meters * pixelsPerMeter).toFixed(1) + 'px';
      line.style.transform = 'rotate(' + (Math.atan2(ey, ex) * 180 / Math.PI).toFixed(2) + 'deg)';
      text(byId('district-scale-text'), meters + ' m · 東西向');
      byId('district-scale').setAttribute('aria-label', '比例尺：東西方向 ' + meters + ' 米');
    }
    function sources(content, id) {
      const preset = Environment.getPreset(id);
      content.append(element('p', '', '場景用離線地理資料同季節預設重建九龍塘一帶。切換環境只會改畫面，唔會改出兵、能量、AI 或勝負。'));
      content.append(element('h3', 'scene-data-heading', '邊啲係真實資料？'));
      content.append(element('p', '', '道路同建築輪廓來自 OpenStreetMap 座標，經簡化後顯示；資料整理日期：' + Place.dataDate + '。地標名稱亦參考官方校園資料。'));
      content.append(element('p', '', '廣播道尾班車沿三段相連嘅單程路行。范信達道、馬可尼道同香港電台電視大廈嘅站牌均標有九巴 208。泊位按站牌投影到路中心線計算，限時屬遊戲設計。'));
      content.append(element('p', '', '浸大橋接力連接五段 OSM 行人橋。三個交棒位按地標中心投影到天橋，全程約 400 米。傳送速度、兩條競技線同交棒規則屬遊戲設計。地面日影按樓宇輪廓、模型高度同所選香港時間嘅太陽方向估算。'));
      content.append(element('p', '', '地理檢視用米作比例；競技台、兩條戰線、機械人同射程係原創遊戲設定，採用另一套戰術比例。建築冇樓高資料時會按樓層推算或示意，地面亦按平面處理。'));
      content.append(element('p', '', '座標原點：' + Place.ORIGIN[1].toFixed(5) + '°N，' + Place.ORIGIN[0].toFixed(5) + '°E。' + (Place.originDescription || '')));
      content.append(element('h3', 'scene-data-heading', '而家揀緊嘅時間同天氣'));
      content.append(element('p', '', preset.label + ' · ' + timeLabel(preset)));
      if (preset.daylight) {
        content.append(element('h3', 'scene-data-heading', '當日天文曆表 · 香港時間 HKT'));
        const sun = element('dl', 'scene-facts scene-sun');
        for (const [key, label] of [['sunrise', '日出'], ['transit', '太陽上中天'], ['sunset', '日落']]) {
          const row = element('div');
          row.append(element('dt', '', label), element('dd', '', preset.daylight[key] + ' HKT'));
          sun.append(row);
        }
        content.append(sun);
      }
      content.append(element('h3', 'scene-data-heading', '季節天氣參考 · 月平均／常值'));
      content.append(element('p', '', preset.basis || Environment.WEATHER_BASIS || '氣候常值係季節參考；時間同天氣效果屬示意，唔係當日實測。'));
      const facts = element('dl', 'scene-facts'), weather = preset.weather || {};
      for (const [key, label, unit] of [
        ['temperatureMeanC', '月平均氣溫', ' °C'], ['rhMeanPct', '月平均相對濕度', '%'],
        ['cloudMeanPct', '月平均雲量', '%'], ['monthlyRainMm', '月雨量常值', ' mm'],
        ['windKmh', '月平均風速', ' km/h'], ['windFromDeg', '盛行來風方向', '°']
      ]) {
        if (!Number.isFinite(weather[key])) continue;
        const row = element('div');
        row.append(element('dt', '', label), element('dd', '', weather[key] + unit));
        facts.append(row);
      }
      content.append(facts, element('p', '', '天氣效果用已附帶嘅氣候參考數據製作，唔會連線下載即時天氣、地圖瓦片、圖片或字體。月雨量唔代表畫面所選嗰一日落咗幾多雨。'));
      const features = element('details', 'manual-advanced');
      features.append(element('summary', '', '地標同道路名稱'));
      const featureList = element('ul', 'scene-feature-list');
      for (const feature of [...landmarks, ...roads]) {
        featureList.append(element('li', '', feature.name + (feature.en ? ' · ' + feature.en : '') + (feature.note ? ' — ' + feature.note : '')));
      }
      features.append(featureList);
      content.append(features, element('h3', 'scene-data-heading', '來源及授權'));
      const links = element('ul', 'scene-sources');
      for (const source of [...(Place.sources || []), ...(Environment.SOURCES || [])]) {
        const row = element('li'), link = element('a', '', source.name);
        link.setAttribute('href', source.url);
        link.setAttribute('target', '_blank');
        link.setAttribute('rel', 'noopener noreferrer');
        row.append(link);
        if (source.accessedAt || source.notes) row.append(element('small', '', [source.accessedAt && '核對：' + source.accessedAt, source.notes].filter(Boolean).join(' · ')));
        links.append(row);
      }
      content.append(links, element('p', '', Place.attribution || '© OpenStreetMap contributors'));
    }
    return {update, sources};
  }
  return {create, midpoint, namedRoads};
});

(function (root) {
  "use strict";
  const common = typeof module === "object" && module.exports;
  const geo = common ? require("./geography.js") : root.Isobar.geography;
  const history = common ? require("./history.js") : root.Isobar.historyCase;
  const FALLBACK_EXTENTS = {
    city: [114.157, 22.288, 114.185, 22.312],
    local: [113.86, 22.13, 114.42, 22.53],
    region: [109.8, 18.8, 118.1, 24.0]
  };
  const TITLES = { city: "尖沙咀街區", local: "香港觀測站", region: "山竹 · 華南路徑" };
  const projectedPaths = new WeakMap();
  const projectedExtents = new Map();
  const coveragePaths = new Map();
  const FONT = '"PingFang TC", "Microsoft JhengHei", "Noto Sans CJK HK", "Noto Sans TC", sans-serif';
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const point = p => Array.isArray(p) ? { lon: p[0], lat: p[1] } : p;
  const extent = kind => {
    const value = geo.EXTENTS && geo.EXTENTS[kind];
    if (Array.isArray(value)) return value;
    if (value && Number.isFinite(value.west)) return [value.west, value.south, value.east, value.north];
    if (value && Array.isArray(value.bbox)) return value.bbox;
    return FALLBACK_EXTENTS[kind] || FALLBACK_EXTENTS.city;
  };

  function safeArea(width, height) {
    const mobile = width < 640;
    return { left: 18, right: mobile ? 67 : 76, top: mobile ? 139 : 103, bottom: mobile ? 87 : 74 };
  }

  function viewExtent(kind) {
    const box = extent(kind).slice();
    // The replay includes local midnight, which can fall between two six-hour
    // fixes outside the nominal regional crop. Keep every selectable instant in view.
    if (kind === "region") {
      const poses = (history.TRACK || []).filter(p => p.minute >= history.REPLAY_START && p.minute <= history.REPLAY_END)
        .concat(history.at(history.REPLAY_START), history.at(history.REPLAY_END)).filter(Boolean);
      for (const p of poses) {
        box[0] = Math.min(box[0], p.lon - .2); box[1] = Math.min(box[1], p.lat - .2);
        box[2] = Math.max(box[2], p.lon + .2); box[3] = Math.max(box[3], p.lat + .2);
      }
    }
    return box;
  }

  function constrain(view) {
    let bounds = projectedExtents.get(view.kind);
    if (!bounds) {
      const [west, south, east, north] = viewExtent(view.kind), edge = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        edge.push([west + (east - west) * t, south], [west + (east - west) * t, north],
          [west, south + (north - south) * t], [east, south + (north - south) * t]);
      }
      bounds = projected(edge); projectedExtents.set(view.kind, bounds);
    }
    // Allow looking a little beyond the extract, while keeping repeated drags
    // near real data and safely inside this projection's finite domain.
    const padX = Math.min((bounds.maxX - bounds.minX) * .45, view.width * view.unit * .35);
    const padZ = Math.min((bounds.maxZ - bounds.minZ) * .45, view.height * view.unit * .35);
    view.cx = clamp(view.cx, bounds.minX - padX, bounds.maxX + padX);
    view.cz = clamp(view.cz, bounds.minZ - padZ, bounds.maxZ + padZ);
    return view;
  }

  function fit(kind, width, height) {
    kind = TITLES[kind] ? kind : "city";
    // The full extract remains available when panning; start in the walkable
    // Tsim Sha Tsui core so neighbouring streets and landmarks remain legible.
    const box = kind === "city" ? [114.160, 22.290, 114.181, 22.3076] : viewExtent(kind);
    const w = Math.max(1, width), h = Math.max(1, height), inset = safeArea(w, h);
    const availableW = Math.max(1, w - inset.left - inset.right), availableH = Math.max(1, h - inset.top - inset.bottom);
    const fitted = geo.fit && geo.fit(box, availableW, availableH, 8);
    const a = geo.project({ lon: box[0], lat: box[3] }), b = geo.project({ lon: box[2], lat: box[1] });
    const unit = fitted ? fitted.unit : Math.max((b.x - a.x) / availableW, (b.z - a.z) / availableH);
    const cx = (fitted ? fitted.cx : (a.x + b.x) / 2) + (inset.right - inset.left) * unit / 2;
    const cz = (fitted ? fitted.cz : (a.z + b.z) / 2) + (inset.bottom - inset.top) * unit / 2;
    return { kind, cx, cz, unit, baseUnit: unit, width: w, height: h };
  }

  function toScreen(view, location) {
    const p = geo.project(point(location));
    return { x: view.width / 2 + (p.x - view.cx) / view.unit, y: view.height / 2 + (p.z - view.cz) / view.unit };
  }

  function fromScreen(view, x, y) {
    return geo.unproject({ x: view.cx + (x - view.width / 2) * view.unit, z: view.cz + (y - view.height / 2) * view.unit });
  }

  function zoom(view, factor, x = view.width / 2, y = view.height / 2) {
    if (!Number.isFinite(factor) || factor <= 0) return view;
    const previous = view.unit;
    view.unit = clamp(previous * factor, view.baseUnit / 8, view.baseUnit * 3);
    view.cx += (x - view.width / 2) * (previous - view.unit);
    view.cz += (y - view.height / 2) * (previous - view.unit);
    return constrain(view);
  }

  function pan(view, dx, dy) {
    if (Number.isFinite(dx) && Number.isFinite(dy)) { view.cx -= dx * view.unit; view.cz -= dy * view.unit; }
    return constrain(view);
  }

  function resize(view, width, height) {
    const reference = fit(view.kind, width, height);
    const ratio = view.unit / view.baseUnit;
    view.width = reference.width; view.height = reference.height;
    view.baseUnit = reference.baseUnit; view.unit = reference.unit * ratio;
    return constrain(view);
  }

  function places(kind) {
    return (geo.PLACES || []).filter(p => kind === "region" ? p.id === "hko" || p.type === "city" :
      kind === "local" ? ["hko", "waglan", "quarry-bay", "tai-po-kau"].includes(p.id) :
        p.id === "hko" || p.type !== "station");
  }

  function pick(view, x, y) {
    let best = null, limit = 23;
    for (const p of places(view.kind)) {
      const s = toScreen(view, p), d = Math.hypot(s.x - x, s.y - y);
      if (d < limit) { best = p; limit = d; }
    }
    return best;
  }

  function scale(view) {
    const ideal = Math.max(.001, view.unit * Math.min(110, view.width * .24));
    const power = 10 ** Math.floor(Math.log10(ideal));
    const value = [1, 2, 5, 10].filter(v => v * power <= ideal).pop() * power;
    return { km: value, pixels: value / view.unit, label: value < 1 ? Math.round(value * 1000) + " m" : Number(value.toPrecision(3)) + " km" };
  }

  function daylight(minute) {
    const data = history.DAYLIGHT || { sunrise: 370, sunset: 1106 };
    const start = data.sunrise, end = data.sunset;
    const morning = clamp((minute - start + 30) / 60, 0, 1);
    const evening = clamp((end + 30 - minute) / 60, 0, 1);
    return Math.min(morning, evening);
  }

  function blend(a, b, t) {
    return "rgb(" + a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",") + ")";
  }

  function palette(minute) {
    const t = daylight(minute);
    return { water: blend([15, 32, 44], [39, 69, 78], t), land: blend([39, 52, 53], [126, 143, 126], t),
      coast: blend([92, 131, 126], [182, 200, 171], t), grid: t > .5 ? "#dce9d00f" : "#9abdb814",
      road: blend([110, 129, 131], [239, 235, 209], t), building: blend([63, 78, 80], [153, 164, 147], t),
      ink: "#e2eee4", muted: "#b8cdc9", accent: "#d1ef9c", coral: "#ffad8f", night: 1 - t };
  }

  function projected(coordinates) {
    if (!coordinates || coordinates.length < 2) return null;
    let path = projectedPaths.get(coordinates);
    if (path) return path;
    const vertices = new Float64Array(coordinates.length * 2);
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < coordinates.length; i++) {
      const p = geo.project(point(coordinates[i]));
      if (!p) return null;
      vertices[i * 2] = p.x; vertices[i * 2 + 1] = p.z;
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    path = { vertices, minX, minZ, maxX, maxZ };
    // Only source-coordinate arrays are retained; pan, zoom and time changes reuse
    // their projected vertices rather than repeating thousands of spherical transforms.
    projectedPaths.set(coordinates, path);
    return path;
  }

  function visible(view, path, padding = 24) {
    const halfW = (view.width / 2 + padding) * view.unit, halfH = (view.height / 2 + padding) * view.unit;
    return path && path.maxX >= view.cx - halfW && path.minX <= view.cx + halfW &&
      path.maxZ >= view.cz - halfH && path.minZ <= view.cz + halfH;
  }

  function appendPath(ctx, view, path, close) {
    const vertices = path.vertices, scale = 1 / view.unit;
    const ox = view.width / 2 - view.cx * scale, oy = view.height / 2 - view.cz * scale;
    ctx.moveTo(ox + vertices[0] * scale, oy + vertices[1] * scale);
    for (let i = 2; i < vertices.length; i += 2) ctx.lineTo(ox + vertices[i] * scale, oy + vertices[i + 1] * scale);
    if (close) ctx.closePath();
  }

  function trace(ctx, view, coordinates, close = false) {
    const path = projected(coordinates);
    if (!visible(view, path)) return false;
    ctx.beginPath(); appendPath(ctx, view, path, close);
    return true;
  }

  function text(ctx, value, x, y, size, color, weight = 400, align = "left") {
    ctx.font = weight + " " + size + "px " + FONT;
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle";
    ctx.fillText(value, x, y);
  }

  function textWidth(ctx, value, size) {
    ctx.font = "500 " + size + "px " + FONT;
    return ctx.measureText ? ctx.measureText(value).width : Array.from(value).length * size * .72;
  }

  function line(ctx, x, y, xx, yy, color, width = 1) {
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(xx, yy); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  }

  function disc(ctx, x, y, r, fill, stroke, width = 1) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }

  function grid(ctx, view, colors) {
    const nw = fromScreen(view, 0, 0), se = fromScreen(view, view.width, view.height);
    if (!nw || !se) return;
    const step = view.unit > 1 ? 1 : view.unit > .03 ? .1 : .005;
    ctx.strokeStyle = colors.grid; ctx.lineWidth = 1;
    let count = 0;
    for (let lon = Math.ceil(nw.lon / step) * step; lon <= se.lon && count++ < 100; lon += step) {
      const p = toScreen(view, { lon, lat: nw.lat });
      line(ctx, p.x, 0, p.x, view.height, colors.grid);
      if (view.kind !== "city" && view.width > 640 && p.x > 70 && p.x < view.width - 100) {
        text(ctx, lon.toFixed(step < .1 ? 3 : 1) + "° E", p.x + 5, view.height - 80, 9, "#b9cebf75");
      }
    }
    count = 0;
    for (let lat = Math.ceil(se.lat / step) * step; lat <= nw.lat && count++ < 100; lat += step) {
      const p = toScreen(view, { lon: nw.lon, lat });
      line(ctx, 0, p.y, view.width, p.y, colors.grid);
    }
  }

  function land(ctx, view, colors) {
    for (const shape of geo.LAND || []) {
      if (shape.views && !shape.views.includes(view.kind)) continue;
      if (shape.level === "region" && view.kind !== "region") continue;
      if (shape.level === "local" && view.kind === "region") continue;
      if (!trace(ctx, view, shape.points, true)) continue;
      for (const hole of shape.holes || []) {
        const path = projected(hole);
        if (path) appendPath(ctx, view, path, true);
      }
      ctx.fillStyle = colors.land; ctx.strokeStyle = colors.coast; ctx.lineWidth = 1.1;
      ctx.fill("evenodd"); ctx.stroke();
    }
    for (const shape of geo.PARKS || []) {
      if (view.kind !== "city") continue;
      if (trace(ctx, view, shape.points, true)) { ctx.fillStyle = "#587861"; ctx.fill(); }
    }
    for (const shape of geo.BUILDINGS || []) {
      if (view.kind !== "city") continue;
      if (trace(ctx, view, shape.points, true)) {
        for (const hole of shape.holes || []) {
          const path = projected(hole);
          if (path) appendPath(ctx, view, path, true);
        }
        ctx.fillStyle = colors.building; ctx.strokeStyle = "#3b555144"; ctx.lineWidth = .65; ctx.fill("evenodd"); ctx.stroke();
      }
    }
  }

  function roads(ctx, view, colors) {
    if (view.kind !== "city" || view.unit > .025) return [];
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    const width = clamp(.013 / view.unit, 1.7, 15);
    const groups = [
      { kind: "Track", factor: .35 }, { kind: "Secondary Road", factor: .5 },
      { kind: "Main Road", factor: 1 }, { kind: "Highway", factor: 1.3 }, { kind: "Tunnel", factor: .7 }
    ];
    // Group equal styles into a single path: intersections stay continuous and
    // the 1,319 centre-line segments no longer need thousands of paint calls.
    for (const group of groups) {
      ctx.beginPath();
      let count = 0;
      for (const road of geo.ROADS || []) {
        if (road.kind !== group.kind) continue;
        const path = projected(road.points);
        if (!visible(view, path)) continue;
        appendPath(ctx, view, path, false); count++;
      }
      if (!count) continue;
      const roadWidth = Math.max(.8, width * group.factor);
      if (group.kind === "Tunnel") {
        ctx.setLineDash([5, 5]); ctx.lineWidth = Math.max(1.2, roadWidth);
        ctx.strokeStyle = colors.road; ctx.stroke(); ctx.setLineDash([]);
      } else {
        ctx.lineWidth = roadWidth + 1.2; ctx.strokeStyle = "#364d49"; ctx.stroke();
        ctx.lineWidth = roadWidth; ctx.strokeStyle = colors.road; ctx.stroke();
      }
    }
    const labels = new Map(), landmarks = places(view.kind).map(p => toScreen(view, p));
    for (const road of geo.ROADS || []) {
      if (!road.name || !road.points || road.points.length < 2) continue;
      const path = projected(road.points);
      if (!visible(view, path)) continue;
      const vertices = path.vertices, lastIndex = vertices.length - 2;
      const screen = i => ({ x: view.width / 2 + (vertices[i] - view.cx) / view.unit,
        y: view.height / 2 + (vertices[i + 1] - view.cz) / view.unit });
      const first = screen(0), last = screen(lastIndex);
      const length = Math.hypot(last.x - first.x, last.y - first.y);
      const middle = screen(Math.floor(vertices.length / 4) * 2);
      const inset = safeArea(view.width, view.height);
      if (middle.x < 70 || middle.x > view.width - inset.right - 20 || middle.y < inset.top + 20 || middle.y > view.height - inset.bottom - 20) continue;
      if (landmarks.some(p => Math.abs(p.x - middle.x) < 68 && Math.abs(p.y - middle.y) < 37)) continue;
      if (!labels.has(road.name) || labels.get(road.name).length < length) labels.set(road.name, { road, middle, length, first, last });
    }
    const used = [];
    const priority = ["彌敦道", "梳士巴利道", "廣東道", "漆咸道南", "九龍公園徑"];
    const rank = name => priority.includes(name) ? priority.indexOf(name) : 10;
    for (const item of [...labels.values()].sort((a, b) => rank(a.road.name) - rank(b.road.name) || b.length - a.length)) {
      const { road, middle } = item;
      if (item.length < (rank(road.name) < 10 ? 14 : 34) || used.some(p => Math.abs(p.x + p.w / 2 - middle.x) < 135 && Math.abs(p.y + p.h / 2 - middle.y) < 42)) continue;
      const labelWidth = Math.min(152, Math.max(textWidth(ctx, road.name, 12), textWidth(ctx, road.en || "", 8)) + 17);
      used.push({ x: middle.x - labelWidth / 2, y: middle.y - 17, w: labelWidth, h: 34 });
      // Bilingual black-on-white street plates are inspired by HyD drawing H2206D.
      ctx.fillStyle = "#f5f4e8f5"; ctx.fillRect(middle.x - labelWidth / 2, middle.y - 17, labelWidth, 34);
      ctx.strokeStyle = "#3a4c45"; ctx.lineWidth = 1; ctx.strokeRect(middle.x - labelWidth / 2, middle.y - 17, labelWidth, 34);
      text(ctx, road.name, middle.x, middle.y - 4, 12, "#203b39", 600, "center");
      text(ctx, road.en || "", middle.x, middle.y + 9, 8, "#425a50", 500, "center");
      if (used.length >= (view.width < 600 ? 4 : 9)) break;
    }
    return used;
  }

  function coverage(ctx, view) {
    const kind = view.kind === "region" ? "region" : "local";
    const box = geo.COVERAGE && geo.COVERAGE[kind] ||
      (kind === "region" ? [108.5, 18, 119.5, 26.5] : [113.82, 22.12, 114.48, 22.59]);
    let path = coveragePaths.get(kind);
    if (!path) {
      const [west, south, east, north] = box, points = [];
      for (let i = 0; i <= 16; i++) points.push([west + (east - west) * i / 16, north]);
      for (let i = 1; i <= 16; i++) points.push([east, north + (south - north) * i / 16]);
      for (let i = 1; i <= 16; i++) points.push([east + (west - east) * i / 16, south]);
      for (let i = 1; i <= 16; i++) points.push([west, south + (north - south) * i / 16]);
      path = projected(points); coveragePaths.set(kind, path);
    }
    ctx.beginPath(); ctx.rect(0, 0, view.width, view.height); appendPath(ctx, view, path, true);
    ctx.fillStyle = "#152326"; ctx.fill("evenodd");
    const candidates = [{ x: 27, y: Math.max(155, view.height / 2) }, { x: view.width - 118, y: 165 }];
    for (const p of candidates) {
      const a = fromScreen(view, p.x, p.y), b = fromScreen(view, p.x + 90, p.y);
      if (a && b && [a, b].every(q => q.lon < box[0] || q.lon > box[2] || q.lat < box[1] || q.lat > box[3])) {
        text(ctx, "底圖範圍外", p.x, p.y, 10, "#7c9490");
        break;
      }
    }
  }

  function icon(ctx, place, x, y, selected, colors) {
    const id = place.id;
    if (["hko", "waglan", "quarry-bay", "tai-po-kau"].includes(id)) {
      disc(ctx, x, y, selected ? 11 : 8, "#163e41", colors.accent, selected ? 3 : 2);
      disc(ctx, x, y, 2.5, colors.accent);
      return;
    }
    // Original map symbols deliberately use a fixed screen size, not building dimensions.
    ctx.save(); ctx.translate(x, y);
    if (/clock|tower/.test(id)) {
      ctx.fillStyle = "#b7755b"; ctx.fillRect(-5, -16, 10, 23);
      ctx.fillStyle = "#e8d6ba"; ctx.fillRect(-7, -18, 14, 4); ctx.fillRect(-6, -6, 12, 3); ctx.fillRect(-7, 5, 14, 3);
      ctx.beginPath(); ctx.moveTo(-5, -19); ctx.lineTo(-4, -24); ctx.lineTo(4, -24); ctx.lineTo(5, -19); ctx.closePath();
      ctx.fillStyle = "#ba7c62"; ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -24, 5, 3, 0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fillStyle = "#e9ddc8"; ctx.fill();
      line(ctx, 0, -27, 0, -31, "#e7e3d5", 1);
      disc(ctx, 0, -11, 3.5, "#f5edda"); line(ctx, 0, -11, 0, -14, "#644a42"); line(ctx, 0, -11, 2, -10, "#644a42");
    } else if (/ferry|pier/.test(id)) {
      ctx.fillStyle = "#e8ead7"; ctx.fillRect(-11, -8, 22, 10);
      ctx.fillStyle = "#314e41";
      for (let i = 0; i < 4; i++) ctx.fillRect(-8 + i * 4.5, -5, 2.7, 3);
      ctx.beginPath(); ctx.moveTo(-14, 2); ctx.lineTo(14, 2); ctx.lineTo(10, 8); ctx.lineTo(-10, 8); ctx.closePath();
      ctx.fillStyle = "#35654b"; ctx.fill();
      line(ctx, -15, 10, 15, 10, "#a8c7c6");
    } else if (/space-museum/.test(id)) {
      ctx.beginPath(); ctx.ellipse(0, 3, 14, 13, 0, Math.PI, Math.PI * 2); ctx.closePath();
      ctx.fillStyle = "#f0ead9"; ctx.fill(); ctx.strokeStyle = "#a7aaa0"; ctx.lineWidth = 1; ctx.stroke();
      line(ctx, -14, 3, 14, 3, "#d1d5c9", 3);
      ctx.beginPath(); ctx.ellipse(0, 3, 6, 13, 0, Math.PI, Math.PI * 2); ctx.strokeStyle = "#c6c6b9"; ctx.lineWidth = .7; ctx.stroke();
      line(ctx, -12, -2, 12, -2, "#cacbbd", .7);
    } else if (/cultural/.test(id)) {
      ctx.beginPath(); ctx.moveTo(-15, 5); ctx.lineTo(-13, -9); ctx.lineTo(-4, -4); ctx.lineTo(13, -12); ctx.lineTo(16, 5); ctx.closePath();
      ctx.fillStyle = "#e5c9b3"; ctx.fill();
    } else if (/park/.test(id)) {
      disc(ctx, -4, -2, 6, "#486c48", "#94b78b"); disc(ctx, 4, -6, 7, "#53794e", "#a3bf88");
      line(ctx, 0, 4, 0, 10, "#c8cba0", 2);
    } else {
      disc(ctx, 0, 0, selected ? 7 : 5, colors.accent, "#294942", 2);
    }
    if (selected) { ctx.strokeStyle = colors.accent; ctx.lineWidth = 2; ctx.strokeRect(-20, -26, 40, 40); }
    ctx.restore();
  }

  function markers(ctx, view, selectedId, colors, occupied = []) {
    const used = occupied.slice(), inset = safeArea(view.width, view.height);
    const list = places(view.kind).slice().sort((a, b) => Number(b.id === selectedId) - Number(a.id === selectedId));
    const collides = box => used.some(b => box.x < b.x + b.w + 5 && box.x + box.w + 5 > b.x &&
      box.y < b.y + b.h + 5 && box.y + box.h + 5 > b.y);
    const visiblePlaces = list.map(p => ({ p, q: toScreen(view, p) })).filter(({ q }) =>
      q.x >= -24 && q.y >= -24 && q.x <= view.width + 24 && q.y <= view.height + 24);
    for (const { p, q } of visiblePlaces) icon(ctx, p, q.x, q.y, p.id === selectedId, colors);
    for (const { p, q } of visiblePlaces) {
      const chosen = p.id === selectedId, label = p.name || p.en || p.id;
      const w = Math.min(view.width - 20, textWidth(ctx, label, chosen ? 13 : 11) + 16), h = 25;
      const candidates = [{ x: q.x + 15, y: q.y - 24 }, { x: q.x + 15, y: q.y + 10 },
        { x: q.x - w - 15, y: q.y - 24 }, { x: q.x - w / 2, y: q.y + 24 },
        { x: q.x - w / 2, y: q.y - 58 }, { x: q.x - w - 45, y: q.y - 43 },
        { x: q.x + 45, y: q.y - 43 }, { x: q.x - w - 45, y: q.y + 4 },
        { x: q.x + 45, y: q.y + 30 }, { x: q.x - w / 2, y: q.y - 86 }].map(b => ({ ...b, w, h }));
      const inside = b => b.x >= 7 && b.x + w <= view.width - 7 && b.y >= inset.top &&
        b.y + h <= view.height - inset.bottom && !(b.x + w > view.width - 65 && b.y < (view.width < 640 ? 345 : 285));
      const coversIcon = b => visiblePlaces.some(({ q: other }) => b.x < other.x + 12 && b.x + w > other.x - 12 &&
        b.y < other.y + 12 && b.y + h > other.y - 23);
      let box = candidates.find(b => inside(b) && !collides(b) && !coversIcon(b));
      if (!box && chosen) {
        box = { x: clamp(q.x + 15, 7, Math.max(7, view.width - w - 75)),
          y: clamp(q.y + 15, inset.top + 2, Math.max(inset.top + 2, view.height - inset.bottom - h)), w, h };
      }
      if (!box) continue;
      used.push(box);
      if (Math.abs(box.y + h / 2 - q.y) > 30 || box.x > q.x + 20 || box.x + w < q.x - 20) {
        line(ctx, q.x, q.y, clamp(q.x, box.x, box.x + w), clamp(q.y, box.y, box.y + h), "#c4d5bd99", .8);
      }
      ctx.fillStyle = chosen ? "#d9efb6" : "#102e34ee"; ctx.fillRect(box.x, box.y, w, h);
      text(ctx, label, box.x + 8, box.y + h / 2, chosen ? 13 : 11, chosen ? "#1e3a34" : "#e7eee0", chosen ? 600 : 500);
    }
  }

  function stormTrack(ctx, view, minute, colors) {
    if (view.kind !== "region") return;
    const fixes = history.TRACK || [];
    const live = history.at(minute);
    ctx.lineWidth = 2; ctx.strokeStyle = "#e6aa8c80"; ctx.setLineDash([4, 6]);
    if (trace(ctx, view, fixes)) ctx.stroke();
    ctx.setLineDash([]);
    const past = fixes.filter(p => p.minute <= minute).concat(live);
    if (trace(ctx, view, past)) { ctx.strokeStyle = colors.coral; ctx.lineWidth = 2.5; ctx.stroke(); }
    for (const fix of fixes) {
      const p = toScreen(view, fix);
      disc(ctx, p.x, p.y, 3, "#213b40", "#f1bea4", 1.5);
      if (p.x > 35 && p.x < view.width - 70 && p.y > 75 && p.y < view.height - 80) {
        text(ctx, history.formatHKT(fix.minute, fix.minute < 0 || fix.minute >= 1440).replace(" HKT", ""), p.x + 8, p.y + 13, 10, "#f0c9b7");
      }
    }
    const p = toScreen(view, live), radius = 100 / view.unit;
    if (radius < 1400) {
      ctx.beginPath(); ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = "#edbb9f70"; ctx.lineWidth = 1; ctx.setLineDash([3, 7]); ctx.stroke(); ctx.setLineDash([]);
      text(ctx, "100 km 距離圈", p.x, p.y - radius - 10, 10, "#ecc4ae", 400, "center");
    }
    disc(ctx, p.x, p.y, 13, "#382b2c", colors.coral, 2);
    disc(ctx, p.x, p.y, 4, "#ffd0b6");
    const left = p.x > 125, labelX = p.x + (left ? -19 : 19);
    const labelY = p.y + 48 <= view.height - safeArea(view.width, view.height).bottom ? p.y + 24 : p.y - 36;
    text(ctx, "山竹", labelX, labelY, 14, "#ffdfca", 600, left ? "right" : "left");
    text(ctx, live.interpolated ? "內插位置" : "最佳路徑資料點", labelX, labelY + 18, 10, "#e4b79d", 400, left ? "right" : "left");
    const hko = (geo.PLACES || []).find(place => place.id === "hko");
    if (hko) {
      const q = toScreen(view, hko);
      line(ctx, p.x, p.y, q.x, q.y, "#d2e4c895");
      const d = geo.distance(live, hko);
      const lx = (p.x + q.x) / 2, ly = (p.y + q.y) / 2;
      ctx.fillStyle = "#173139"; ctx.fillRect(lx - 35, ly - 10, 70, 20);
      text(ctx, Math.round(d) + " km", lx, ly, 11, "#d9ecc9", 600, "center");
    }
  }

  function waterLabels(ctx, view) {
    const labels = view.kind === "city" ? [{ lon: 114.173, lat: 22.2908, name: "維 多 利 亞 港", en: "VICTORIA HARBOUR" }] :
      view.kind === "local" ? [{ lon: 114.2, lat: 22.2, name: "香 港 水 域", en: "HONG KONG WATERS" }] :
        [{ lon: 114.2, lat: 20.15, name: "南 中 國 海", en: "SOUTH CHINA SEA" }];
    for (const label of labels) {
      const p = toScreen(view, label);
      const y = p.y + (view.kind === "city" ? 23 : 0);
      text(ctx, label.name, p.x, y, view.kind === "city" ? 17 : 15, "#cae0db9c", 400, "center");
      if (view.kind !== "city" || view.width >= 640) text(ctx, label.en, p.x, y + 20, 9, "#a8c7c380", 500, "center");
    }
  }

  function atmosphere(ctx, view, minute, colors) {
    if (view.kind !== "city") return;
    // Decorative wet-weather strokes, not a rainfall field or rain-rate product.
    const phase = minute * .13;
    const strength = minute >= 460 && minute < 1180 ? .12 : .055;
    ctx.strokeStyle = "rgba(204,226,226," + strength + ")"; ctx.lineWidth = .7;
    for (let i = 0; i < 65; i++) {
      const x = ((i * 139.3 + phase * 6) % (view.width + 80)) - 40;
      const y = ((i * 87.7 + phase * 12) % (view.height + 80)) - 40;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 16); ctx.stroke();
    }
    if (colors.night > .4) {
      for (const p of geo.PLACES || []) {
        if (p.id === "hko" || p.type === "station") continue;
        const q = toScreen(view, p);
        disc(ctx, q.x - 6, q.y + 5, 2, "#ffd796");
      }
    }
  }

  function furniture(ctx, view, colors) {
    const s = scale(view), x = 23, y = view.height - (view.width < 640 ? 82 : 55);
    ctx.fillStyle = "#102b33d9"; ctx.fillRect(12, y - 27, Math.max(136, s.pixels + 28), 48);
    line(ctx, x, y, x + s.pixels, y, "#e3eddc", 2);
    line(ctx, x, y - 5, x, y + 1, "#e3eddc", 2); line(ctx, x + s.pixels, y - 5, x + s.pixels, y + 1, "#e3eddc", 2);
    text(ctx, s.label, x, y - 15, 11, "#e3eddc", 600);
    text(ctx, "N", view.width - 30, y - 22, 12, colors.accent, 700, "center");
    ctx.beginPath(); ctx.moveTo(view.width - 30, y - 11); ctx.lineTo(view.width - 36, y + 7); ctx.lineTo(view.width - 30, y + 2); ctx.lineTo(view.width - 24, y + 7); ctx.closePath();
    ctx.fillStyle = colors.accent; ctx.fill();
  }

  function draw(ctx, view, options = {}) {
    const minute = Number.isFinite(options.minute) ? options.minute : 780;
    const colors = palette(minute), ratio = options.pixelRatio || 1;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, view.width, view.height);
    ctx.fillStyle = colors.water; ctx.fillRect(0, 0, view.width, view.height);
    land(ctx, view, colors); grid(ctx, view, colors);
    const roadLabels = roads(ctx, view, colors);
    coverage(ctx, view); waterLabels(ctx, view); stormTrack(ctx, view, minute, colors);
    atmosphere(ctx, view, minute, colors); markers(ctx, view, options.selectedId, colors, roadLabels); furniture(ctx, view, colors);
    return { title: TITLES[view.kind], scale: scale(view), daylight: daylight(minute), places: places(view.kind) };
  }

  const api = { TITLES, fit, toScreen, fromScreen, zoom, pan, resize, places, pick, scale, daylight, palette, draw };
  if (common) module.exports = api;
  else (root.Isobar ||= {}).realityMap = api;
})(globalThis);

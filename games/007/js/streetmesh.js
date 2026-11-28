"use strict";

var TwistStreetMesh = (function (math, mesh, cube) {
  const WIDTH = 640, HEIGHT = 400, cosTilt = 0.8, sinTilt = 0.6;
  const cosYaw = Math.cos(Math.PI / 12), sinYaw = Math.sin(Math.PI / 12);
  const UP = [0, 1, 0], colours = new Map();
  function colour(hex) {
    if (!colours.has(hex)) colours.set(hex, mesh.rgb(hex));
    return colours.get(hex);
  }

  // The extract already uses HK1980 grid metres. Rebase BEFORE uploading any
  // floats. x is east, y is height and negative z is north throughout the scene.
  function camera(board) {
    const points = [...board.nodes.values(), ...board.scene.landmarks].map(item => item.point);
    const anchor = points[0];
    const across = points.map(([x,y]) => (x-anchor[0])*cosYaw + (y-anchor[1])*sinYaw);
    const away = points.map(([x,y]) => (y-anchor[1])*cosYaw - (x-anchor[0])*sinYaw);
    const left = Math.min(...across), right = Math.max(...across), near = Math.min(...away), far = Math.max(...away);
    const midX = (left+right)/2, midY = (near+far)/2;
    const origin = [anchor[0] + midX*cosYaw - midY*sinYaw, anchor[1] + midX*sinYaw + midY*cosYaw];
    const scale = Math.min((WIDTH - 106) / (right - left), (HEIGHT - 94) / ((far - near) * cosTilt));
    const sx = 2 * scale / WIDTH, sy = 2 * scale / HEIGHT;
    const vp = new Float32Array([
      sx*cosYaw, -sy*cosTilt*sinYaw, -sinTilt*sinYaw/1000, 0,
      0, sy*sinTilt, -cosTilt/1000, 0,
      -sx*sinYaw, -sy*cosTilt*cosYaw, -sinTilt*cosYaw/1000, 0,
      0, 0, 0, 1
    ]);
    const local = ([x, y], height = 0) => [x - origin[0], height, origin[1] - y];
    function project([x,y], height = 0) {
      const east = x-origin[0], north = y-origin[1];
      return [WIDTH/2 + (east*cosYaw + north*sinYaw)*scale,
        HEIGHT/2 - ((north*cosYaw - east*sinYaw)*cosTilt + height*sinTilt)*scale];
    }
    const northAngle = Math.atan2(sinYaw, cosTilt*cosYaw) * 180/Math.PI;
    return { scale, vp, origin, local, project, northAngle, dieSize: 26 / scale };
  }

  // Slice the entire footprint, including its inner rings, into filled spans.
  // Between successive vertex ordinates each boundary is a straight line.
  function roofQuads(rings, emit) {
    const levels = new Set(), edges = [];
    for (const ring of rings) for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1], b = ring[i];
      levels.add(a[1]);
      if (a[1] !== b[1]) edges.push([a, b]);
    }
    const ys = [...levels].sort((a, b) => a - b);
    const at = ([a, b], y) => a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]);
    // A vertex on some other wing needn't split a trapezoid whose two
    // boundary edges continue unchanged. Merge those bands before emitting.
    let active = new Map();
    const cells = [];
    for (let i = 1; i < ys.length; i++) {
      const lo = ys[i - 1], hi = ys[i], mid = (lo + hi) / 2;
      const spans = edges.filter(([a, b]) => (a[1] < mid) !== (b[1] < mid)).sort((a, b) => at(a, mid) - at(b, mid));
      const next = new Map();
      for (let j = 0; j < spans.length; j += 2) {
        const l = spans[j], r = spans[j + 1];
        let cell = active.get(l);
        if (!cell || cell.r !== r) { cell = { l, r, lo, hi }; cells.push(cell); }
        cell.hi = hi;
        next.set(l, cell);
      }
      active = next;
    }
    for (const { l, r, lo, hi } of cells) {
      emit([[at(l, lo), lo], [at(r, lo), lo], [at(r, hi), hi], [at(l, hi), hi]]);
    }
  }

  function quad(out, points, normal, tint) {
    function triangle(a, b, c) {
      if (a.every((v,i) => Math.abs(v-b[i]) < 1e-6) || a.every((v,i) => Math.abs(v-c[i]) < 1e-6) ||
          b.every((v,i) => Math.abs(v-c[i]) < 1e-6)) return;
      out.push(...a, ...normal, ...tint, ...b, ...normal, ...tint, ...c, ...normal, ...tint);
    }
    triangle(points[0], points[1], points[2]);
    triangle(points[0], points[2], points[3]);
  }
  const materials = {
    clocktower: "#ce8066", starferry: "#94b8a4", culturalcentre: "#d2aa97", spacemuseum: "#e2dfca",
    artmuseum: "#acc5bd", theatre: "#dfc995", redbrick: "#cb795e"
  };
  function buildingHeight(b) { return b.landmarkId === "clocktower" ? 44 : b.landmarkId ? 9 : 5; }

  function city(board, cam) {
    const out = [], scene = board.scene;
    const surface = (points, height, tint) => quad(out, points.map(p => cam.local(p, height)), UP, colour(tint));
    const [w, s, e, n] = scene.bounds;
    const ground = "#496e68";
    surface([[w,s],[e,s],[e,n],[w,n]], -0.25, ground);
    // Small, constant-width ribbons communicate the street network at board scale.
    function ribbon(path, width, height, tint) {
      let last = null;
      for (let i = 0; i < path.length; i++) {
        const a = path[Math.max(0, i - 1)], b = path[Math.min(i + 1, path.length - 1)];
        const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
        if (!len) continue;
        const x = -dy * width / (2 * len), y = dx * width / (2 * len), p = path[i];
        const pair = [[p[0] + x,p[1] + y],[p[0] - x,p[1] - y]];
        if (last) surface([last[0],last[1],pair[1],pair[0]], height, tint);
        last = pair;
      }
    }
    for (const road of scene.roads) for (const path of road.paths) ribbon(path, 8.6, 0.10, "#91a59a");
    for (const edge of board.edges) ribbon(edge.path, 6.4, 0.22, "#dad1a8");

    function walls(rings, base, top, tint) {
      for (const ring of rings) for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1], b = ring[i];
        const normal = math.unit([a[1] - b[1], 0, a[0] - b[0]]);
        quad(out, [cam.local(a, base), cam.local(b, base), cam.local(b, top), cam.local(a, top)], normal, colour(tint));
      }
    }
    function roofPanel(corners, tint) {
      const n = math.unit(math.cross(math.subtract(corners[2], corners[0]), math.subtract(corners[3], corners[1])));
      quad(out, corners, n[1] < 0 ? n.map(axis => -axis) : n, colour(tint));
    }
    function tower(rings) {
      const centre = scene.landmarks.find(p => p.id === "clocktower").point;
      for (const [base, top, tint] of [[0,4,"#b7b1a0"],[4,28,"#c77d64"],[28,29,"#eadab9"],
        [29,34,"#c77d64"],[34,35,"#eadab9"],[35,38,"#c77d64"]]) walls(rings, base, top, tint);
      surface(rings[0].slice(0, 4), 38, "#e6d4b3");
      // Read the shaft orientation from the surveyed square, including the clock faces.
      const ring = rings[0];
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1], b = ring[i], span = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const x = (b[0] - a[0]) / span, y = (b[1] - a[1]) / span;
        const mid = [(a[0] + b[0]) / 2 - y * 0.12, (a[1] + b[1]) / 2 + x * 0.12];
        const dial = angle => cam.local([mid[0] + 1.65 * x * Math.cos(angle), mid[1] + 1.65 * y * Math.cos(angle)], 32 + 1.65 * Math.sin(angle));
        for (let k = 0; k < 12; k++) {
          const c = cam.local(mid, 32);
          quad(out, [c, dial(k * Math.PI / 6), dial((k + 1) * Math.PI / 6), c], [-y,0,-x], colour("#fff3c8"));
        }
      }
      const crown = Array.from({ length: 9 }, (_, k) => [centre[0] + 2.9 * Math.cos(-k * Math.PI / 4),
        centre[1] + 2.9 * Math.sin(-k * Math.PI / 4)]);
      walls([crown], 38, 42, "#e3d8bf");
      for (let i = 1; i < crown.length; i++) {
        const tip = cam.local(centre, 44);
        roofPanel([cam.local(crown[i - 1], 42), cam.local(crown[i], 42), tip, tip], "#596d68");
      }
      const rod = ring.map(p => p.map((v, i) => centre[i] + (v - centre[i]) * 0.11));
      walls([rod], 44, 51, "#eee2c6");
      surface(rod.slice(0, 4), 51, "#fff1cb");
    }
    // Two pitched-roof symbols follow the long axis of the Yau Ma Tei footprints.
    function tiledRoof(b, height) {
      const ring = b.rings[0], centre = scene.landmarks.find(p => p.id === b.landmarkId).point;
      let longest = 0, axis;
      for (let i = 1; i < ring.length; i++) {
        const dx = ring[i][0] - ring[i-1][0], dy = ring[i][1] - ring[i-1][1], len = Math.hypot(dx,dy);
        if (len > longest) { longest = len; axis = [dx/len, dy/len]; }
      }
      const across = [-axis[1],axis[0]];
      const radius = dir => {
        const offsets = ring.map(p => (p[0]-centre[0])*dir[0] + (p[1]-centre[1])*dir[1]);
        return 0.89 * Math.min(Math.max(...offsets), -Math.min(...offsets));
      };
      const length = radius(axis), width = radius(across);
      const end = (u,v,h) => cam.local(centre.map((p,i) => p + u*length*axis[i] + v*width*across[i]), h);
      const ridge = height + Math.min(4.2, width * 0.55);
      for (const side of [-1,1]) {
        roofPanel([end(-1,side,height),end(1,side,height),end(1,0,ridge),end(-1,0,ridge)], "#626e62");
        const peak = end(side,0,ridge);
        roofPanel([end(side,-1,height),end(side,1,height),peak,peak], materials[b.landmarkId]);
      }
    }
    function shadowSide(a, b, ha, hb) {
      quad(out, [cam.local(a,-1), cam.local(b,-1), cam.local(b,-1-hb), cam.local(a,-1-ha)], UP, colour(ground));
    }
    function auditorium(building, base) {
      // Fold the roof into two sweeping wings over the actual Auditoria
      // Building outline. Eave heights are illustrative model relief.
      const outer = building.rings[0], xs = outer.map(p => p[0]);
      const west = Math.min(...xs), span = Math.max(...xs) - west;
      const rises = [14, 7, 2, 0, 2, 7, 14];
      const cuts = rises.slice(1,-1).map((_, i) => west + (i+1)*span/6);
      const top = x => {
        const t = Math.max(0, Math.min(6, (x - west) * 6 / span)), i = Math.min(5, Math.floor(t));
        return base + rises[i] + (rises[i+1] - rises[i]) * (t - i);
      };
      const rings = building.rings.map(ring => {
        const split = [ring[0]];
        for (let i = 1; i < ring.length; i++) {
          const a = ring[i-1], b = ring[i];
          const between = cuts.filter(x => (x-a[0])*(x-b[0]) < 0);
          if (b[0] < a[0]) between.reverse();
          for (const x of between) split.push([x, a[1] + (b[1]-a[1]) * (x-a[0]) / (b[0]-a[0])]);
          split.push(b);
        }
        return split;
      });
      // Slice across the folds, including cut points in the facade so its
      // upper edge and the roof stay joined at every change in slope.
      roofQuads(rings.map(r => r.map(([x,y]) => [y,x])), corners => {
        const plan = corners.map(([y,x]) => [x,y]);
        roofPanel(plan.map(p => cam.local(p,top(p[0]))), "#e6bca9");
        quad(out, plan.map(p => cam.local(p,-1-top(p[0]))), UP, colour(ground));
      });
      for (const ring of rings) for (let i = 1; i < ring.length; i++) {
        const a = ring[i-1], b = ring[i], ha = top(a[0]), hb = top(b[0]);
        const normal = math.unit([a[1]-b[1],0,a[0]-b[0]]);
        quad(out, [cam.local(a),cam.local(b),cam.local(b,hb),cam.local(a,ha)], normal, colour("#ba8e82"));
        shadowSide(a,b,ha,hb);
      }
    }
    const blocks = ["#9bb1a6", "#a5b9b1", "#b9bba8", "#9fb1b0"];
    for (const [index, b] of scene.buildings.entries()) {
      const height = buildingHeight(b), tint = materials[b.landmarkId] || blocks[index % blocks.length];
      if (b.id === "building-211257") { auditorium(b, height); continue; }
      // A negative y below the baseboard stores the casting height. The
      // vertex shader projects these vertices onto the ground for each sun angle.
      roofQuads(b.rings, corners => {
        surface(corners, -1 - height, ground);
        if (b.landmarkId !== "clocktower") surface(corners, height, tint);
      });
      // Connect the shadow of the roof to the foot of the building. The
      // model's courtyard rings participate in the same projection.
      for (const ring of b.rings) for (let j = 1; j < ring.length; j++) {
        shadowSide(ring[j-1], ring[j], height, height);
      }
      if (b.landmarkId === "clocktower") {
        tower(b.rings);
        continue;
      }
      if (b.landmarkId === "starferry") {
        walls(b.rings, 0, 4.4, "#497e69");
        walls(b.rings, 4.4, 6.2, "#ede5c9");
        walls(b.rings, 6.2, height, "#659281");
      } else walls(b.rings, 0, height, tint);
      if (b.landmarkId === "theatre" || b.landmarkId === "redbrick") tiledRoof(b, height);
      if (b.id === "building-251461") {
        // The dome is a model symbol inside the East Wing footprint. The 23 m
        // projection screen documented for the interior is not an exterior size.
        const p = scene.landmarks.find(item => item.id === b.landmarkId).point;
        const shell = (angle, elevation) => [p[0] + 16 * Math.cos(elevation) * Math.cos(angle),
          p[1] + 16 * Math.cos(elevation) * Math.sin(angle)];
        for (let band = 0; band < 5; band++) for (let i = 0; i < 20; i++) {
          const a = i * Math.PI / 10, b = (i + 1) * Math.PI / 10, low = band * Math.PI / 10, high = low + Math.PI / 10;
          const corners = [[a,low], [b,low], [b,high], [a,high]].map(([angle, lat]) => cam.local(shell(angle, lat), height + 14 * Math.sin(lat)));
          const mid = (low + high) / 2, az = (a + b) / 2;
          quad(out, corners, [Math.cos(az)*Math.cos(mid), Math.sin(mid), -Math.sin(az)*Math.cos(mid)], colour("#ebead8"));
        }
      }
    }
    return new Float32Array(out);
  }

  function die() {
    const out = [];
    function append(part) {
      for (const index of part.indices) {
        const start = index * mesh.STRIDE;
        for (let i = 0; i < 9; i++) out.push(part.vertices[start + i]);
      }
    }
    append(mesh.roundedBox(2));
    const atlas = mesh.letterAtlas();
    for (const [index, face] of cube.FACES.entries()) {
      append(mesh.sticker(face));
      const [right, up, normal] = cube.FRAMES[face];
      for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) {
        if (!atlas.pixels[y * atlas.width + index * 8 + x + 1]) continue;
        const points = [[0,0],[1,0],[1,1],[0,1]].map(([dx,dy]) => normal.map((v, axis) =>
          v * 0.508 + right[axis] * (x + dx - 2.5) * 0.07 + up[axis] * (y + dy - 3.5) * 0.07));
        quad(out, points, normal, colour("#192c31"));
      }
    }
    return new Float32Array(out);
  }
  const normals = ["U","B","R","D","F","L"].map(face => cube.FACE[face].normal);
  function dieMatrix(cam, position, faces, direction, fraction = 0) {
    const basis = ["R","U","F"].flatMap(face => normals[faces.indexOf(face)]);
    let model = math.model(basis, [0,0,0], { scale: cam.dieSize, spacing: 1 });
    const angle = fraction * Math.PI / 2;
    if (direction) {
      const axis = direction === "N" || direction === "S" ? 0 : 2;
      const sign = direction === "E" || direction === "N" ? -1 : 1;
      model = math.multiply(math.rotation(axis, sign * angle), model);
    }
    const lift = cam.dieSize * 0.5 * (Math.sin(angle) + Math.cos(angle));
    model.set(cam.local(position, lift + 0.6), 12);
    return model;
  }
  return { WIDTH, HEIGHT, camera, roofQuads, city, die, dieMatrix, buildingHeight, materials };
})(typeof module !== "undefined" && module.exports ? require("./math.js") : TwistMath,
   typeof module !== "undefined" && module.exports ? require("./mesh.js") : TwistMesh,
   typeof module !== "undefined" && module.exports ? require("./cube.js") : TwistCube);

if (typeof module !== "undefined" && module.exports) module.exports = TwistStreetMesh;

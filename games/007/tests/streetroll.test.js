"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const geo = require("../js/geography.js");
const game = require("../js/streetroll.js");
const geometry = require("../js/streetmesh.js");
const cube = require("../js/cube.js");
const math = require("../js/math.js");

const opposite = { N: "S", E: "W", S: "N", W: "E" };
const near = (a, b, tolerance = 1e-7) => assert.ok(Math.abs(a - b) < tolerance, a + " != " + b);
const segmentKey = (a, b) => [a.join(","), b.join(",")].sort().join("/");

test("every playable block follows consecutive surveyed vertices between shared street junctions", () => {
  for (const [scene, count, edgeCount] of [["tst",11,14],["ymt",13,17]]) {
    const board = game.getBoard(scene);
    assert.equal(board, game.getBoard(scene));
    assert.equal(board.nodes.size, count);
    assert.equal(board.edges.length, edgeCount);
    const segments = new Map(board.scene.roads.map(road => [road, new Set(
      road.paths.flatMap(path => path.slice(1).map((p, i) => segmentKey(path[i], p))))]));
    let directed = 0;
    for (const node of board.nodes.values()) {
      for (const road of node.roads) assert.ok(road.paths.flat().some(p => p.join() === node.point.join()));
      for (const edge of Object.values(node.exits)) {
        directed++;
        const other = board.nodes.get(edge.to), back = other.exits[opposite[edge.dir]];
        assert.deepEqual(edge.path, back.path.slice().reverse());
        assert.equal(back.to, node.id);
        assert.deepEqual(edge.path[0], node.point);
        assert.deepEqual(edge.path.at(-1), other.point);
        let metres = 0;
        for (let i = 1; i < edge.path.length; i++) {
          assert.ok(segments.get(edge.road).has(segmentKey(edge.path[i-1], edge.path[i])));
          metres += geo.distance(edge.path[i-1], edge.path[i]);
        }
        near(edge.metres, metres);
        const dx = other.point[0] - node.point[0], dy = other.point[1] - node.point[1];
        assert.equal(edge.dir, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "E" : "W") : (dy > 0 ? "N" : "S"));
      }
    }
    assert.equal(directed, 2 * edgeCount);
  }
  const pitt = game.getBoard("ymt").nodes.get("PITT STREET|RECLAMATION STREET");
  assert.ok(!pitt.exits.E, "the gap in the Pitt Street extract must not become a playable shortcut");
});

test("travel uses arc length, follows every bend and clamps to surveyed endpoints", () => {
  for (const scene of geo.SCENES) for (const edge of game.getBoard(scene.id).edges) {
    assert.deepEqual(game.along(edge, -1), edge.path[0]);
    assert.deepEqual(game.along(edge, 1.5), edge.path.at(-1));
    let before = 0;
    for (let i = 1; i < edge.path.length; i++) {
      const a = edge.path[i-1], b = edge.path[i], len = geo.distance(a,b);
      const middle = game.along(edge, (before + len/2) / edge.metres);
      near(middle[0], (a[0]+b[0])/2); near(middle[1], (a[1]+b[1])/2);
      before += len;
    }
  }
});

// Roll independently with signed world-space vectors, as if the six stickers
// had been attached to a wooden cube. This oracle never reads the game's permutations.
const labels = ["U","B","R","D","F","L"];
const axes = labels.map(label => cube.FACE[label].normal);
function physicalRoll(faces, dir) {
  const dest = [];
  axes.forEach(([x,y,z], i) => {
    const v = { N: [x,z,-y], S: [x,-z,y], E: [y,-x,z], W: [-y,x,z] }[dir];
    dest[axes.findIndex(norm => norm.every((k,j) => k === v[j]))] = faces[i];
  });
  return dest.join("");
}

test("all 24 die orientations agree with physical quarter turns and reverse exactly", () => {
  const seen = new Set([game.HOME]);
  for (const faces of seen) for (const dir of Object.keys(opposite)) {
    const next = game.roll(faces, dir);
    assert.equal(next, physicalRoll(faces, dir));
    assert.equal(game.roll(next, opposite[dir]), faces);
    seen.add(next);
  }
  assert.equal(seen.size, 24);
});

test("the four gold deliveries have independently minimal lengths 1, 3, 5 and 7", () => {
  // Known gold routes are independent of neighbour ordering and hint tie breaking.
  const routes = ["W","WWN","WSEEE","SEENESW"];
  for (const [i, job] of game.DELIVERIES.entries()) {
    const run = new game.Run(job), moves = routes[i];
    const depth = new Map([[job.start + game.HOME, 0]]);
    const queue = [[job.start, game.HOME]];
    for (const [node, faces] of queue) {
      const steps = depth.get(node + faces);
      if (steps < moves.length) assert.ok(node !== job.goal || faces[0] !== job.face);
      if (steps === moves.length) continue;
      for (const edge of Object.values(run.board.nodes.get(node).exits)) {
        const next = physicalRoll(faces, edge.dir), key = edge.to + next;
        if (!depth.has(key)) { depth.set(key, steps + 1); queue.push([edge.to, next]); }
      }
    }
    assert.equal(run.par, i*2 + 1);
    assert.equal(run.par, moves.length);
    for (const move of moves) { assert.ok(!run.won); assert.ok(run.move(move)); }
    assert.equal(run.stars, 3);
    assert.equal(run.here, job.goal);
    assert.equal(run.faces[0], job.face);
    assert.equal(run.move(opposite[moves.at(-1)]), null);
    assert.equal(run.hint(), null);
    assert.equal(run.undo(), false);
  }
});

test("wrong-face arrival, detour, undo and hint scoring use the actual path and orientation", () => {
  const job = game.DELIVERIES[3], run = new game.Run(job);
  for (const d of "ESE") assert.ok(run.move(d));
  assert.equal(run.here, job.goal);
  assert.equal(run.won, false);
  const snapshot = [run.faces, run.metres, run.here];
  const hint = run.hint(), remaining = run.solution().steps;
  assert.ok(remaining > 0);
  run.move(hint);
  assert.equal(run.solution().steps, remaining - 1);
  run.undo();
  assert.deepEqual([run.faces,run.metres,run.here], snapshot);
  while (!run.won) run.move(run.solution().first);
  assert.equal(run.stars, 1);
  for (const [detour, stars] of [["EW",2],["EWEW",1]]) {
    const trial = new game.Run(game.DELIVERIES[0]);
    assert.equal(trial.move("S"), null);
    assert.equal(trial.undo(), false);
    for (const dir of detour + "W") trial.move(dir);
    assert.equal(trial.stars, stars);
  }
});

function area(ring) {
  const [x0, y0] = ring[0];
  return ring.reduce((total, a, i) => {
    const b = ring[(i+1) % ring.length];
    return total + (a[0] - x0)*(b[1] - y0) - (a[1] - y0)*(b[0] - x0);
  }, 0) / 2;
}
test("roof tessellation preserves all 56 footprint areas, concavities and courtyard openings", () => {
  for (const scene of geo.SCENES) for (const building of scene.buildings) {
    let covered = 0;
    geometry.roofQuads(building.rings, quad => { covered += Math.abs(area(quad)); });
    near(covered, Math.abs(building.rings.reduce((sum, ring) => sum + area(ring), 0)), 0.00001);
  }
  const rings = [[[0,0],[8,0],[8,7],[0,7],[0,0]],[[2,2],[2,5],[6,5],[6,2],[2,2]]];
  geometry.roofQuads(rings, quad => {
    const between = (v, axis) => v > Math.min(...quad.map(p => p[axis])) && v < Math.max(...quad.map(p => p[axis]));
    assert.ok(!(between(4,0) && between(3,1)), "the court stays open");
  });
});

test("GPU and map coordinates coincide, with bounded local meshes and the documented tower and rod", () => {
  for (const scene of geo.SCENES) {
    const board = game.getBoard(scene.id), cam = geometry.camera(board), vertices = geometry.city(board,cam);
    const centre = cam.project(cam.origin), north = cam.project([cam.origin[0],cam.origin[1] + 50]);
    near(Math.atan2(north[0]-centre[0], centre[1]-north[1]) * 180/Math.PI, cam.northAngle);
    assert.ok(vertices instanceof Float32Array && vertices.every(Number.isFinite));
    assert.equal(vertices.length % 27, 0);
    assert.ok((vertices.length + geometry.die().length) / 27 < 7500, "two draw calls fit the model triangle budget");
    for (let i = 0; i < vertices.length; i += 9) {
      assert.ok(Math.abs(vertices[i]) < 800 && Math.abs(vertices[i+2]) < 800);
      near(Math.hypot(...vertices.subarray(i+3,i+6)), 1, 0.00001);
    }
    for (const item of [...board.nodes.values(), ...scene.landmarks]) for (const height of [0,5,44]) {
      const [x,y] = cam.project(item.point,height), clip = math.transform(cam.vp,[...cam.local(item.point,height),1]);
      near(x, (1+clip[0])*geometry.WIDTH/2, 0.0001); near(y,(1-clip[1])*geometry.HEIGHT/2,0.0001);
      assert.ok(x > 0 && x < geometry.WIDTH && y > 0 && y < geometry.HEIGHT);
    }
    if (scene.id === "tst") {
      const tower = scene.landmarks.find(p => p.id === "clocktower"), at = cam.local(tower.point);
      const heights = [];
      for (let i = 0; i < vertices.length; i += 9) if (Math.hypot(vertices[i]-at[0],vertices[i+2]-at[2]) < 5.2) heights.push(vertices[i+1]);
      assert.ok(heights.includes(44)); assert.equal(Math.max(...heights), 51);
    }
  }
});

test("animated die lands in the same pose and at the same height as its committed state", () => {
  const run = new game.Run(game.DELIVERIES[1]), cam = geometry.camera(run.board);
  for (const faces of ["UBRDFL",physicalRoll(game.HOME,"N"),physicalRoll(game.HOME,"E")]) {
    for (const dir of Object.keys(opposite)) {
      const last = geometry.dieMatrix(cam, run.node.point, faces, dir, 1);
      const committed = geometry.dieMatrix(cam, run.node.point, physicalRoll(faces, dir));
      last.forEach((v,i) => near(v, committed[i], 0.00001));
      const apex = geometry.dieMatrix(cam, run.node.point, faces, dir, 0.5);
      assert.ok(apex[13] > committed[13]);
    }
  }
});

"use strict";

var TwistStreetRoll = (function (geo) {
  // The six slots describe the faces looking up, north, east, down, south and west.
  const HOME = "UBRDFL";
  const DIRECTIONS = Object.freeze({
    N: { zh: "北", arrow: "↑", key: "ArrowUp" }, E: { zh: "東", arrow: "→", key: "ArrowRight" },
    S: { zh: "南", arrow: "↓", key: "ArrowDown" }, W: { zh: "西", arrow: "←", key: "ArrowLeft" }
  });
  function roll(faces, direction) {
    const [u, n, e, d, s, w] = faces;
    switch (direction) {
      case "N": return s + u + e + n + d + w;
      case "E": return w + n + u + e + s + d;
      case "S": return n + d + e + s + u + w;
      case "W": return e + n + d + w + s + u;
      default: throw new RangeError("Unknown rolling direction.");
    }
  }

  const streets = {
    tst: [["PEKING ROAD", "MIDDLE ROAD", "SALISBURY ROAD"],
      ["CANTON ROAD", "KOWLOON PARK DRIVE", "ASHLEY ROAD", "HANKOW ROAD", "NATHAN ROAD"]],
    ymt: [["PITT STREET", "WATERLOO ROAD", "MAN MING LANE"],
      ["CANTON ROAD", "RECLAMATION STREET", "SHANGHAI STREET", "PORTLAND STREET", "NATHAN ROAD"]]
  };
  const DELIVERIES = Object.freeze([
    { scene: "tst", landmark: "clocktower", title: "鐘樓報時", en: "CLOCK TOWER", face: "R",
      start: "SALISBURY ROAD|KOWLOON PARK DRIVE", goal: "SALISBURY ROAD|CANTON ROAD" },
    { scene: "ymt", landmark: "theatre", title: "戲院開鑼", en: "YAU MA TEI THEATRE", face: "F",
      start: "MAN MING LANE|PORTLAND STREET", goal: "WATERLOO ROAD|RECLAMATION STREET" },
    { scene: "tst", landmark: "spacemuseum", title: "星幕開場", en: "SPACE MUSEUM", face: "D",
      start: "PEKING ROAD|KOWLOON PARK DRIVE", goal: "SALISBURY ROAD|NATHAN ROAD" },
    { scene: "ymt", landmark: "redbrick", title: "紅磚屋收件", en: "RED BRICK BUILDING", face: "U",
      start: "PITT STREET|CANTON ROAD", goal: "WATERLOO ROAD|SHANGHAI STREET" }
  ].map(Object.freeze));
  const boards = new Map();

  function connections(road) {
    const links = new Map();
    function add(a, b) {
      const id = a.join(",");
      if (!links.has(id)) links.set(id, []);
      links.get(id).push(b);
    }
    for (const path of road.paths) for (let i = 1; i < path.length; i++) {
      add(path[i - 1], path[i]); add(path[i], path[i - 1]);
    }
    return links;
  }

  // Follow one surveyed centreline at a time, stopping at the next playable
  // junction. Separate carriageways and gaps in the extract stay separate.
  function connectStops(start, road, links, stops) {
    const pending = [{ point: start.point, path: [start.point], metres: 0 }];
    const visited = new Set();
    while (pending.length) {
      pending.sort((a, b) => b.metres - a.metres);
      const item = pending.pop(), key = item.point.join(",");
      if (visited.has(key)) continue;
      visited.add(key);
      const end = stops.get(key);
      if (end && end !== start) {
        const east = end.point[0] - start.point[0], north = end.point[1] - start.point[1];
        const dir = Math.abs(east) > Math.abs(north) ? (east > 0 ? "E" : "W") : (north > 0 ? "N" : "S");
        start.exits[dir] = { dir, road, from: start.id, to: end.id, path: item.path, metres: item.metres };
        continue;
      }
      for (const point of links.get(key)) if (!visited.has(point.join(","))) {
        pending.push({ point, path: [...item.path, point], metres: item.metres + geo.distance(item.point, point) });
      }
    }
  }
  function getBoard(id) {
    if (boards.has(id)) return boards.get(id);
    const scene = geo.getScene(id);
    if (!scene) throw new RangeError("Unknown street board.");
    const roads = new Map(scene.roads.map(road => [road.en, road]));
    const links = new Map(scene.roads.map(road => [road, connections(road)]));
    const nodes = new Map(), stops = new Map();
    const [across, along] = streets[id];
    for (const a of across) for (const b of along) {
      const first = roads.get(a), second = roads.get(b);
      const common = [...links.get(first).keys()].filter(key => links.get(second).has(key));
      if (common.length !== 1) continue; // Only use an unambiguous surveyed intersection.
      const node = { id: a + "|" + b, point: common[0].split(",").map(Number),
        zh: first.zh + " × " + second.zh, roads: [first, second], exits: Object.create(null) };
      nodes.set(node.id, node); stops.set(common[0], node);
    }
    for (const node of nodes.values()) for (const road of node.roads) connectStops(node, road, links.get(road), stops);
    const edges = [...nodes.values()].flatMap(node => Object.values(node.exits).filter(edge => edge.from < edge.to));
    const board = { scene, nodes, edges };
    boards.set(id, board);
    return board;
  }

  function along(edge, fraction) {
    let distance = Math.max(0, Math.min(1, fraction)) * edge.metres;
    for (let i = 1; i < edge.path.length; i++) {
      const a = edge.path[i - 1], b = edge.path[i], length = geo.distance(a, b);
      if (distance < length) return a.map((value, axis) => value + (b[axis] - value) * distance / length);
      distance -= length;
    }
    return edge.path.at(-1);
  }

  // Breadth-first search on (junction, orientation). Revisiting a junction
  // with a different face up can be essential to a delivery.
  function shortest(board, start, faces, goal, target) {
    const queue = [{ id: start, faces, steps: 0, first: null }];
    const seen = new Set([start + faces]);
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      if (item.id === goal && item.faces[0] === target) return { steps: item.steps, first: item.first };
      for (const edge of Object.values(board.nodes.get(item.id).exits)) {
        const next = roll(item.faces, edge.dir), key = edge.to + next;
        if (seen.has(key)) continue;
        seen.add(key);
        queue.push({ id: edge.to, faces: next, steps: item.steps + 1, first: item.first || edge.dir });
      }
    }
    return null;
  }

  class Run {
    constructor(delivery) {
      this.delivery = delivery;
      this.board = getBoard(delivery.scene);
      this.here = delivery.start;
      this.faces = HOME;
      this.trail = [];
      this.metres = 0;
      this.usedHint = false;
    }
    get node() { return this.board.nodes.get(this.here); }
    get won() { return this.here === this.delivery.goal && this.faces[0] === this.delivery.face; }
    get finished() { return this.won; }
    get par() {
      return this.startSteps ??= shortest(this.board, this.delivery.start, HOME, this.delivery.goal, this.delivery.face).steps;
    }
    get stars() {
      if (!this.won) return 0;
      if (this.usedHint) return 1;
      return this.trail.length === this.par ? 3 : this.trail.length <= this.par + 2 ? 2 : 1;
    }
    solution() { return shortest(this.board, this.here, this.faces, this.delivery.goal, this.delivery.face); }
    hint() {
      if (this.won) return null;
      this.usedHint = true;
      return this.solution().first;
    }
    move(direction) {
      const edge = this.node.exits[direction];
      if (!edge || this.finished) return null;
      this.trail.push({ edge, faces: this.faces, metres: this.metres });
      this.faces = roll(this.faces, direction);
      this.here = edge.to;
      this.metres += edge.metres;
      return edge;
    }
    undo() {
      if (this.won || !this.trail.length) return false;
      const { edge, faces, metres } = this.trail.pop();
      this.here = edge.from; this.faces = faces; this.metres = metres;
      return true;
    }
  }
  return { HOME, DIRECTIONS, DELIVERIES, roll, getBoard, along, shortest, Run };
})(typeof module !== "undefined" && module.exports ? require("./geography.js") : TwistGeography);

if (typeof module !== "undefined" && module.exports) module.exports = TwistStreetRoll;

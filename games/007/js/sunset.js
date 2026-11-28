"use strict";

var TwistSunset = (function (game, geo, env) {
  const PACE = 1.4; // Game walking pace in metres per simulated second.
  const secondsFor = edge => Math.ceil(edge.metres / PACE);

  function receivingStop(board, id) {
    const place = board.scene.landmarks.find(item => item.id === id);
    let nearest, distance = Infinity;
    for (const node of board.nodes.values()) {
      const gap = geo.distance(node.point, place.point);
      if (gap < distance) { nearest = node; distance = gap; }
    }
    return Object.freeze({ place, node: nearest.id, distance });
  }

  function shift(spec) {
    const board = game.getBoard(spec.scene);
    const stops = Object.freeze(spec.collect.map(id => receivingStop(board, id)));
    const finish = receivingStop(board, spec.landmark);
    const solar = env.getSolar(spec.month, spec.day, 2026);
    return Object.freeze({ ...spec, stops, goal: finish.node, solar,
      stopBits: Object.freeze(Object.fromEntries(stops.map((stop, i) => [stop.node, 1 << i]))),
      allStamps: (1 << stops.length) - 1, startTime: solar.set * 60 - spec.budget });
  }
  const SHIFTS = Object.freeze([
    shift({ id: "ferry", scene: "tst", title: "天星收郵", en: "STAR FERRY PIER", level: "入門",
      start: "MIDDLE ROAD|KOWLOON PARK DRIVE", collect: ["culturalcentre"], landmark: "starferry",
      face: "R", month: 11, day: 8, budget: 360 }),
    shift({ id: "opera", scene: "ymt", title: "戲院開鑼", en: "YAU MA TEI THEATRE", level: "熟手",
      start: "PITT STREET|PORTLAND STREET", collect: ["redbrick"], landmark: "theatre",
      face: "L", month: 6, day: 21, budget: 480 }),
    shift({ id: "gallery", scene: "tst", title: "海旁聯展", en: "HONG KONG MUSEUM OF ART", level: "挑戰",
      start: "PEKING ROAD|ASHLEY ROAD", collect: ["starferry", "culturalcentre"], landmark: "artmuseum",
      face: "F", month: 11, day: 15, budget: 540 })
  ]);

  // Dijkstra on junction, orientation and postmarks. Positive integer travel
  // times let us visit small buckets of equal arrival time in ascending order.
  function fastest(job, start, faces, stamps) {
    const board = game.getBoard(job.scene);
    const key = (id, pose, mask) => id + "/" + pose + "/" + mask;
    const arrivals = new Map([[key(start, faces, stamps), 0]]);
    const buckets = [[{ id: start, faces, stamps, first: null }]];
    for (let time = 0; time < buckets.length; time++) {
      if (!buckets[time]) continue;
      for (const item of buckets[time]) {
        if (arrivals.get(key(item.id, item.faces, item.stamps)) !== time) continue;
        if (item.id === job.goal && item.faces[0] === job.face && item.stamps === job.allStamps) {
          return { seconds: time, first: item.first };
        }
        for (const edge of Object.values(board.nodes.get(item.id).exits)) {
          const next = game.roll(item.faces, edge.dir), mask = item.stamps | (job.stopBits[edge.to] || 0);
          const id = key(edge.to, next, mask), arrival = time + secondsFor(edge);
          if (arrival >= (arrivals.get(id) ?? Infinity)) continue;
          arrivals.set(id, arrival);
          (buckets[arrival] ??= []).push({ id: edge.to, faces: next, stamps: mask, first: item.first || edge.dir });
        }
      }
    }
    return null;
  }

  class Run extends game.Run {
    constructor(job) {
      super(job);
      this.stamps = 0;
      this.elapsed = 0;
      this.fastestTime = this.solution().seconds;
    }
    get remaining() { return this.delivery.budget - this.elapsed; }
    get won() { return super.won && this.stamps === this.delivery.allStamps && this.remaining >= 0; }
    get finished() { return this.won || this.remaining <= 0; }
    get stars() {
      if (!this.won) return 0;
      if (this.usedHint) return 1;
      return this.elapsed === this.fastestTime ? 3 : 2;
    }
    solution() { return fastest(this.delivery, this.here, this.faces, this.stamps); }
    hint() {
      if (this.finished) return null;
      const best = this.solution();
      if (best.seconds > this.remaining) return null;
      this.usedHint = true;
      return best.first;
    }
    move(dir) {
      const edge = super.move(dir);
      if (!edge) return null;
      Object.assign(this.trail.at(-1), { elapsed: this.elapsed, stamps: this.stamps });
      this.elapsed += secondsFor(edge);
      this.stamps |= this.delivery.stopBits[this.here] || 0;
      return edge;
    }
    undo() {
      const previous = this.trail.at(-1);
      if (!super.undo()) return false;
      this.elapsed = previous.elapsed;
      this.stamps = previous.stamps;
      return true;
    }
  }
  return { SHIFTS, PACE, secondsFor, Run };
})(typeof module !== "undefined" && module.exports ? require("./streetroll.js") : TwistStreetRoll,
   typeof module !== "undefined" && module.exports ? require("./geography.js") : TwistGeography,
   typeof module !== "undefined" && module.exports ? require("./environment.js") : TwistEnvironment);

if (typeof module !== "undefined" && module.exports) module.exports = TwistSunset;

(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const api = factory(node ? require("./district.js") : root.FoundryDistrict);
  if (node) module.exports = api;
  else root.FoundryPost = api;
})(globalThis, function (District) {
  "use strict";
  const DELIVERY_MINIMUM = 3;
  const POINTS = {perfect: 100, stamped: 60, early: 0, missed: 0};

  function readBests(value) {
    const bests = {};
    for (const route of District.ROUTES) {
      const score = value?.[route.id];
      if (Number.isInteger(score) && score >= 0 && score <= route.stops.length * POINTS.perfect) bests[route.id] = score;
    }
    return bests;
  }

  class Run {
    constructor(route, ball) {
      this.route = route;
      this.ball = ball;
      this.state = "rolling";
      this.marks = [];
      this.score = 0;
      this.hits = 0;
      this.metres = 0;
      this.update();
    }
    get next() { return this.route.checkpoints[this.marks.length]; }
    get remaining() { return this.next ? this.next.metres - this.metres : 0; }
    get inWindow() { return Boolean(this.next) && Math.abs(this.remaining) <= this.route.windowMetres; }
    get delivered() { return this.state === "finished" && this.hits >= DELIVERY_MINIMUM; }
    mark(kind) {
      const gate = this.next;
      const mark = {kind, gate, offset: this.metres - gate.metres, time: this.ball.run.time};
      this.marks.push(mark);
      this.score += POINTS[kind];
      if (POINTS[kind]) this.hits++;
      return mark;
    }
    update() {
      if (this.state !== "rolling") return false;
      const {course, metresPerUnit, windowMetres} = this.route;
      this.metres = District.distanceOnPath(course.path, this.ball.p) * metresPerUnit;
      while (this.next && this.remaining < -windowMetres) this.mark("missed");
      this.state = this.ball.run.state;
      if (this.state === "finished") while (this.next) this.mark("missed");
      return this.state !== "rolling";
    }
    stamp() {
      if (this.state !== "rolling" || !this.next) return null;
      const {windowMetres, bullseyeMetres} = this.route;
      // The scanner arms on approach. Pressing in the amber lead-in costs
      // this stop; holding a key or tapping between two streets earns nothing.
      if (this.remaining > windowMetres * 2) return null;
      const error = Math.abs(this.remaining);
      if (error <= bullseyeMetres) return this.mark("perfect");
      if (error <= windowMetres) return this.mark("stamped");
      return this.mark(this.remaining > 0 ? "early" : "missed");
    }
  }
  return {Run, POINTS, DELIVERY_MINIMUM, readBests};
});

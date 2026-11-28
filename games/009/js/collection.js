(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const api = factory(node ? require("./math.js") : root.FoundryMath,
    node ? require("./track.js") : root.FoundryTrack, node ? require("./district.js") : root.FoundryDistrict);
  if (node) module.exports = api;
  else root.FoundryCollection = api;
})(globalThis, function (M, T, D) {
  "use strict";
  const SERVICES = {
    local: {name:"街坊班", cruise:6.2, halfBay:8, required:3, deadline:null},
    express: {name:"特快班", cruise:7.8, halfBay:4, required:4, deadline:38}
  };
  const CRAWL = 0.95, PICKUP_SPEED = 1.35, BRAKE = 8, POWER = 5, HANDOFF = 0.45;
  const BOOSTS = 2, BOOST_TIME = 2.2;

  function readRecords(value) {
    const records = {};
    for (const [id, service] of Object.entries(SERVICES)) {
      const entry = value?.[id];
      if (entry && Number.isInteger(entry.bags) && entry.bags >= service.required &&
          entry.bags <= D.COLLECTION.stops.length && Number.isFinite(entry.time) &&
          entry.time > 0 && entry.time <= (service.deadline ?? 90)) {
        records[id] = {bags:entry.bags, time:entry.time};
      }
    }
    return records;
  }

  class Run {
    constructor(route, ball, serviceId) {
      this.route = route;
      this.ball = ball;
      this.serviceId = serviceId;
      this.service = SERVICES[serviceId];
      if (!route.collection || !this.service) throw new RangeError("Unknown collection service");
      this.state = "rolling";
      this.marks = [];
      this.bags = 0;
      this.dwell = 0;
      this.braking = false;
      this.boosts = BOOSTS;
      this.boostLeft = 0;
      this.metres = 0;
      this.speed = 0;
      this.finishMetres = (route.course.sections.at(-1).startDistance + route.course.finish.s) * route.metresPerUnit;
      this.advance(0);
    }
    get next() { return this.route.checkpoints[this.marks.length]; }
    get remaining() { return (this.next?.metres ?? this.finishMetres) - this.metres; }
    get inWindow() { return Boolean(this.next) && Math.abs(this.remaining) <= this.service.halfBay; }
    // v² = u² + 2as estimates the run-in to the near edge of the loading bay.
    get brakeDistance() {
      return Math.max(0, this.speed ** 2 - CRAWL ** 2) / (2 * BRAKE) * this.route.metresPerUnit;
    }
    get brakeNow() {
      return Boolean(this.next) && this.remaining <= this.service.halfBay + this.brakeDistance;
    }
    get lateBrake() {
      return this.brakeNow && !this.braking &&
        this.brakeDistance - this.remaining > this.service.halfBay - HANDOFF * CRAWL * this.route.metresPerUnit;
    }
    boost() {
      if (this.state !== "rolling" || this.braking || !this.boosts || this.boostLeft > 0) return false;
      this.boosts--;
      this.boostLeft = BOOST_TIME;
      return true;
    }
    get delivered() {
      return this.state === "finished" && this.bags >= this.service.required &&
        this.ball.run.time <= (this.service.deadline ?? Infinity);
    }
    toggleBrake() {
      if (this.state !== "rolling" || !this.next) return;
      this.braking = !this.braking;
      this.boostLeft = 0;
      this.dwell = 0;
    }
    mark(collected) {
      this.marks.push({gate:this.next, collected, time:this.ball.run.time});
      if (collected) this.bags++;
      this.braking = false;
      this.dwell = 0;
    }
    advance(dt) {
      if (this.state !== "rolling") return;
      const {ball, route} = this;
      this.state = ball.run.state;
      if (this.state !== "rolling") {
        this.boostLeft = 0;
        if (this.state === "finished") while (this.next) this.mark(false);
        return;
      }
      const s = D.distanceOnPath(route.course.path, ball.p);
      const section = route.course.sections[T.sectionIndexAt(route.course.sections, s)];
      const frame = T.atDistance(section, s - section.startDistance);
      this.metres = s * route.metresPerUnit;
      this.speed = Math.hypot(ball.v[0], ball.v[2]);
      const offset = M.sub(ball.p, frame.p);
      const height = M.dot(offset, frame.n);
      const onRail = !ball.onTable && height > 0 && height < 1.05 && Math.abs(M.dot(offset, frame.b)) < 0.96;
      while (this.next && this.remaining < -this.service.halfBay) this.mark(false);
      if (onRail && this.braking && this.inWindow && this.speed <= PICKUP_SPEED) {
        this.dwell += dt;
        if (this.dwell + 1e-9 >= HANDOFF) this.mark(true);
      } else this.dwell = 0;
      const boosted = this.boostLeft > 0;
      this.boostLeft = Math.max(0,this.boostLeft-dt);
      if (!onRail) return;

      // The magnetic drive applies a bounded impulse along the rail. Walls,
      // gravity, slip, spin and the finish gate use the workshop's sphere solver.
      const target = this.braking ? CRAWL : this.service.cruise + (boosted ? 2.4 : 0);
      const change = M.clamp(target - M.dot(ball.v, frame.t), -BRAKE * dt, POWER * dt);
      const impulse = M.mul(frame.t, change);
      ball.v = M.add(ball.v, impulse);
      ball.spin = M.madd(ball.spin, M.cross(frame.n, impulse), 1 / T.RADIUS);
    }
  }
  return {SERVICES, HANDOFF, readRecords, Run};
});

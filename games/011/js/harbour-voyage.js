(function (root) {
  "use strict";
  const common = typeof module === "object" && module.exports;
  const chart = common ? require("./harbour-world.js") : root.Isobar.harbourWorld;
  const history = common ? require("./history.js") : root.Isobar.historyCase;
  const KNOT = 1852 / 3600, SAMPLE_SPEED = 6 * KNOT, LIMIT = 90, STEP = 1 / 60;
  const route = [
    ["star-ferry", "天星碼頭", "Star Ferry Pier", -45, 122, 29, 1.4, "waglan-gust"],
    ["clock-tower", "尖沙咀鐘樓", "Clock Tower", 72, 182, 22, 1.8, "hko-pressure"],
    ["art-museum", "香港藝術館", "Museum of Art", 34, 98, 16, 2.2, "quarry-level"]
  ].map(([id, name, en, east, south, radius, dwell, record]) => {
    const anchor = chart.place(id), [x, z] = chart.metres(anchor);
    return Object.freeze({ id, name, en, x: x + east, z: z + south, radius, dwell, anchor, east, south,
      record: history.OBSERVATIONS.find(entry => entry.id === record) });
  });
  Object.freeze(route);
  const spawn = Object.freeze({ x: -228, z: 175 });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const distance = s => Math.hypot(s.x - route[s.leg].x, s.z - route[s.leg].z);
  const bearing = (a, b) => Math.atan2(b.x - a.x, a.z - b.z);
  const degrees = radians => (Math.round(radians * 180 / Math.PI) % 360 + 360) % 360;

  function create(mode = "practice") {
    return { ...spawn, mode: mode === "watch" ? "watch" : "practice", status: "sailing", leg: 0,
      heading: bearing(spawn, route[0]), speed: 0, groundSpeed: 0, elapsed: 0, carry: 0,
      dwell: 0, errorSum: 0, speedSum: 0, contact: false, bumps: 0, results: [], score: 0 };
  }

  // Wind-driven surface drift for this exercise, in metres per second flowing
  // east/south. Station observations in the radio log are independent of it.
  function drift(s) {
    const amplitude = [0.65, 1.5, 2.45][s.leg];
    const direction = [1.9, -1.0, 2.6][s.leg] + 0.48 * Math.sin(s.elapsed * 0.19);
    const speed = amplitude * (0.76 + 0.24 * Math.sin(s.elapsed * 0.43));
    return { x: Math.sin(direction) * speed, z: -Math.cos(direction) * speed, speed, direction };
  }

  function phase(s) {
    if (s.contact) return "shore";
    if (distance(s) > route[s.leg].radius) return "approach";
    return s.groundSpeed > SAMPLE_SPEED ? "brake" : "sampling";
  }

  function finishFix(s) {
    const target = route[s.leg];
    const error = s.errorSum / s.dwell, speed = s.speedSum / s.dwell;
    const points = Math.round(60 * (1 - clamp(error / target.radius, 0, 1)) +
      30 * (1 - clamp(speed / SAMPLE_SPEED, 0, 1)) + Math.max(0, 10 - 2 * s.bumps));
    s.results.push({ id: target.id, points, error, knots: speed / KNOT });
    s.score += points;
    s.status = s.results.length === route.length ? "complete" : "report";
    s.carry = 0;
  }

  function tick(s, helm, world, dt) {
    s.elapsed += dt;
    const turn = Number(Boolean(helm.right)) - Number(Boolean(helm.left));
    const travel = (1.55 - 0.033 * s.speed) * dt;
    const error = Number.isFinite(helm.course) ? Math.atan2(Math.sin(helm.course - s.heading), Math.cos(helm.course - s.heading)) : 0;
    s.heading += turn ? turn * travel : clamp(error, -travel, travel);
    const targetSpeed = helm.brake ? 0 : helm.power ? 16 : 0;
    const response = helm.brake ? 1.9 : helm.power ? 0.78 : 0.33;
    s.speed += (targetSpeed - s.speed) * (1 - Math.exp(-dt * response));
    const flow = drift(s);
    const vx = Math.sin(s.heading) * s.speed + flow.x, vz = -Math.cos(s.heading) * s.speed + flow.z;
    const x = s.x + vx * dt, z = s.z + vz * dt;
    if (chart.navigable(world, x, z)) {
      s.x = x; s.z = z; s.groundSpeed = Math.hypot(vx, vz);
      // Clear contact after leaving the fenders. Centimetres of drift along
      // the same seawall should count as one scrape throughout the manoeuvre.
      if (s.contact && chart.navigable(world,x,z,10.5)) s.contact = false;
    } else {
      if (!s.contact) s.bumps++;
      s.speed *= 0.55; s.groundSpeed = 0; s.contact = true;
    }
    const range = distance(s);
    if (!s.contact && range <= route[s.leg].radius && s.groundSpeed <= SAMPLE_SPEED) {
      s.dwell += dt; s.errorSum += range * dt; s.speedSum += s.groundSpeed * dt;
      if (s.dwell + 1e-9 >= route[s.leg].dwell) finishFix(s);
    } else {
      s.dwell = 0; s.errorSum = 0; s.speedSum = 0;
    }
    if (s.mode === "watch" && s.elapsed + 1e-9 >= LIMIT) {
      s.elapsed = LIMIT; s.carry = 0;
      if (s.status !== "complete") s.status = "expired";
    }
  }

  function advance(s, seconds, helm, world, integrate = tick) {
    if (s.status !== "sailing" || !Number.isFinite(seconds) || seconds <= 0) return;
    // A delayed display frame still costs active watch time. Bound the number
    // of physics steps so one stalled frame cannot teleport through a seawall.
    const motion = Math.min(seconds, 0.25);
    s.elapsed += seconds - motion;
    if (s.mode === "watch" && s.elapsed >= LIMIT) { s.elapsed = LIMIT; s.carry = 0; s.status = "expired"; return; }
    s.carry += motion;
    while (s.status === "sailing") {
      const dt = s.mode === "watch" ? Math.min(STEP, LIMIT - s.elapsed) : STEP;
      if (s.carry + 1e-10 < dt) break;
      s.carry = Math.max(0, s.carry - dt);
      integrate(s, helm, world, dt);
    }
  }

  function next(s) {
    if (s.status !== "report") return false;
    s.leg++; s.status = "sailing"; s.bumps = 0; s.contact = false;
    s.dwell = 0; s.errorSum = 0; s.speedSum = 0; s.carry = 0;
    return true;
  }

  function pause(s) {
    if (s.status !== "sailing") return false;
    s.status = "paused"; s.carry = 0;
    return true;
  }
  function resume(s) {
    if (s.status !== "paused") return false;
    s.status = "sailing"; return true;
  }
  const api = { route, spawn, KNOT, SAMPLE_SPEED, LIMIT, create, bearing, degrees, distance, drift, phase, advance, next, pause, resume };
  if (common) module.exports = api;
  else (root.Isobar ||= {}).harbourVoyage = api;
})(globalThis);

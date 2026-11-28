(function (root) {
  "use strict";
  const common = typeof module === "object" && module.exports;
  const math = common ? require("./math.js") : root.Isobar.math;
  const storm = common ? require("./storm.js") : root.Isobar.storm;
  const field = common ? require("./field.js") : root.Isobar.field;
  const cycle = common ? require("./lifecycle.js") : root.Isobar.lifecycle;

  const LIMIT_SECONDS = 60, ROUND_COUNT = 3, MAX_SCORE = 300;
  const MODES = Object.freeze({
    training: Object.freeze({ title: "九龍塘見習觀測員", label: "唔限時・可重試",
      description: "唔限時做三次實測：風眼、眼壁、外圍雨帶。可以任意重試，讀清楚目標、移動探針再確認。" }),
    rain: Object.freeze({ title: "維港追雨挑戰", label: "60 秒挑戰",
      description: "三張模擬雷達快照、60 秒操作時間。喺指定距離搵最強雨帶，鎖定測站爭取高分。" })
  });
  const TRAINING = [
    { id: "eye", time: 36, imagery: "pressure", point: { x: 6, z: 0 },
      title: "01 · 入風眼，量低壓", goal: "將探針移到離風眼 6 km 以內，再確認讀數。",
      hint: "藍色低壓盆嘅中心就係風眼。可以點圖、用「風眼」定位，或者聚焦畫面後用 Shift＋方向鍵微調。" },
    { id: "wall", time: 36, imagery: "wind", point: { x: 0, z: 0 },
      title: "02 · 搵出最強風圈", goal: "離開風眼，搵到風速達本場最高值 90% 嘅位置。",
      hint: "留意圍住風眼嘅亮色環。最強風喺眼壁（風牆）附近，唔喺中心；可以用「眼壁」定位，再慢慢比較。" },
    { id: "band", time: 36, imagery: "radar", point: { x: 5, z: 0 }, range: { min: 45, max: 100 },
      title: "03 · 捕捉外圍雨帶", goal: "喺距風眼 45–100 km 嘅雨帶，量到本場雨量基準 50% 或以上。",
      hint: "雷達上較暖、較亮嘅螺旋帶雨勢較大。用「外圍雨帶」定位，或沿雨帶點幾個位置，讀數夠先確認。" }
  ];
  const RAIN = [
    { id: "pier", time: 28.5, imagery: "radar", point: { x: 0, z: 0 }, range: { min: 45, max: 75 },
      title: "01 · 碼頭測站", goal: "喺距風眼 45–75 km 放測站，捕捉最強雨勢。",
      hint: "先睇距離，再比較雷達顏色同探針雨量。每輪只計一次正式落點，確認前可以任意移動。" },
    { id: "harbour", time: 35.5, imagery: "radar", point: { x: 0, z: 0 }, range: { min: 60, max: 95 },
      title: "02 · 維港測站", goal: "雨帶已經轉位：喺距風眼 60–95 km 放測站。",
      hint: "唔好照抄上一輪位置。睇清楚新快照嘅螺旋雨帶，再用雨量讀數揀落點。" },
    { id: "island", time: 41, imagery: "radar", point: { x: 0, z: 0 }, range: { min: 75, max: 110 },
      title: "03 · 離島測站", goal: "最後一輪：喺距風眼 75–110 km 搵最強雨帶。",
      hint: "外圍雨帶較窄；放大畫面或用 Shift＋方向鍵微調。滿分按呢一圈可量到嘅最強雨勢計。" }
  ];
  const POSE_KEYS = ["time", "signal", "strength", "phase", "rainTravel"];
  const referencePeaks = new Map();

  function definition(session) {
    return (session.mode === "training" ? TRAINING : RAIN)[session.round] || null;
  }

  function poseAt(time) {
    const source = cycle.at(time), pose = {};
    // Omit the life-cycle stage: a challenge is a frozen observation snapshot,
    // rather than a chapter that can advance or change strength during aiming.
    for (const key of POSE_KEYS) pose[key] = source[key];
    return pose;
  }

  function create(mode = "training") {
    if (!Object.prototype.hasOwnProperty.call(MODES, mode)) throw new RangeError("Unknown challenge mode");
    return { version: 1, mode, status: "active", round: 0, score: 0, elapsed: 0,
      remaining: mode === "rain" ? LIMIT_SECONDS : null, attempts: 0, results: [], feedback: "" };
  }

  function setup(session) {
    if (!session || ["complete", "expired"].includes(session.status)) return null;
    const task = definition(session);
    if (!task) return null;
    const pose = poseAt(task.time);
    const baseline = storm.readings(pose.strength, pose.time);
    return { pose, imagery: task.imagery, camera: "overhead", point: { ...task.point },
      id: task.id, title: task.title, goal: task.goal, hint: task.hint,
      range: task.range ? { ...task.range } : null,
      target: task.id === "wall" ? { metric: "wind", value: baseline.wind * 0.9, unit: "km/h" } :
        task.id === "band" ? { metric: "rain", value: baseline.rain * 0.5, unit: "mm/h" } : null,
      actionLabel: session.mode === "rain" ? "鎖定測站" : "確認讀數" };
  }

  function matchesPose(state, expected) {
    return Boolean(state && POSE_KEYS.every(key => Number.isFinite(state[key]) &&
      Math.abs(state[key] - expected[key]) <= 1e-7));
  }

  // Reference each round against the actual shared rain field in its allowed
  // annulus. A bounded polar scan happens once per fixed snapshot, not per RAF.
  // Slightly better between-grid picks still earn 100% rather than overflowing.
  function referenceRain(task, pose) {
    const key = task.id + ":" + task.time;
    if (referencePeaks.has(key)) return referencePeaks.get(key);
    const current = storm.readings(pose.strength, pose.time);
    let peak = 0;
    for (let step = 0; step <= 48; step++) {
      const radius = math.mix(task.range.min, task.range.max, step / 48) / field.KM_PER_UNIT;
      for (let angle = 0; angle < 360; angle++) {
        const radians = angle * Math.PI / 180;
        peak = Math.max(peak, field.sampleMetric(pose,
          { x: radius * Math.cos(radians), z: radius * Math.sin(radians) }, "rain", current));
      }
    }
    referencePeaks.set(key, peak);
    return peak;
  }

  const inAnnulus = (local, range) => local.km >= range.min - 1e-7 && local.km <= range.max + 1e-7;

  function reply(session, accepted, passed, message, extras = {}) {
    session.feedback = message;
    return { accepted, passed, points: 0, message, local: null, advanceable: false, ...extras };
  }

  function submit(session, state, point) {
    if (!session || session.status !== "active") {
      return { accepted: false, passed: false, points: 0, local: null, advanceable: false,
        code: "inactive", message: "呢輪已經結束，請先睇回饋，再去下一輪。" };
    }
    const task = definition(session), expected = task && poseAt(task.time);
    if (!task || !matchesPose(state, expected)) {
      return reply(session, false, false, "風暴設定已經改咗。先重設本關快照，再量度；分數同剩餘時間會保留。", { code: "state-changed" });
    }
    if (!field.inRange(point)) {
      return reply(session, false, false, "先開探針，喺距風眼 120 km 以內揀一個位置。", { code: "invalid-point" });
    }
    const local = field.sample(state, point);
    if (![local.wind, local.rain, local.pressure, local.km].every(Number.isFinite)) {
      return reply(session, false, false, "暫時讀唔到呢個位置，請重新放探針。", { code: "invalid-reading" });
    }
    session.attempts++;
    const baseline = storm.readings(state.strength, state.time);
    let passed = false, quality = 0, message = "", reference = null;
    if (session.mode === "rain") {
      if (!inAnnulus(local, task.range)) {
        return reply(session, true, false, "呢度距風眼 " + local.km.toFixed(1) + " km。呢輪測站要放喺 " +
          task.range.min + "–" + task.range.max + " km 範圍，再鎖定落點。", { local, code: "outside-annulus" });
      }
      reference = referenceRain(task, expected);
      quality = math.clamp(local.rain / Math.max(1e-8, reference), 0, 1);
      passed = quality >= 0.65;
      message = "測站量到 " + local.rain.toFixed(1) + " mm/h，捕捉到本圈最強雨勢約 " + Math.round(quality * 100) + "% 。" +
        (quality >= 0.9 ? "落點好準，正中雨帶核心。" : passed ? "捉到雨帶；再貼近亮色核心會更高分。" :
          "呢個位雨勢偏弱；下輪先對照雨量讀數，再揀較亮嘅雨帶。" );
    } else if (task.id === "eye") {
      passed = local.km <= 6 + 1e-7;
      quality = math.clamp(1 - local.km / 12, 0, 1);
      message = passed ? "風眼實測完成：風速 " + local.wind.toFixed(0) + " km/h、氣壓 " + local.pressure.toFixed(0) +
        " hPa。中心風較弱、氣壓最低；外圍眼壁仍然好強。" :
        "呢度距風眼 " + local.km.toFixed(1) + " km，仲未入目標範圍。向低壓盆中心移動，去到 6 km 以內。";
    } else if (task.id === "wall") {
      quality = math.clamp(local.wind / baseline.wind, 0, 1);
      passed = quality >= 0.9 - 1e-9;
      message = passed ? "眼壁實測完成：" + local.wind.toFixed(0) + " km/h，達最高風速約 " + Math.round(quality * 100) +
        "% 。最強風形成一個環，唔係風眼中心。" : "呢度風速 " + local.wind.toFixed(0) + " km/h，目標至少 " +
        (baseline.wind * 0.9).toFixed(0) + " km/h。沿住風眼外面嘅亮色環試另一個位置。";
    } else {
      const fraction = local.rain / baseline.rain;
      passed = inAnnulus(local, task.range) && fraction >= 0.5 - 1e-9;
      quality = math.clamp(fraction / 0.85, 0, 1);
      message = passed ? "雨帶實測完成：" + local.rain.toFixed(1) + " mm/h，距風眼 " + local.km.toFixed(1) +
        " km。離中心好遠，一樣可以有強降雨。" : !inAnnulus(local, task.range) ?
        "呢度距風眼 " + local.km.toFixed(1) + " km。先移到 45–100 km，再喺亮色螺旋雨帶量度。" :
        "呢度雨量 " + local.rain.toFixed(1) + " mm/h，目標至少 " + (baseline.rain * 0.5).toFixed(1) +
        " mm/h。沿住同一圈搵較亮嘅雨帶，再確認。";
    }
    if (session.mode === "training" && !passed) return reply(session, true, false, message, { local, code: "try-again" });

    const points = session.mode === "rain" ? Math.round(90 * quality + 10 * session.remaining / LIMIT_SECONDS) :
      Math.round(100 * quality);
    const result = { round: session.round, id: task.id, title: task.title, points, passed, quality,
      attempts: session.attempts, point: { x: point.x, z: point.z }, local: { ...local }, reference, message };
    session.results.push(result);
    session.score += points;
    session.status = "feedback";
    return reply(session, true, passed, message, { points, local, advanceable: true, code: "scored" });
  }

  function advance(session) {
    if (!session || session.status !== "feedback") return false;
    if (session.round + 1 >= ROUND_COUNT) {
      session.status = "complete";
    } else {
      session.round++;
      session.attempts = 0;
      session.feedback = "";
      session.status = "active";
    }
    return true;
  }

  function tick(session, seconds, active = true) {
    if (!session || session.mode !== "rain" || session.status !== "active" || !active ||
        !Number.isFinite(seconds) || seconds <= 0) return false;
    session.elapsed = Math.min(LIMIT_SECONDS, session.elapsed + seconds);
    session.remaining = Math.max(0, LIMIT_SECONDS - session.elapsed);
    if (session.remaining > 1e-9) return false;
    session.elapsed = LIMIT_SECONDS;
    session.remaining = 0;
    session.status = "expired";
    session.feedback = "時間到！已鎖定 " + session.results.length + "／" + ROUND_COUNT + " 個測站。重玩可以再練準啲。";
    return true;
  }

  function summary(session) {
    const completed = session.results.length;
    const finished = session.status === "complete" || (session.status === "feedback" && completed === ROUND_COUNT);
    const badge = !finished ? "繼續觀測" : session.score >= 260 ? "金章觀測員" : session.score >= 180 ? "銀章觀測員" : "新晉觀測員";
    return { mode: session.mode, title: MODES[session.mode].title, total: session.score, maxScore: MAX_SCORE,
      completed, rounds: ROUND_COUNT, remaining: session.remaining, elapsed: session.elapsed, badge,
      status: session.status, finished,
      description: session.status === "expired" ? "時間到；今次完成 " + completed + "／" + ROUND_COUNT + " 輪。揀好位置先確認，再試一次。" :
        finished ? session.mode === "training" ? "你已經量過風眼、眼壁同外圍雨帶。可以挑戰 60 秒追雨，或者返自由探索比較讀數。" :
          "三個測站完成。落點越接近雨帶核心、用時越少，分數就越高。" :
          "已完成 " + completed + "／" + ROUND_COUNT + " 輪。",
      results: session.results.map(record => ({ ...record, point: { ...record.point }, local: { ...record.local } })) };
  }

  const api = { MODES, LIMIT_SECONDS, ROUND_COUNT, MAX_SCORE, create, setup, submit, advance, tick, summary };
  if (common) module.exports = api;
  else (root.Isobar ||= {}).challenges = api;
})(globalThis);

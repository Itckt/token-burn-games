(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const api = factory(node ? require("./blueprint.js") : root.FoundryBlueprint, node ? require("./post.js") : root.FoundryPost,
    node ? require("./collection.js") : root.FoundryCollection);
  if (node) module.exports = api;
  else root.FoundryStreet = api;
})(globalThis, function (Blueprint, Post, Collection) {
  "use strict";
  const STORAGE_KEY = "loop-foundry-hk-v1";
  const MISSIONS = [
    {id: "market", number: "01", area: "深水埗", name: "街市第一單", layout: "hairpin", speed: 7,
      deadline: 7.5, economy: 8, cap: 11,
      story: "幫茶記送一袋熱辣辣菠蘿包，先學識順住彎道落街。",
      hint: "由 7 m/s 試起；唔係越快越好，太快會喺彎位飛走。"},
    {id: "lion", number: "02", area: "獅子山", name: "山腳接力站", layout: "relay", speed: 7,
      deadline: 10.3, economy: 5, cap: 10.5,
      story: "將凍檸茶送過迴環；借加速帶出力，再用煞車帶穩住轉彎。",
      hint: "加速帶會幫手。想攞慳力章，試吓降低起步速度。"},
    {id: "kowloon", number: "03", area: "九龍塘", name: "迴環趕堂線", layout: "switchback", speed: 10,
      deadline: 11.3, economy: 9.5, cap: 10.5,
      story: "筆記要趕喺上堂前送到。呢條線有倒轉迴環，速度差少少都影響結果。",
      hint: "先用 10 m/s 完成一轉，再每次調 0.5 m/s。跌出迴環就睇慢鏡。"},
    {id: "podium", number: "04", area: "觀塘", name: "天橋飛躍單", layout: "podium", speed: 8.5,
      deadline: 7.5, economy: 10, cap: 12,
      story: "最後一袋外賣要越過兩米空隙。搵啱力度，穩穩落返橋面。",
      hint: "8.5 m/s 可以過橋；想快啲送到，逐級加速，留意落地同煞車。"}
  ];
  const PRECISION = [
    {id: "tea", number: "A", area: "深水埗", name: "奶茶啱啱好", layout: "hairpin", speed: 7,
      target: 7.3, cap: 11, story: "師傅啱啱沖好奶茶，要你同一刻送到；早到同遲到都會扣章。",
      hint: "目標 7.30 秒。睇上次早／遲咗幾多，再微調速度；可以用 ±0.1。"},
    {id: "lemon", number: "B", area: "獅子山", name: "凍檸茶交收", layout: "relay", speed: 6,
      target: 9.9, cap: 10.5, story: "巴士到站前交收凍檸茶；加速帶同煞車帶會影響你嘅調校。",
      hint: "目標 9.90 秒。起步快啲未必全程快啲，試完用重播比較。"},
    {id: "toast", number: "C", area: "觀塘", name: "西多士飛橋", layout: "podium", speed: 9,
      target: 7.3, cap: 12, story: "西多士要喺落爐嗰刻送到，飛過天橋都要守時。",
      hint: "目標 7.30 秒。先確保過到橋，再向目標時間靠近。"}
  ];
  const fingerprint = layout => layout.height + "/" + layout.pieces.join(",");
  const starsText = stars => "★".repeat(stars) + "☆".repeat(3-stars);
  function evaluate(mode, challenge, run, launchSpeed) {
    if (!challenge || run.state !== "finished" || !Number.isFinite(run.time) || run.time < 0 ||
        !Number.isFinite(launchSpeed) || launchSpeed < 0 || launchSpeed > challenge.cap) return {stars: 0, delta: null};
    if (mode === "precision") {
      const delta = run.time - challenge.target, error = Math.abs(delta);
      return {stars: error <= 0.10 + 1e-8 ? 3 : error <= 0.25 + 1e-8 ? 2 : error <= 0.50 + 1e-8 ? 1 : 0, delta};
    }
    const onTime = run.time <= challenge.deadline + 1e-8;
    return {stars: 1 + Number(onTime) + Number(onTime && launchSpeed <= challenge.economy), delta: run.time - challenge.deadline};
  }
  function safeData(value) {
    const data = {version: 1, layout: null, backup: null, medals: {}, precision: {}, postBest: Post.readBests(value?.postBest), tutorial: false, sound: false};
    data.collectionBest = Collection.readRecords(value?.collectionBest);
    if (!value || typeof value !== "object") return data;
    if (typeof value.layout === "string") {
      try { Blueprint.decode(value.layout); data.layout = value.layout; } catch { /* Keep a usable default. */ }
    }
    if (typeof value.backup === "string") {
      try { Blueprint.decode(value.backup); data.backup = value.backup; } catch { /* A bad backup does not affect the active layout. */ }
    }
    for (const item of MISSIONS) {
      const n = value.medals?.[item.id];
      if (Number.isInteger(n) && n >= 0 && n <= 3) data.medals[item.id] = n;
    }
    for (const item of PRECISION) {
      const result = value.precision?.[item.id];
      if (result && Number.isFinite(result.error) && result.error >= 0 && result.error <= 90 &&
          Number.isInteger(result.stars) && result.stars >= 0 && result.stars <= 3) {
        data.precision[item.id] = {error: result.error, stars: result.stars};
      }
    }
    data.tutorial = value.tutorial === true;
    data.sound = value.sound === true;
    return data;
  }
  class Store {
    constructor(storage) {
      this.storage = storage;
      this.available = Boolean(storage);
      let data, raw;
      try {
        raw = storage?.getItem(STORAGE_KEY);
      } catch { this.available = false; }
      try { if (raw && raw.length <= 12000) data = JSON.parse(raw); }
      catch { /* Corrupt data must not disable an otherwise writable store. */ }
      this.data = safeData(data);
    }
    save() {
      if (!this.available) return false;
      try { this.storage.setItem(STORAGE_KEY, JSON.stringify(this.data)); return true; }
      catch { this.available = false; return false; }
    }
    layout() {
      try { return this.data.layout ? Blueprint.decode(this.data.layout) : null; }
      catch { return null; }
    }
    backupLayout() {
      try { return this.data.backup ? Blueprint.decode(this.data.backup) : null; }
      catch { return null; }
    }
    keepWorkshop(layout) {
      this.data.layout = this.data.backup = Blueprint.encode(layout);
      return this.save();
    }
    saveLayout(layout) { this.data.layout = Blueprint.encode(layout); return this.save(); }
    recordCollection(run) {
      if (!run.delivered) return false;
      const next = {bags:run.bags, time:run.ball.run.time}, old = this.data.collectionBest[run.serviceId];
      if (!Object.hasOwn(Collection.readRecords({[run.serviceId]:next}),run.serviceId)) return false;
      if (old && (next.bags < old.bags || next.bags === old.bags && next.time >= old.time)) return false;
      this.data.collectionBest[run.serviceId] = next;
      this.save();
      return true;
    }
    recordPost(id, score) {
      if (!Object.hasOwn(Post.readBests({[id]: score}),id) || score <= (this.data.postBest[id] ?? -1)) return false;
      this.data.postBest[id] = score;
      this.save();
      return true;
    }
    remember(mode, id, result) {
      if (mode === "delivery") this.data.medals[id] = Math.max(this.data.medals[id] || 0, result.stars);
      else if (Number.isFinite(result.delta)) {
        const previous = this.data.precision[id], error = Math.abs(result.delta);
        if (!previous || error < previous.error) this.data.precision[id] = {error, stars: result.stars};
      }
      this.save();
    }
  }
  class Session {
    constructor(store) { this.store = store; this.cancel(); }
    cancel() { this.mode = "free"; this.challenge = null; this.pending = null; this.result = null; this.courseKey = null; }
    unlocked(index) {
      return Number.isInteger(index) && index >= 0 && index < MISSIONS.length &&
        (index === 0 || Boolean(this.store.data.medals[MISSIONS[index-1].id]));
    }
    select(mode, id, layout) {
      const items = mode === "delivery" ? MISSIONS : mode === "precision" ? PRECISION : [];
      const index = items.findIndex(item => item.id === id);
      if (index < 0 || (mode === "delivery" && !this.unlocked(index))) return false;
      this.mode = mode;
      this.challenge = items[index];
      this.courseKey = fingerprint(layout);
      this.pending = this.result = null;
      return true;
    }
    launch(ball, speed, layout) {
      if (this.mode === "free" || !ball || this.pending || fingerprint(layout) !== this.courseKey) return false;
      this.pending = {ball, speed};
      this.result = null;
      return true;
    }
    update() {
      const entry = this.pending;
      if (!entry || entry.ball.run.state === "rolling") return null;
      this.pending = null;
      const run = entry.ball.run, judged = evaluate(this.mode, this.challenge, run, entry.speed);
      this.result = {...judged, state: run.state, time: run.time, speed: entry.speed, number: entry.ball.number};
      if (run.state === "finished") this.store.remember(this.mode, this.challenge.id, this.result);
      return this.result;
    }
    reset() { this.pending = this.result = null; }
  }
  return {STORAGE_KEY, MISSIONS, PRECISION, fingerprint, starsText, evaluate, safeData, Store, Session};
});

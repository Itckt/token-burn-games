"use strict";

// Small, replayable puzzles on top of the same cube model. No solver, clock or
// DOM lives here: the page owns an attempt and calls evaluate after each commit.
var TwistArcade = (function (cube, cross) {
  const definitions = [
    { id: "route-1", mode: "route", title: "九龍塘 · 起步", eyebrow: "01 / 學識返轉頭",
      description: "右面轉咗一格。試吓用 R′ 還原，認清順時針同逆時針。",
      setup: ["R"], target: { type: "solved" } },
    { id: "route-2", mode: "route", title: "深水埗 · 轉個彎", eyebrow: "02 / 倒轉次序",
      description: "上面、前面先後轉過。由最後一步開始倒轉做，還原六面。",
      setup: ["U", "F"], target: { type: "solved" } },
    { id: "route-3", mode: "route", title: "旺角 · 四步穿梭", eyebrow: "03 / 記住一小段",
      description: "拆解 R U R′ U′ 呢四步。留意返轉頭時，次序同方向都要倒轉。",
      setup: ["R", "U", "R'", "U'"], target: { type: "solved" } },
    { id: "route-4", mode: "route", title: "油麻地 · 十字路口", eyebrow: "04 / 只照顧四條邊",
      description: "砌好 U 面十字：四條邊嘅兩隻色，都要對準各自中心。其他角塊可以未還原。",
      setup: ["F", "R", "U", "L"], target: { type: "cross", face: "U" },
      reference: ["U'", "R'", "F'"] },
    { id: "route-5", mode: "route", title: "尖沙咀 · 海旁接駁", eyebrow: "05 / 換個方向睇",
      description: "今次砌 D 面十字。轉吓視角，或者睇六面圖，幫下面四條邊返屋企。",
      setup: ["R", "F", "L'", "D", "B", "U"], target: { type: "cross", face: "D" },
      reference: ["U'", "D'", "L", "F'", "R'"] },
    { id: "route-6", mode: "route", title: "中環 · 全城接通", eyebrow: "06 / 最後一站",
      description: "由五步打亂開始，靠自己還原六面。唔趕時間，試吓用更少步完成。",
      setup: ["R", "U2", "F'", "L", "D"], target: { type: "solved" } },
    { id: "pattern-1", mode: "pattern", title: "叮叮 · 雙線", eyebrow: "01 / 半轉試色",
      description: "由完成嘅方塊開始，砌出右邊目標圖。試用半轉，留意上下色帶點樣交換。",
      setup: [], target: { type: "pattern", moves: ["R2"] } },
    { id: "pattern-2", mode: "pattern", title: "花磚 · 棋盤", eyebrow: "02 / 六面拼色",
      description: "將經典棋盤色格砌出嚟。六面都要同目標圖一致，半轉一次只計一步。",
      setup: [], target: { type: "pattern", moves: ["R2", "L2", "U2", "D2", "F2", "B2"] } },
    { id: "pattern-3", mode: "pattern", title: "維港 · 雙翼", eyebrow: "03 / 左右呼應",
      description: "試砌呢個左右呼應嘅自訂色格：先郁右邊，再用左邊接住，逐面對照目標。",
      setup: [], target: { type: "pattern", moves: ["R", "U2", "R'", "L'", "U2", "L"] } }
  ];

  function freezeLevel(definition) {
    const target = { ...definition.target };
    if (target.moves) target.moves = Object.freeze(target.moves.slice());
    const reference = definition.reference || (target.type === "pattern" ? target.moves : cube.inverseSequence(definition.setup));
    // This is a reproducible reference route, not a claim of a shortest solve.
    const route = Object.freeze(cube.simplify(reference));
    return Object.freeze({ ...definition, setup: Object.freeze(definition.setup.slice()),
      target: Object.freeze(target), reference: route, par: route.length });
  }
  const ALL_LEVELS = Object.freeze(definitions.map(freezeLevel));
  const LEVELS = Object.freeze({
    route: Object.freeze(ALL_LEVELS.filter(level => level.mode === "route")),
    pattern: Object.freeze(ALL_LEVELS.filter(level => level.mode === "pattern"))
  });
  const byId = new Map(ALL_LEVELS.map(level => [level.id, level]));
  const PREFIX = "twistlab.arcade.v1.";
  const targets = new Map(ALL_LEVELS.filter(level => level.target.type !== "cross").map(level =>
    [level.id, cube.facelets(cube.apply(cube.create(), level.target.moves || []))]));

  function getLevel(id) {
    const level = byId.get(id);
    if (!level) throw new RangeError("Unknown arcade level.");
    return level;
  }
  const resolve = level => getLevel(typeof level === "string" ? level : level?.id);

  function targetFacelets(level) {
    const target = targets.get(resolve(level).id);
    return target ? Object.fromEntries(cube.FACES.map(face => [face, target[face].slice()])) : null;
  }

  function evaluate(pieces, level) {
    const selected = resolve(level);
    if (selected.target.type === "cross") {
      const matched = cross.inspect(pieces, selected.target.face).aligned;
      return { won: matched === 4, matched, total: 4 };
    }
    const actual = cube.facelets(pieces), target = targets.get(selected.id);
    let matched = 0;
    for (const face of cube.FACES) for (let i = 0; i < 9; i++) {
      if (actual[face][i] === target[face][i]) matched++;
    }
    return { won: matched === 54, matched, total: 54 };
  }

  function hint(pieces, level, history) {
    const selected = resolve(level);
    if (evaluate(pieces, selected).won) return [];
    if (selected.target.type === "cross") return cross.route(pieces, selected.target.face);
    if (!Array.isArray(history)) throw new TypeError("Hints need the full move history from solved.");
    // Reversing known history is immediate and also works when file origins
    // forbid workers. A stale history must never produce a misleading hint.
    const route = cube.simplify(cube.inverseSequence(history).concat(selected.target.moves || []));
    if (!evaluate(cube.apply(cube.clone(pieces), route), selected).won) {
      throw new RangeError("The move history does not describe this cube.");
    }
    return route;
  }

  function validTurns(turns) { return Number.isSafeInteger(turns) && turns > 0; }
  function stars(level, turns, hints = 0) {
    const selected = resolve(level), used = typeof hints === "boolean" ? Number(hints) : hints;
    if (!validTurns(turns) || !Number.isSafeInteger(used) || used < 0) throw new RangeError("Invalid completed attempt.");
    return used ? 1 : turns <= selected.par ? 3 : turns <= selected.par + 2 ? 2 : 1;
  }

  function validRecord(level, record) {
    return !!record && Number.isInteger(record.stars) && record.stars >= 1 && record.stars <= 3 &&
      validTurns(record.turns) && (record.stars === 1 || record.turns <= level.par + (record.stars === 2 ? 2 : 0));
  }
  function better(a, b) {
    return !b || a.stars > b.stars || (a.stars === b.stars && a.turns < b.turns);
  }

  class Progress {
    constructor(storage) {
      this.storage = storage;
      this.memory = new Map();
      this.unsaved = new Set();
      this.restricted = !storage;
      this.sync();
    }
    get memoryOnly() { return !this.storage || this.restricted || this.unsaved.size > 0; }
    read(level) {
      if (!this.storage) return;
      let raw;
      try {
        raw = this.storage.getItem(PREFIX + level.id);
        this.restricted = false;
      } catch { this.restricted = true; return; }
      try {
        const saved = JSON.parse(raw || "null");
        if (validRecord(level, saved) && better(saved, this.memory.get(level.id))) {
          this.memory.set(level.id, { stars: saved.stars, turns: saved.turns });
        }
      } catch { /* A damaged record cannot replace a valid in-memory best. */ }
    }
    sync(changedKey = null) {
      const changed = [];
      for (const level of ALL_LEVELS) {
        if (changedKey !== null && changedKey !== PREFIX + level.id) continue;
        const before = this.memory.get(level.id);
        this.read(level);
        if (before !== this.memory.get(level.id)) changed.push(level.id);
      }
      return changed;
    }
    get(id) {
      const level = resolve(id);
      this.read(level);
      const record = this.memory.get(level.id);
      return record ? { ...record } : null;
    }
    record(id, earnedStars, turns) {
      const level = resolve(id), attempt = { stars: earnedStars, turns };
      if (!validRecord(level, attempt)) throw new RangeError("Invalid arcade result.");
      const previous = this.get(level.id);
      const record = better(attempt, previous) ? attempt : previous;
      this.memory.set(level.id, record);
      if (!this.storage) this.unsaved.add(level.id);
      else {
        try {
          this.storage.setItem(PREFIX + level.id, JSON.stringify(record));
          this.unsaved.delete(level.id);
          this.restricted = false;
        } catch {
          this.unsaved.add(level.id);
          this.restricted = true;
        }
      }
      return { ...record };
    }
  }

  return { LEVELS, ALL_LEVELS, getLevel, targetFacelets, evaluate, hint, stars, Progress };
})(typeof module !== "undefined" && module.exports ? require("./cube.js") : TwistCube,
   typeof module !== "undefined" && module.exports ? require("./cross.js") : TwistCross);

if (typeof module !== "undefined" && module.exports) module.exports = TwistArcade;

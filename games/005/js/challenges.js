(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./meshes.js'), require('./packing.js'));
  } else root.CupChallenges = factory(root.CupMeshes, root.CupPacking);
})(globalThis, function (G, P) {
  'use strict';

  // These briefs use the same dry specimen and circular cup as the bench.
  // They describe empty space, not the amount of soup needed to cook noodles.
  const orders = Object.freeze([
    Object.freeze({
      id:'kowloon-tong', location:'九龍塘', customer:'趕堂同學', title:'趕堂都要留啲位',
      brief:'底部預留至少 70 mL 空位，麵餅上面要有至少 40 mm 空間。',
      hint:'先用原裝杯壁。麵餅加大會坐高啲：下面多啲位，上面就少啲位。試吓由 82 mm 慢慢加。',
      minPocketML:70, minHeadroomMM:40
    }),
    Object.freeze({
      id:'mong-kok', location:'旺角', customer:'夜更店員', title:'收工嗰杯要啱啱好',
      brief:'今單底部要至少 120 mL 空位，上面仍然要留至少 30 mm。',
      hint:'上一單嘅小麵餅未必夠底部容量。保持杯壁斜度，再睇住兩個讀數一齊調；唔係越大越好。',
      minPocketML:120, minHeadroomMM:30
    }),
    Object.freeze({
      id:'tsuen-wan', location:'荃灣', customer:'收工街坊', title:'尾班車前最後一單',
      brief:'底部至少 180 mL，上面至少 20 mm。兩邊都要過關先交得貨。',
      hint:'原裝杯壁可以做到。90 mm 嘅底部差少少，92 mm 又留唔夠頂部空間；兩者之間仲有一個尺寸。',
      minPocketML:180, minHeadroomMM:20
    })
  ]);

  function evaluateOrder(profile, order, diameter = P.defaultDiameter, taper = 1) {
    if (!order || !Number.isFinite(order.minPocketML) || !Number.isFinite(order.minHeadroomMM) ||
        order.minPocketML < 0 || order.minHeadroomMM < 0) {
      throw new TypeError('An order needs finite, non-negative pocket and headroom targets');
    }
    const fit = P.fit(profile, diameter, taper);
    const metrics = {
      pocketML:P.volumeBelow(fit.bottom, fit.taper),
      headroomMM:(G.HEIGHT - fit.top) * P.mmPerUnit,
      gapMM:fit.gapMM
    };
    function check(key, label, target, unit) {
      const actual = metrics[key], pass = actual >= target;
      const deficit = Math.max(0,target-actual);
      const deficitLabel = deficit > 0 && deficit < 0.1 ? '少於 0.1' : deficit.toFixed(1);
      const reason = pass ? label+' '+actual.toFixed(1)+' '+unit+'，達標！' :
        label+' '+actual.toFixed(1)+' '+unit+'，仲差 '+deficitLabel+' '+unit+'。';
      return {key, label, actual, target, unit, pass, deficit, deficitLabel, reason};
    }
    const checks = [
      check('pocketML','底部空位',order.minPocketML,'mL'),
      check('headroomMM','頂部空間',order.minHeadroomMM,'mm')
    ];
    // Compare unrounded measurements; display precision must not award a pass.
    return {fit, metrics, checks, pass:checks.every(item => item.pass)};
  }

  const routes = Object.freeze([
    Object.freeze({id:'kowloon-tong', location:'九龍塘', title:'校園門口', detail:'過第一個減速壆，先試清楚手勢。'}),
    Object.freeze({id:'prince-edward', location:'太子', title:'街角轉彎', detail:'睇住光點，入到中間綠色範圍就接。'}),
    Object.freeze({id:'mong-kok', location:'旺角', title:'鬧市急停', detail:'唔使狂撳，每段路只計第一次接杯。'}),
    Object.freeze({id:'sham-shui-po', location:'深水埗', title:'舊街石級', detail:'連續接穩有加分；失手就會斷連擊。'}),
    Object.freeze({id:'tsuen-wan', location:'荃灣', title:'街坊門前', detail:'最後一段，穩穩陣陣送到埗。'})
  ]);
  const timing = Object.freeze({
    durationMS:3000, perfectStart:0.43, perfectEnd:0.57,
    goodStart:0.32, goodEnd:0.68, startingHearts:3, maxComboBonus:40
  });

  // One complete trip across the meter and back. Do not wrap elapsed time:
  // a long frame past the deadline is a miss, not an extra chance next lap.
  function phaseAt(elapsedMS, durationMS = timing.durationMS) {
    const duration = Number.isFinite(durationMS) && durationMS > 0 ? durationMS : timing.durationMS;
    const elapsed = Number.isFinite(elapsedMS) ? Math.max(0, elapsedMS) : elapsedMS === Infinity ? duration : 0;
    const progress = Math.min(1, elapsed / duration);
    return {progress, position:progress <= 0.5 ? progress * 2 : (1-progress) * 2, expired:elapsed >= duration};
  }

  // Bounds are compared directly so both displayed endpoints are inclusive,
  // even when subtracting 0.5 would introduce a binary rounding error.
  function judgeTiming(position) {
    const valid = Number.isFinite(position) && position >= 0 && position <= 1;
    const error = valid ? Math.abs(position-0.5) : null;
    if (valid && position >= timing.perfectStart && position <= timing.perfectEnd) {
      return {grade:'perfect', points:100, label:'完美接穩！', error};
    }
    if (valid && position >= timing.goodStart && position <= timing.goodEnd) {
      return {grade:'good', points:60, label:'接得住！', error};
    }
    return {grade:'miss', points:0, label:'今次甩手！', error};
  }

  function createRun() {
    return Object.freeze({
      score:0, combo:0, bestCombo:0, hearts:timing.startingHearts, resolved:0,
      perfects:0, goods:0, misses:0, history:Object.freeze([]), finished:false, won:false
    });
  }

  // A bump index makes settlement idempotent: key repeat and a simultaneous
  // pointer/keyboard hit must never score the same road section twice.
  // Hearts and timing are arcade rules, not a prediction of real cup damage.
  function updateRun(run, judgement, bumpIndex = run.resolved) {
    if (run.finished || bumpIndex !== run.resolved) return run;
    const grade = judgement?.grade === 'perfect' ? 'perfect' : judgement?.grade === 'good' ? 'good' : 'miss';
    const success = grade !== 'miss', combo = success ? run.combo + 1 : 0;
    const basePoints = grade === 'perfect' ? 100 : grade === 'good' ? 60 : 0;
    const bonus = success ? Math.min(timing.maxComboBonus, (combo-1) * 10) : 0;
    const points = basePoints + bonus;
    const hearts = Math.max(0, run.hearts - (success ? 0 : 1));
    const resolved = run.resolved + 1;
    const finished = hearts === 0 || resolved >= routes.length;
    const result = Object.freeze({bumpIndex, grade, basePoints, bonus, points, combo, hearts});
    return Object.freeze({
      score:run.score + points, combo, bestCombo:Math.max(run.bestCombo, combo), hearts, resolved,
      perfects:run.perfects + (grade === 'perfect' ? 1 : 0),
      goods:run.goods + (grade === 'good' ? 1 : 0),
      misses:run.misses + (grade === 'miss' ? 1 : 0),
      history:Object.freeze([...run.history, result]), finished,
      won:finished && hearts > 0 && resolved === routes.length
    });
  }

  return {orders, evaluateOrder, routes, timing, phaseAt, judgeTiming, createRun, updateRun};
});

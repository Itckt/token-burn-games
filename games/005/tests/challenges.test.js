'use strict';
const {before,test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const G = require('../js/meshes.js');
const P = require('../js/packing.js');
const C = require('../js/challenges.js');
let profile;
before(() => { profile = P.measure(G.noodles()); });

test('each order has real solutions on the shipped slider grid, including a narrowing final brief', () => {
  const expected = [[83,84,85],[86,87,88],[91]];
  C.orders.forEach((order,index) => {
    const originalCup = [], allSolutions = [];
    for (let percent=0; percent<=100; percent+=5) {
      for (let diameter=72; diameter<=94; diameter++) {
        const result = C.evaluateOrder(profile,order,diameter,percent/100);
        assert.equal(result.pass,result.metrics.pocketML >= order.minPocketML && result.metrics.headroomMM >= order.minHeadroomMM);
        if (result.pass) {
          allSolutions.push([diameter,percent]);
          if (percent===100) originalCup.push(diameter);
        }
      }
    }
    assert.ok(allSolutions.length > 0,order.id+' must be solvable');
    assert.deepEqual(originalCup,expected[index]);
    assert.equal(C.evaluateOrder(profile,order,94,0).pass,false,'a straight wall leaves no lower pocket');
  });
  assert.equal(Object.isFrozen(C.orders),true);
  assert.ok(C.orders.every(Object.isFrozen));
});

test('order feedback identifies the failed constraint, and rounded displays cannot pass a failing fit', () => {
  const small = C.evaluateOrder(profile,C.orders[0],82,1);
  assert.equal(small.pass,false);
  assert.deepEqual(small.checks.map(c=>c.pass),[false,true]);
  assert.ok(small.checks[0].reason.includes('仲差'));
  const large = C.evaluateOrder(profile,C.orders[0],86,1);
  assert.deepEqual(large.checks.map(c=>c.pass),[true,false]);
  const fit = C.evaluateOrder(profile,C.orders[0],84,1);
  const justTooMuch = {minPocketML:fit.metrics.pocketML + 0.001,minHeadroomMM:0};
  const nearMiss=C.evaluateOrder(profile,justTooMuch,84,1);
  assert.equal(nearMiss.pass,false);
  assert.equal(nearMiss.checks[0].deficitLabel,'少於 0.1');
  assert.match(nearMiss.checks[0].reason,/仲差 少於 0\.1 mL/);
  assert.equal(C.evaluateOrder(profile,{minPocketML:fit.metrics.pocketML,minHeadroomMM:fit.metrics.headroomMM},84,1).pass,true);
  assert.throws(()=>C.evaluateOrder(profile,null),TypeError);
  assert.throws(()=>C.evaluateOrder(profile,{minPocketML:NaN,minHeadroomMM:20}),TypeError);
});

test('one timing lap reaches both target windows and expires without wrapping on a long frame', () => {
  for (const [elapsed,position] of [[0,0],[750,0.5],[1500,1],[2250,0.5],[3000,0]]) {
    const phase = C.phaseAt(elapsed);
    assert.equal(phase.position,position);
    assert.equal(phase.expired,elapsed>=3000);
  }
  assert.deepEqual(C.phaseAt(150000),{progress:1,position:0,expired:true});
  assert.deepEqual(C.phaseAt(Infinity),{progress:1,position:0,expired:true});
  assert.deepEqual(C.phaseAt(-500),{progress:0,position:0,expired:false});
  assert.deepEqual(C.phaseAt(NaN),C.phaseAt(0));
  assert.deepEqual(C.phaseAt(750,0),C.phaseAt(750));
  assert.equal(C.phaseAt(500,2000).position,0.5);
});

test('perfect and good timing boundaries are inclusive on both sides; invalid positions miss', () => {
  for (const value of [0.43,0.5,0.57]) {
    assert.equal(C.judgeTiming(value).grade,'perfect');
    assert.equal(C.judgeTiming(value).points,100);
  }
  for (const value of [0.32,0.43-1e-12,0.57+1e-12,0.68]) {
    assert.equal(C.judgeTiming(value).grade,'good',String(value));
    assert.equal(C.judgeTiming(value).points,60);
  }
  for (const value of [0,0.32-1e-12,0.68+1e-12,1,-0.1,1.1,NaN,Infinity,undefined]) {
    assert.equal(C.judgeTiming(value).grade,'miss',String(value));
    assert.equal(C.judgeTiming(value).points,0);
  }
});

test('five perfect catches finish at 600 points without mutating previous runs or their history', () => {
  const initial = C.createRun();
  let run = initial;
  for (let i=0;i<C.routes.length;i++) {
    const previous = run;
    run = C.updateRun(previous,C.judgeTiming(0.5),i);
    assert.notEqual(run,previous);
    assert.equal(previous.resolved,i);
    assert.equal(previous.history.length,i);
    assert.equal(run.history[i].points,100 + i*10);
  }
  assert.equal(run.score,600);
  assert.equal(run.bestCombo,5);
  assert.equal(run.hearts,3);
  assert.equal(run.perfects,5);
  assert.equal(run.won,true);
  assert.equal(run.finished,true);
  assert.equal(initial.score,0);
  assert.equal(initial.history.length,0);
  assert.ok(Object.isFrozen(run) && Object.isFrozen(run.history) && run.history.every(Object.isFrozen));
  assert.equal(C.updateRun(run,C.judgeTiming(0.5)),run);
});

test('misses remove a heart and reset the combo; a new streak starts from its base score', () => {
  let run = C.createRun();
  for (const position of [0.5,0.35,0,0.65,0.5]) run=C.updateRun(run,C.judgeTiming(position));
  assert.deepEqual(run.history.map(h=>h.points),[100,70,0,60,110]);
  assert.equal(run.score,340);
  assert.equal(run.hearts,2);
  assert.equal(run.bestCombo,2);
  assert.equal(run.perfects,2);
  assert.equal(run.goods,2);
  assert.equal(run.misses,1);
  assert.ok(run.won && run.finished);
});

test('a bump settles once even with repeated input, and the third miss ends a run early', () => {
  const one = C.updateRun(C.createRun(),C.judgeTiming(0.5),0);
  assert.equal(C.updateRun(one,C.judgeTiming(0.5),0),one);
  assert.equal(C.updateRun(one,C.judgeTiming(0.5),2),one);
  let failed = C.createRun();
  for (let i=0;i<3;i++) failed=C.updateRun(failed,C.judgeTiming(NaN),i);
  assert.equal(failed.hearts,0);
  assert.equal(failed.resolved,3);
  assert.equal(failed.finished,true);
  assert.equal(failed.won,false);
  assert.equal(C.updateRun(failed,C.judgeTiming(0.5)),failed);
  assert.equal(C.updateRun(C.createRun(),{grade:'perfect',points:999999}).score,100);
});

test('the same rules load as a local browser script without DOM, network, packages or timers', () => {
  const context = vm.createContext({CupMeshes:G,CupPacking:P});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/challenges.js'),'utf8'),context);
  assert.equal(context.CupChallenges.judgeTiming(0.5).grade,'perfect');
  assert.equal(context.CupChallenges.evaluateOrder(profile,context.CupChallenges.orders[2],91,1).pass,true);
});

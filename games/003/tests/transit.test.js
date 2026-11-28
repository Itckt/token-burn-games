'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../js/battle');
const T = require('../js/transit');
const R = require('../js/replay');
const Shelf = require('../js/shelf');
const Drills = require('../js/drills');

function field(mode = 'standard') {
  const s = B.create({mode, ai:false, opening:false});
  s.phase = 'playing';
  s.units = [];
  s.towers.forEach(tower => { tower.cooldown = 999; });
  return s;
}
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, actual + ' differs from ' + expected);
function stay(unit) { unit.snaredUntil = 999; unit.cooldown = 999; return unit; }
function bolt(s, target, damage, kind = 'pulse') {
  s.shots.push({id:s.nextId++, team:1-target.team, lane:target.lane, type:kind, targetId:target.id,
    x:target.x + 1, z:target.z, y:1, tx:target.x, tz:target.z, ty:.7, age:0, duration:B.STEP, damage});
}

test('footbridge preview selects one nearest free machine with deterministic ties and excludes carriers', () => {
  const s = field();
  const older = B.spawn(s,0,0,'ram',-.4), newer = B.spawn(s,0,0,'wasp',.4);
  B.spawn(s,0,0,'ram',.8);
  B.spawn(s,1,0,'ram',0);
  B.spawn(s,0,1,'ram',0);
  B.spawn(s,0,0,'ram',T.REACH+.0001);
  B.spawn(s,0,0,'strider',0).hp = 0;
  stay(B.spawn(s,0,0,'strider',.1));
  B.spawn(s,0,0,'carrier',0);
  s.units.reverse();
  const before = JSON.stringify(s);
  assert.equal(T.candidate(s,0,0),older);
  assert.equal(JSON.stringify(s),before, 'preview must be read only');
  older.snaredUntil = 1;
  assert.equal(T.candidate(s,0,0),newer);
  for (const bad of [-1,2,'0',null,false]) {
    assert.equal(T.candidate(s,bad,0),null);
    assert.equal(T.candidate(s,0,bad),null);
  }
  s.units = s.units.filter(unit => unit.cardId === 'carrier');
  assert.equal(T.candidate(s,0,0),null);
});

test('invalid, paused, poor, empty and recharging transfers never spend energy or mutate the state', () => {
  const s = field();
  B.spawn(s,0,0,'ram',0);
  function reject(team, lane) {
    const before = JSON.stringify(s);
    assert.equal(B.transfer(s,team,lane).ok,false);
    assert.equal(JSON.stringify(s),before);
  }
  for (const bad of [-1,2,'0',null,false]) { reject(bad,0); reject(0,bad); }
  for (const phase of ['ready','paused','ended']) { s.phase = phase; reject(0,0); }
  s.phase = 'playing';
  s.energy[0] = T.COST - .01;
  reject(0,0);
  s.energy[0] = 7;
  reject(0,1);
  assert.ok(B.transfer(s,0,0).ok);
  reject(0,1);
  reject(0,0);
});

test('a transfer carries HP, cargo, attacks and screen recharge, moves only one twin and shares one 12s cooldown', () => {
  for (const team of [0,1]) for (const lane of [0,1]) {
    const s = field('salvage'), unit = B.spawn(s,team,lane,'skiff',-.5,.22);
    Object.assign(unit,{hp:74,cargo:2,cooldown:.79,screenReadyAt:9,walk:3.2});
    B.spawn(s,team,lane,'splitpin',.9,-.2);
    const unitsBefore = s.units.length;
    const result = B.transfer(s,team,lane);
    assert.ok(result.ok);
    assert.equal(result.unit,unit);
    assert.equal(unit.lane,1-lane);
    close(unit.z,B.LANES[1-lane]+.22);
    assert.equal(unit.prevZ,unit.z);
    assert.equal(unit.x,unit.prevX);
    assert.deepEqual([unit.hp,unit.cargo,unit.cooldown,unit.screenReadyAt,unit.walk],[74,2,.79,9,3.2]);
    assert.equal(s.units.length,unitsBefore);
    assert.equal(s.units.filter(u => u.lane === lane).length,1);
    assert.equal(s.energy[team],7-T.COST);
    assert.equal(s.transit.readyAt[team],T.RECHARGE);
    assert.equal(s.transit.moved[team],1);
    assert.equal(s.effects.filter(effect => effect.kind === 'transfer').length,2);
    assert.equal(s.log[0].kind,'transfer');
    B.pause(s);
    const frozen = JSON.stringify(s);
    B.tick(s,20);
    assert.equal(JSON.stringify(s),frozen);
    B.pause(s);
    s.units = [];
    B.tick(s,T.RECHARGE-B.STEP);
    B.spawn(s,team,lane,'ram',0);
    assert.equal(B.transfer(s,team,lane).ok,false);
    B.tick(s);
    assert.equal(B.transfer(s,team,lane).ok,true);
  }
  const s = field(), pair = [B.spawn(s,0,0,'splitpin',0,-.36),B.spawn(s,0,0,'splitpin',0,.36)];
  B.transfer(s,0,0);
  assert.deepEqual(pair.map(unit => unit.lane),[1,0]);
});

test('a shell already in flight follows a transferred target and can be screened on its new lane', () => {
  const s = field(), victim = B.spawn(s,0,0,'ram',0), screen = B.spawn(s,0,1,'skiff',.2);
  const unrelated = B.spawn(s,1,0,'ram',1.9);
  bolt(s,victim,46,'shell');
  const homing = s.shots[0];
  bolt(s,unrelated,13);
  const outgoing = s.shots[1];
  assert.ok(B.transfer(s,0,0).ok);
  assert.equal(homing.lane,1);
  assert.equal(homing.tz,victim.z);
  assert.equal(outgoing.lane,0);
  B.tick(s);
  assert.equal(victim.hp,victim.maxHp);
  assert.equal(screen.hp,screen.maxHp);
  assert.equal(s.intercepted[0],1);
  assert.equal(unrelated.hp,unrelated.maxHp-13);
});

test('Greenlight Rush waits for deployment, has mirrored patrols and changes lanes after a three-second warning', () => {
  const initial = B.create({mode:'rush'}), frozen = JSON.stringify(initial);
  assert.equal(initial.duration,90);
  assert.equal(initial.cache.phase,'done');
  for (const unit of initial.units.filter(unit => unit.team === 0)) {
    assert.ok(initial.units.some(other => other.team === 1 && other.lane === unit.lane &&
      other.cardId === unit.cardId && other.x === -unit.x));
  }
  B.tick(initial,20);
  assert.equal(JSON.stringify(initial),frozen);
  const s = field('rush');
  assert.equal(T.activeLane(s),null);
  B.tick(s,3-B.STEP);
  assert.equal(T.activeLane(s),null);
  B.tick(s);
  assert.equal(T.activeLane(s),0);
  assert.equal(s.objective.phase,'open');
  assert.match(Drills.readout(s).text,/Lane A GREEN/);
  B.tick(s,11);
  close(s.age,14);
  assert.equal(T.activeLane(s),null);
  assert.equal(s.objective.lane,1);
  assert.equal(s.objective.opensAt,17);
  assert.match(Drills.readout(s).text,/Lane B opens in 3s/);
  B.tick(s,3);
  assert.equal(T.activeLane(s),1);
});

test('an uncontested two-second green hold awards one point and one energy, then remains lit without repeat rewards', () => {
  const s = field('rush');
  s.age = 3; s.time = 87;
  s.energy[0] = 7;
  stay(B.spawn(s,0,0,'ram',0));
  B.tick(s,2-B.STEP);
  assert.deepEqual(s.objective.score,[0,0]);
  B.tick(s);
  assert.deepEqual(s.objective.score,[1,0]);
  close(s.energy[0],7+2*B.ENERGY_RATE+1);
  assert.deepEqual(s.captures,[0,0]);
  assert.equal(s.objective.phase,'claimed');
  assert.equal(s.objective.claimedBy,0);
  assert.equal(T.activeLane(s),0);
  assert.equal(s.log[0].kind,'greenlight');
  B.tick(s,6);
  assert.deepEqual(s.objective.score,[1,0]);
  assert.equal(s.log.filter(entry => entry.kind === 'greenlight').length,1);
});

test('green capture resets when contested or empty, and guard or snare cannot make an enemy disappear from the center', () => {
  const s = field('rush');
  s.age = 3; s.time = 87;
  const ally = stay(B.spawn(s,0,0,'ram',0));
  B.tick(s,1);
  close(s.objective.held,1);
  const foe = stay(B.spawn(s,1,0,'ram',.1));
  B.guard(s,0,0);
  B.tick(s,.1);
  assert.equal(s.objective.contested,true);
  assert.equal(s.objective.held,0);
  assert.equal(s.objective.holder,null);
  s.units = [];
  B.tick(s,.1);
  assert.equal(s.objective.contested,false);
  assert.equal(s.objective.held,0);
  s.units = [ally];
  B.tick(s,1.9);
  assert.deepEqual(s.objective.score,[0,0]);
  s.units = [foe];
  B.tick(s,.1);
  close(s.objective.held,.1);
  assert.equal(s.objective.holder,1);
  B.tick(s,1.9);
  assert.deepEqual(s.objective.score,[0,1]);
});

test('only a green lane gains 30 percent walking speed, while warning periods and snares preserve ordinary movement rules', () => {
  const s = field('rush');
  s.age = 3; s.time = 87;
  const green = B.spawn(s,0,0,'ram',-3), red = B.spawn(s,0,1,'ram',-3);
  B.tick(s);
  close(green.x+3,B.CARD.ram.speed*B.STEP*T.BOOST);
  close(red.x+3,B.CARD.ram.speed*B.STEP);
  const held = green.x;
  green.snaredUntil = s.age+1;
  B.tick(s);
  assert.equal(green.x,held);
  const warning = field('rush'), traveler = B.spawn(warning,0,0,'ram',-3);
  B.tick(warning);
  close(traveler.x+3,B.CARD.ram.speed*B.STEP);
});

test('the final green tick counts surviving holders, resolves lethal damage first and draws equal scores regardless of relays', () => {
  for (const lethal of [false,true]) {
    const s = field('rush');
    s.age = 90-B.STEP; s.time = B.STEP;
    Object.assign(s.objective,{cycle:6,lane:0,phase:'open',opensAt:87,closesAt:90,
      score:[1,1],holder:0,held:2-B.STEP});
    s.towers.filter(tower => tower.team === 0).forEach(tower => { tower.hp = 0; });
    const holder = stay(B.spawn(s,0,0,'ram',0));
    if (lethal) bolt(s,holder,999);
    B.tick(s,10);
    assert.equal(s.phase,'ended');
    assert.equal(s.age,90);
    assert.equal(s.time,0);
    assert.equal(s.objective.phase,'done');
    assert.deepEqual(s.objective.score,lethal ? [1,1] : [2,1]);
    assert.equal(s.winner,lethal ? null : 0);
    assert.equal(s.reason,'Greenlight time limit');
  }
  const s = field('rush');
  s.age = 4.99; s.time = s.duration-s.age;
  Object.assign(s.objective,{score:[2,1],phase:'open',holder:0,held:1.99});
  stay(B.spawn(s,0,0,'ram',0));
  B.tick(s);
  assert.equal(s.phase,'ended');
  assert.equal(s.winner,0);
  assert.equal(s.reason,'Greenlight links complete');
});

test('Vanta transfers only with a tactical reason and pays the same energy and shared cooldown', () => {
  const s = field('rush');
  s.ai = true; s.aiIn = 0;
  const unit = B.spawn(s,1,1,'ram',.4);
  s.energy[1] = 3;
  assert.equal(T.aiTransferLane(s),1);
  B.tick(s);
  assert.equal(unit.lane,0);
  assert.equal(s.transit.moved[1],1);
  close(s.transit.readyAt[1],s.age+T.RECHARGE);
  close(s.energy[1],B.ENERGY_RATE*B.STEP);
  assert.equal(T.aiTransferLane(s),null);
  const quiet = field();
  B.spawn(quiet,1,0,'ram',.2);
  assert.equal(T.aiTransferLane(quiet),null);
  B.spawn(quiet,0,1,'ram',3);
  B.spawn(quiet,0,1,'strider',4);
  assert.equal(T.aiTransferLane(quiet),0);
  quiet.energy[1] = 2.99;
  assert.equal(T.aiTransferLane(quiet),null);
});

test('rush transfers, scoring and AI replay tick-for-tick, branch independently and serialize with new rules only', () => {
  const tape = new R.Recording({mode:'rush',seed:615});
  assert.ok(tape.order('deploy',0,'ram').ok);
  while (tape.match.phase === 'playing') {
    if (tape.length % 30 === 0) {
      for (const lane of [0,1]) if (!T.canTransfer(tape.match,0,lane)) { tape.order('transfer',lane); break; }
    }
    if (tape.length % 75 === 0) {
      const lane = tape.match.objective.lane;
      const card = ['strider','wasp','ram'].find(id => !B.canDeploy(tape.match,0,lane,id));
      if (card) tape.order('deploy',lane,card);
      tape.order('guard',lane);
    }
    tape.advance();
  }
  assert.ok(tape.orders.some(order => order.kind === 'transfer'));
  assert.ok(tape.moments.some(moment => moment.kind === 'transfer'));
  assert.ok(tape.moments.some(moment => moment.kind === 'greenlight'));
  const replay = new R.Playback(tape);
  while (!replay.atEnd) replay.advance();
  assert.equal(JSON.stringify(replay.match),JSON.stringify(tape.match));
  const move = tape.orders.find(order => order.kind === 'transfer');
  replay.seek(move.step);
  const branch = replay.takeOver();
  assert.ok(branch);
  assert.notEqual(branch.match.transit,replay.match.transit);
  assert.notEqual(branch.match.objective,replay.match.objective);
  const unchanged = JSON.stringify(replay.match);
  branch.advance();
  assert.equal(JSON.stringify(replay.match),unchanged);
  const entry = Shelf.pack(tape);
  assert.equal(entry.version,2);
  assert.equal(Shelf.KEY,'rift-relay.shelf.v2');
  const rebuilt = Shelf.rebuild(entry);
  assert.ok(rebuilt);
  assert.equal(JSON.stringify(rebuilt.match),JSON.stringify(tape.match));
  assert.equal(Shelf.rebuild({...entry,version:1}),null);
  assert.equal(Shelf.rebuild({...entry,orders:[...entry.orders,{step:entry.ticks,kind:'transfer',lane:0}]}),null);
});

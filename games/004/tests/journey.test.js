'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const Journey = require('../js/journey.js');
const Flight = require('../js/flight.js');
const City = require('../js/city.js');
const Math3 = require('../js/math.js');
const Weather = require('../js/weather.js');

const city = City.generateCity(852);
function snapshot(subject, options = {}) {
  const flight = Flight.createFlight(true);
  Flight.chooseRoute(flight, options.route || 0);
  flight.worldTime = options.time || 0;
  flight.time = flight.route === 3 ? flight.worldTime : 0;
  Flight.chooseLookout(flight, subject);
  flight.playing = !!options.playing;
  if (options.weather) Weather.select(flight.weather, options.weather, false);
  return {flight, shot: Flight.camera(flight), aspect: options.aspect || 16/9, city};
}
function storage(initial = null) {
  let text = initial;
  return {getItem: () => text, setItem: (key, value) => { assert.equal(key, Journey.storageKey); text = value; }, read: () => text};
}

test('six stamps are earned only from real, centred photos and repeated shutters do not add stamps', () => {
  const game = Journey.create(), snap = snapshot('junk');
  const valid = Journey.inspect(game, snap);
  assert.ok(valid.ready && valid.points >= 90 && valid.stars === 3, valid.reason);
  const first = Journey.capture(game, snap);
  assert.ok(first.ok && first.newStamp && !first.duplicate);
  assert.equal(Object.keys(game.stamps).length, 1);
  const second = Journey.capture(game, snap);
  assert.ok(second.ok && second.duplicate && !second.newStamp);
  assert.equal(Object.keys(game.stamps).length, 1);
  const wrong = snapshot('wheel');
  assert.equal(Journey.capture(game, wrong).ok, false);
  snap.shot.aim = Math3.subtract(snap.shot.eye, Math3.subtract(snap.shot.aim, snap.shot.eye));
  assert.equal(Journey.capture(game, snap).ok, false, 'lookout ID alone must not count a backwards photo');
});

test('photo framing rejects clipped, tiny, obstructed and moving views and gives useful Cantonese feedback', () => {
  const game = Journey.create();
  const moving = snapshot('junk'); moving.flight.targetYaw = 0.3;
  assert.match(Journey.inspect(game, moving).reason, /穩定/);
  const turning = snapshot('junk'); turning.flight.transition = {elapsed: 0.5};
  assert.match(Journey.inspect(game, turning).reason, /轉緊/);
  const zoom = snapshot('junk'); zoom.flight.glass = zoom.flight.magnification = 4;
  assert.match(Journey.inspect(game, zoom).reason, /太貼/);
  const tiny = snapshot('junk');
  const target = tiny.shot.aim;
  tiny.shot.eye = Math3.add(target, Math3.scale(Math3.subtract(tiny.shot.eye, target), 50));
  assert.match(Journey.inspect(game, tiny).reason, /太細/);
  const hidden = snapshot('junk');
  const middle = hidden.shot.eye.map((value, i) => (value + hidden.shot.aim[i]) / 2);
  hidden.city = {seed: 1, buildings: [{x:middle[0], z:middle[2], width:8, depth:8, height:30}], landmarks:[]};
  assert.match(Journey.inspect(game, hidden).reason, /遮住/);
  const beyond = snapshot('junk');
  const behind = Math3.add(beyond.shot.aim, Math3.scale(Math3.subtract(beyond.shot.aim, beyond.shot.eye), 3));
  beyond.city = {seed: 1, buildings: [{x:behind[0], z:behind[2], width:8, depth:8, height:30}], landmarks:[]};
  assert.equal(Journey.inspect(game, beyond).ready, true, 'a building behind the subject is not an obstruction');
});

test('passport missions require actual event windows and displayed weather rather than menu labels', () => {
  const game = Journey.create();
  Journey.select(game, 'tram-stop');
  assert.equal(Journey.capture(game, snapshot('tram', {time:0})).ok, false);
  assert.equal(Journey.capture(game, snapshot('tram', {time:10})).newStamp, true);
  Journey.select(game, 'night-bloom');
  assert.equal(Journey.capture(game, snapshot('lanterns', {time:28})).ok, false);
  assert.equal(Journey.capture(game, snapshot('lanterns', {time:32})).newStamp, true);
  Journey.select(game, 'mist-beacon');
  const clear = snapshot('beacon');
  assert.equal(Journey.capture(game, clear).ok, false);
  clear.flight.weather.id = 'mist';
  assert.equal(Journey.capture(game, clear).ok, false, 'choosing mist before the blend finishes is not enough');
  assert.match(Journey.inspect(game, clear).reason, /Space.*繼續播放/, 'a paused blend needs an action, not an endless wait');
  clear.flight.playing = true;
  assert.match(Journey.inspect(game, clear).reason, /仲轉緊/);
  assert.equal(Journey.capture(game, clear).ok, false, 'resuming alone does not bypass the displayed-weather check');
  assert.equal(Journey.capture(game, snapshot('beacon', {weather:'mist'})).newStamp, true);
  Journey.select(game, 'cargo-landing');
  assert.equal(Journey.capture(game, snapshot('cargo', {time:0})).ok, false);
  assert.equal(Journey.capture(game, snapshot('cargo', {time:12})).newStamp, true);
  Journey.select(game, 'time-signal');
  assert.equal(Journey.capture(game, snapshot('timehouse', {time:7})).ok, false);
  assert.equal(Journey.capture(game, snapshot('timehouse', {time:8.5})).newStamp, true);
  Journey.select(game, 'red-sail');
  assert.equal(Journey.capture(game, snapshot('junk')).complete, true);
  assert.equal(Object.keys(game.stamps).length, 6);
});

test('recommended passport viewpoints remain achievable on portrait screens across skyline seeds', () => {
  const times = {'red-sail':0, 'tram-stop':10, 'night-bloom':32, 'mist-beacon':8, 'cargo-landing':12, 'time-signal':8.5};
  for (const seed of [0, 852, 137, 0xffffffff]) for (const mission of Journey.missions) {
    const game = Journey.create(); Journey.select(game, mission.id);
    const snap = snapshot(mission.subject, {time:times[mission.id], route:mission.route, aspect:390/650,
      weather:mission.id === 'mist-beacon' ? 'mist' : 'moonlit'});
    snap.city = City.generateCity(seed);
    const check = Journey.inspect(game, snap);
    assert.ok(check.ready, seed + ' / ' + mission.id + ': ' + check.reason);
  }
});

test('storage survives a reload and ignores foreign or malformed progress without injecting fields', () => {
  const disk = storage(), game = Journey.create(disk);
  Journey.capture(game, snapshot('junk'));
  Journey.select(game, 'tram-stop');
  const loaded = Journey.create(disk);
  assert.deepEqual(loaded.stamps, game.stamps);
  assert.equal(loaded.activeId, 'tram-stop');
  assert.equal(loaded.storageOK, true);
  const corrupt = Journey.create(storage(JSON.stringify({version:1, activeId:'oops', bestScore:Infinity,
    stamps:{'red-sail':{points:-5, stars:900, seed:852}, unknown:{points:99, stars:3, seed:1}}})));
  assert.deepEqual(corrupt.stamps, {});
  assert.equal(corrupt.bestScore, 0);
  assert.equal(corrupt.activeId, Journey.missions[0].id);
  const foreign = Journey.create(storage(JSON.stringify({version:99, stamps:{'red-sail':game.stamps['red-sail']}})));
  assert.deepEqual(foreign.stamps, {});
  assert.equal(Journey.create(storage('{ broken JSON')).storageOK, false);
});

test('denied storage and quota errors leave newly earned progress usable in memory', () => {
  const disk = {getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('QuotaExceeded'); }};
  const game = Journey.create(disk);
  assert.equal(game.storageOK, false);
  assert.equal(Journey.capture(game, snapshot('junk')).newStamp, true);
  assert.ok(game.stamps['red-sail']);
  assert.equal(Journey.save(game), false);
  assert.ok(game.stamps['red-sail']);
});

test('a deterministic challenge requests three different subjects and cannot score while paused or spam a frame', () => {
  const game = Journey.create(), same = Journey.create();
  Journey.startChallenge(game, 852); Journey.startChallenge(same, 852);
  assert.deepEqual(game.challenge.order, same.challenge.order);
  assert.equal(new Set(game.challenge.order).size, 3);
  assert.equal(Journey.select(game, 'tram-stop'), false, 'passport selection cannot change a running commission');
  const subject = Journey.current(game).subject;
  assert.equal(Journey.capture(game, snapshot(subject)).ok, false);
  const shot = snapshot(subject, {playing:true});
  const first = Journey.capture(game, shot);
  assert.equal(first.ok, true, first.message);
  const score = game.challenge.score;
  assert.equal(Journey.capture(game, shot).ok, false);
  assert.equal(game.challenge.score, score);
  assert.equal(game.challenge.step, 1);
});

test('the challenge clock uses supplied active seconds, ignores simulation jumps and expires exactly once', () => {
  const disk = storage(), game = Journey.create(disk);
  Journey.startChallenge(game, 10);
  const shot = snapshot(Journey.current(game).subject, {playing:true});
  const first = Journey.capture(game, shot); assert.equal(first.ok, true, first.message);
  Journey.advanceChallenge(game, 10);
  assert.equal(game.challenge.remaining, 80);
  Journey.advanceChallenge(game, 400, false);
  Journey.advanceChallenge(game, -2); Journey.advanceChallenge(game, NaN);
  assert.equal(game.challenge.remaining, 80);
  shot.flight.worldTime += 99999; shot.flight.speed = 2;
  assert.equal(game.challenge.remaining, 80);
  assert.equal(Journey.advanceChallenge(game, 79.999), false);
  assert.equal(Journey.advanceChallenge(game, 0.01), true);
  assert.equal(game.challenge.status, 'timeout');
  assert.equal(game.challenge.remaining, 0);
  const total = game.challenge.score;
  assert.equal(Journey.advanceChallenge(game, 90), false);
  assert.equal(Journey.capture(game, shot).ok, false);
  assert.equal(game.challenge.score, total);
  assert.equal(Journey.create(disk).bestScore, total);
});

test('three valid challenge photos finish once with a bounded time bonus and preserve permanent stamps', () => {
  const disk = storage(), game = Journey.create(disk);
  Journey.capture(game, snapshot('junk'));
  Journey.startChallenge(game, 852);
  Journey.advanceChallenge(game, 12.5);
  let points = 0;
  for (let i = 0; i < 3; i++) {
    const mission = Journey.current(game);
    const result = Journey.capture(game, snapshot(mission.subject, {playing:true, route:mission.route}));
    assert.equal(result.ok, true, result.message);
    points += result.points;
    assert.equal(result.challengeFinished, i === 2);
  }
  assert.equal(game.challenge.status, 'complete');
  assert.equal(game.challenge.bonus, 155);
  assert.equal(game.challenge.score, points + 155);
  assert.ok(game.challenge.score <= 480);
  assert.equal(game.bestScore, points + 155);
  assert.equal(Object.keys(game.stamps).length, 1, 'timed photos do not bypass passport event rules');
  const persisted = Journey.create(disk);
  assert.equal(persisted.bestScore, game.bestScore);
  assert.equal(persisted.challenge, null, 'a saved challenge cannot reset its clock on reload');
  assert.equal(Journey.abandonChallenge(game).status, 'complete');
  assert.equal(game.challenge, null);
  assert.equal(Journey.current(game).id, 'red-sail');
});

'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const B = require('../js/battle'), Drills = require('../js/drills'), Coils = require('../js/coils');
const Replay = require('../js/replay'), Shelf = require('../js/shelf');
const {boot} = require('./harness/page');

test('rival difficulty changes decision times while preserving deck costs, opening patrols and energy income', () => {
  const levels = ['express','standard','relaxed'];
  const games = levels.map(difficulty=>B.create({difficulty,seed:17}));
  assert.ok(games[0].aiIn < games[1].aiIn && games[1].aiIn < games[2].aiIn);
  for (const s of games) {
    assert.deepEqual(s.towers,games[0].towers);
    assert.deepEqual(s.units,games[0].units);
    assert.deepEqual(s.energy,[7,7]);
  }
  for (const s of games) {
    assert.ok(B.deploy(s,0,1,'ram').ok);
    assert.equal(s.energy[0],4);
  }
  for (const s of games) B.tick(s,2);
  assert.deepEqual(games.map(s=>s.deployed[1]),[1,0,0]);
  for (const s of games) assert.equal(s.energy[0],games[0].energy[0]);
  assert.equal(B.create({difficulty:'wrong'}).difficulty,'standard');
  assert.equal(B.create({mode:'watch', difficulty:'express'}).difficulty,'standard');
});

test('a relaxed rival leaves a grouped crew free of snares while higher difficulties can spend the same reserve', () => {
  for (const difficulty of Object.keys(Drills.RIVALS)) {
    const s=B.create({difficulty,opening:false});
    s.phase='playing'; s.energy[1]=4; s.aiIn=0;
    for(const id of s.deck) s.locks[1][id]=20;
    B.spawn(s,0,1,'ram',Coils.SOCKETS[2]-.5);
    B.spawn(s,0,1,'wasp',Coils.SOCKETS[2]-.8);
    assert.deepEqual(Coils.aiPlacement(s),{lane:1,socket:2});
    B.tick(s);
    if(difficulty==='relaxed') assert.equal(s.coils.fields[1],null);
    else assert.equal(s.coils.fields[1].socket,2);
  }
});

test('setup applies or cancels the rival with the deck, explains fixed waves and reports real relay health', () => {
  const p=boot(), menu=p.byId('setup-difficulty'), mode=p.byId('setup-mode');
  p.click('match-setup');
  assert.equal(menu.value,'standard');
  menu.value='express'; menu.emit('change'); p.click('setup-cancel'); p.frame();
  assert.equal(p.match.difficulty,'standard');
  p.click('match-setup'); menu.value='relaxed'; menu.emit('change');
  assert.match(p.byId('difficulty-brief').textContent,/線圈/);
  mode.value='watch'; mode.emit('change');
  assert.equal(menu.disabled,true);
  assert.equal(menu.value,'standard');
  assert.match(p.byId('difficulty-brief').textContent,/三輪/);
  mode.value='rush'; mode.emit('change');
  assert.equal(menu.disabled,false);
  assert.equal(menu.value,'relaxed');
  p.click('dialog-done'); p.frame();
  assert.equal(p.match.difficulty,'relaxed');
  assert.equal(p.byId('rival-name').textContent,'Vanta · 練習');
  p.key('q');
  const relay=p.match.towers.find(t=>t.team===0 && t.lane===0);
  relay.hp=relay.maxHp/2;
  p.advance(8);
  assert.equal(p.byId('lane-readout-a').style['--ally-hp'],'50%');
  assert.equal(p.byId('lane-readout-a').style['--enemy-hp'],'100%');
  p.key('p'); p.click('overlay-second'); p.frame();
  assert.equal(p.match.phase,'ready');
  assert.equal(p.match.difficulty,'relaxed');
});

test('all three rival profiles rebuild and branch deterministically, and earlier v2 films default to standard', () => {
  for (const difficulty of Object.keys(Drills.RIVALS)) {
    const tape=new Replay.Recording({mode:'freight',seed:227,difficulty});
    tape.order('deploy',0,'ram');
    while(tape.match.phase==='playing') tape.advance();
    const entry=Shelf.pack(tape);
    assert.equal(entry.setup.difficulty,difficulty);
    const rebuilt=Shelf.rebuild(entry);
    assert.equal(JSON.stringify(rebuilt.match),JSON.stringify(tape.match));
    const play=new Replay.Playback(tape);
    play.seek(50);
    const branch=play.takeOver();
    assert.equal(branch.match.difficulty,difficulty);
    for(let i=0;i<150;i++) {branch.advance();play.advance();}
    assert.equal(JSON.stringify(branch.match),JSON.stringify(play.match));
    assert.equal(Shelf.rebuild({...entry,setup:{...entry.setup,difficulty:'unknown'}}),null);
    if(difficulty==='standard') {
      delete entry.setup.difficulty;
      assert.equal(JSON.stringify(Shelf.rebuild(entry).match),JSON.stringify(tape.match));
      const oldState=JSON.parse(tape.checkpoints[0].state);
      delete oldState.difficulty;
      const oldBranch=new Replay.Recording(undefined,{state:JSON.stringify(oldState),random:tape.checkpoints[0].random});
      assert.equal(oldBranch.match.difficulty,'standard');
    }
  }
});

test('the closing scoreboard uses the match tiebreak and a threatened lane offers only an available guard', () => {
  const p=boot(); p.key('q'); p.key('p');
  const s=p.match, yours=s.towers.filter(t=>t.team===0), rivals=s.towers.filter(t=>t.team===1);
  s.time=31; p.advance(7);
  assert.equal(p.byId('time-verdict').hidden,true);
  s.time=30; p.advance(7);
  assert.equal(p.byId('time-verdict').hidden,false);
  assert.match(p.byId('verdict-lead').textContent,/Draw/);
  yours[1].hp-=70; p.advance(7);
  assert.match(p.byId('verdict-lead').textContent,/Vanta.*70 HP/);
  yours.forEach(t=>t.hp=1); rivals[0].hp=0; p.advance(7);
  assert.match(p.byId('verdict-lead').textContent,/你領先 1 座塔/,'two surviving relays beat one healthier relay');
  s.units.find(u=>u.team===1 && u.lane===0).x=-4;
  p.key('p'); assert.equal(p.byId('lane-threat-a').textContent,'開盾 Z');
  p.key('z'); assert.match(p.byId('lane-threat-a').textContent,/護盾 5s/);
  p.key('p'); p.advance(7);
  assert.match(p.byId('lane-threat-a').textContent,/護盾 5s/);
});

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createPage} = require('./support/page.cjs');
const {Graphics} = require('./support/graphics.cjs');

const text = (p,id) => p.byId(id).textContent;
const pressed = (p,id) => p.byId(id).getAttribute('aria-pressed') === 'true';
const storageKey = 'hk-cup-noodle.scores.v1';
function page(options = {}) {
  const p = createPage({noGL:true,reduced:true,...options});
  // The lightweight layout recorder supplies sizes for the two original
  // diagrams. Give the new canvas its layout here without changing the helper.
  Object.assign(p.byId('arcade-diagram'),{clientWidth:300,clientHeight:94});
  return p;
}
function open(p,kind='orders') {
  assert.ok(p.click('mode-arcade'));
  if (kind==='route') assert.ok(p.click('game-route'));
}
function finishOrders(p) {
  for (const [index,diameter] of [84,87,91].entries()) {
    assert.ok(p.input('order-diameter',diameter));
    assert.ok(p.click('order-submit'));
    if (index<2) assert.ok(p.click('order-next'));
  }
}
function finishPerfectRoute(p,stamp=0) {
  assert.ok(p.click('route-start'));
  p.frame(stamp);
  for (let i=0;i<5;i++) {
    stamp+=750; p.frame(stamp);
    const key=p.key(' ',{target:p.byId('route-action')});
    assert.equal(key.defaultPrevented,true);
    stamp+=900; p.frame(stamp);
  }
  return stamp;
}
function memoryStore(initial='{}') {
  const values = new Map([[storageKey,initial]]);
  return {getItem:k=>values.get(k) || null,setItem:(k,v)=>values.set(k,v),values};
}

test('orders award retries and hints once, lock accepted cups and restart without losing the session best', () => {
  const p=page(); open(p);
  assert.equal(text(p,'order-progress'),'訂單 1 / 3');
  assert.ok(p.click('order-submit'));
  assert.equal(text(p,'order-score'),'0 分');
  assert.match(text(p,'order-feedback'),/未收得貨/);
  p.click('order-hint'); p.click('order-hint');
  p.input('order-diameter',84); p.click('order-submit');
  assert.equal(text(p,'order-score'),'75 分');
  assert.equal(p.byId('order-diameter').disabled,true);
  assert.equal(p.input('order-diameter',94),false);
  // Also exercise a queued duplicate click after the button has been hidden.
  p.byId('order-submit').emit('click');
  assert.equal(text(p,'order-score'),'75 分');
  p.click('order-next'); p.byId('order-next').emit('click');
  assert.equal(text(p,'order-progress'),'訂單 2 / 3');
  p.input('order-diameter',87); p.click('order-submit'); p.click('order-next');
  p.input('order-diameter',91); p.click('order-submit');
  assert.equal(text(p,'order-score'),'275 分');
  assert.equal(p.byId('order-summary').hidden,false);
  assert.match(text(p,'order-summary-copy'),/8 \/ 9/);
  p.click('order-restart');
  assert.equal(text(p,'order-score'),'0 分');
  assert.equal(text(p,'order-progress'),'訂單 1 / 3');
  assert.equal(text(p,'order-best'),'最佳 275');
  assert.equal(Number(p.byId('order-diameter').value),80);
  assert.equal(p.byId('order-summary').hidden,true);
});

test('focused Space judges on keydown, ignores repeats and keeps feedback on the road section just completed', () => {
  const p=page(); open(p,'route'); p.click('route-start');
  p.frame(0); p.frame(750);
  assert.equal(p.byId('timing-cursor').style.left,'50.00%');
  const repeated=p.key(' ',{target:p.byId('route-action'),repeat:true});
  assert.equal(repeated.defaultPrevented,true);
  assert.equal(text(p,'route-score'),'0 分');
  assert.equal(p.key(' ',{target:p.byId('route-action')}).defaultPrevented,true);
  assert.equal(text(p,'route-score'),'100 分');
  assert.match(text(p,'route-location'),/^九龍塘/);
  assert.equal(text(p,'route-progress'),'路段 1 / 5');
  assert.match(text(p,'game-stage-copy'),/1\/5.*九龍塘/);
  p.byId('route-action').emit('click'); p.key(' ',{target:p.byId('route-action')});
  assert.equal(text(p,'route-score'),'100 分');
  let stamp=1650; p.frame(stamp);
  assert.match(text(p,'route-location'),/^太子/);
  for (let i=1;i<5;i++) {
    stamp+=750; p.frame(stamp); p.key(' ',{target:p.byId('route-action')});
    stamp+=900; p.frame(stamp);
  }
  assert.equal(text(p,'route-score'),'600 分');
  assert.equal(text(p,'route-combo'),'連續穩住 ×5');
  assert.equal(text(p,'route-lives'),'機會 ♥♥♥');
  assert.equal(text(p,'route-progress'),'已跑 5 / 5 段');
  assert.match(text(p,'route-location'),/^荃灣/);
  assert.equal(p.byId('route-summary').hidden,false);
  assert.match(text(p,'route-summary-title'),/安全送到/);
});

test('three unhandled deadlines end the route at the third location and replay restores all hearts', () => {
  const p=page(); open(p,'route'); p.click('route-start'); p.frame(0);
  let stamp=0;
  for (let i=0;i<3;i++) {
    stamp+=4000; p.frame(stamp);
    assert.equal(text(p,'route-lives'),'機會 '+'♥'.repeat(2-i)+'♡'.repeat(i+1));
    stamp+=900; p.frame(stamp);
  }
  assert.equal(text(p,'route-progress'),'已跑 3 / 5 段');
  assert.match(text(p,'route-location'),/^旺角/);
  assert.equal(text(p,'route-score'),'0 分');
  assert.equal(p.byId('route-action').hidden,true);
  assert.equal(p.frames.size,0);
  p.click('route-start'); p.frame(stamp+100000);
  assert.equal(text(p,'route-lives'),'機會 ♥♥♥');
  assert.equal(text(p,'route-progress'),'路段 1 / 5');
  assert.equal(parseFloat(p.byId('timing-cursor').style.left),0);
});

test('pause, help, a hidden tab and a mode visit hold the route clock across long gaps', () => {
  for (const reason of ['pause','help','hidden','mode']) {
    const p=page(); open(p,'route'); p.click('route-start'); p.frame(0); p.frame(600);
    const cursor=p.byId('timing-cursor').style.left;
    if (reason==='pause') p.click('route-pause');
    if (reason==='help') p.click('help-open');
    if (reason==='hidden') { p.document.hidden=true; p.document.emit('visibilitychange'); }
    if (reason==='mode') p.click('mode-packing');
    p.frame(100000);
    assert.equal(p.byId('timing-cursor').style.left,cursor,reason);
    assert.equal(text(p,'route-lives'),'機會 ♥♥♥',reason);
    if (reason==='help') p.click('help-close');
    if (reason==='hidden') { p.document.hidden=false; p.document.emit('visibilitychange'); }
    if (reason==='mode') p.click('mode-arcade');
    assert.equal(pressed(p,'route-pause'),true,reason);
    assert.equal(p.byId('route-action').disabled,true,reason);
    p.click('route-pause');
    p.frame(200000);
    assert.equal(p.byId('timing-cursor').style.left,cursor,reason);
    p.frame(200150); p.key(' ',{target:p.byId('route-action')});
    assert.equal(text(p,'route-score'),'100 分',reason);
    assert.equal(text(p,'route-lives'),'機會 ♥♥♥',reason);
  }
});

test('two open copies merge stored records so one game cannot erase the other best score', () => {
  const a=page(), b=page(), store=memoryStore();
  a.context.localStorage=store; b.context.localStorage=store;
  open(a); open(b,'route');
  finishOrders(a);
  assert.deepEqual(JSON.parse(store.getItem(storageKey)),{orders:300,route:0});
  finishPerfectRoute(b);
  assert.deepEqual(JSON.parse(store.getItem(storageKey)),{orders:300,route:600});
  a.click('order-restart'); a.click('order-hint'); finishOrders(a);
  assert.equal(text(a,'order-score'),'290 分');
  assert.deepEqual(JSON.parse(store.getItem(storageKey)),{orders:300,route:600});
  assert.match(text(a,'game-save-note'),/會留喺/);
});

test('invalid stored highs are rejected, corrupt JSON is repaired and denied storage does not block a completed game', () => {
  for (const bad of ['{"orders":9000,"route":-4}','not JSON']) {
    const p=page(), store=memoryStore(bad); p.context.localStorage=store;
    open(p); finishOrders(p);
    assert.deepEqual(JSON.parse(store.getItem(storageKey)),{orders:300,route:0});
  }
  const p=page();
  p.context.localStorage={getItem(){ throw new Error('Denied'); },setItem(){ throw new Error('Denied'); }};
  open(p); finishOrders(p);
  assert.equal(text(p,'order-score'),'300 分');
  assert.match(text(p,'game-save-note'),/儲存唔到/);
  assert.equal(p.byId('order-summary').hidden,false);
});

test('returning from completed orders focuses a visible resume button for an existing paused route', () => {
  const p=page(); open(p,'route'); p.click('route-start'); p.frame(0); p.frame(500);
  p.click('game-orders');
  assert.equal(pressed(p,'route-pause'),true);
  finishOrders(p);
  p.byId('route-start').focused=false; p.byId('route-pause').focused=false;
  p.click('order-to-route');
  assert.equal(pressed(p,'game-route'),true);
  assert.equal(p.byId('route-start').hidden,true);
  assert.equal(p.byId('route-start').focused,false);
  assert.equal(p.byId('route-pause').focused,true);
  assert.equal(p.byId('route-pause').hidden,false);
  assert.equal(p.byId('route-pause').disabled,false);
});

test('both games remain playable with only text and HTML controls, while graphics recovery preserves a configured order', () => {
  const fallback=page({no2D:true}), expectedWarnings=fallback.warnings.length; open(fallback);
  fallback.input('order-diameter',84); fallback.frame(0);
  assert.equal(fallback.byId('arcade-diagram').parentNode,fallback.byId('fallback-section'));
  assert.equal(fallback.byId('fallback-reading').hidden,false);
  assert.match(text(fallback,'fallback-reading'),/22.3 mm/);
  finishOrders(fallback); fallback.click('order-to-route'); finishPerfectRoute(fallback,1000);
  assert.equal(text(fallback,'route-score'),'600 分');
  assert.equal(fallback.warnings.length,expectedWarnings);

  const p=page({noGL:false}), canvas=p.byId('scene'), diagram=p.byId('arcade-diagram');
  open(p); p.input('order-diameter',84); p.frame(0);
  const pocket=text(p,'order-pocket'), room=text(p,'order-room');
  canvas.emit('webglcontextlost'); p.frame(100);
  assert.equal(diagram.parentNode,p.byId('fallback-section'));
  assert.equal(text(p,'order-pocket'),pocket);
  const restored=new Graphics(); canvas.getContext=()=>restored;
  canvas.emit('webglcontextrestored'); p.frame(200);
  assert.equal(diagram.parentNode,p.byId('arcade-inset'));
  assert.equal(text(p,'order-room'),room);
  assert.equal(Number(p.byId('order-diameter').value),84);
  assert.ok(restored.draws.length>0);
  p.click('order-submit');
  assert.equal(text(p,'order-score'),'100 分');
});

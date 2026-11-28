'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const shift=require('../js/shift'), tea=require('../js/tea'), toast=require('../js/toast'), till=require('../js/till');

test('all three afternoon sets can be made and paid for with the real recipes and finite coin drawer',()=>{
  let state=shift.fresh('relaxed');
  const before=JSON.stringify(state);
  for (const [index,guest] of shift.customers.entries()) {
    assert.equal(state.customer,index); assert.equal(shift.current(state),guest);
    assert.equal(till.subtotal(guest.bill),46);
    let cup=tea.fresh(guest.tea), plate=toast.fresh(guest.toast), bill=till.fresh(0,guest.bill);
    const recipe=tea.recipes[guest.tea], dish=toast.orders[guest.toast];
    for (let n=0;n<recipe.milk;n++) cup=tea.pour(cup,'milk');
    for (let n=0;n<recipe.tea;n++) cup=tea.pour(cup,'tea');
    cup=tea.serve(cup);
    plate=toast.choose(toast.choose(plate,'finish',dish.finish),'cut',dish.cut);
    plate=toast.serve(plate);
    for (const coin of till.coins) {
      while (till.balance(bill)>=coin.value && till.left(bill,coin)>0) bill=till.add(bill,coin.value);
    }
    bill=till.settle(bill);
    assert.ok(cup.served && plate.served && bill.settled);
    for (const result of [{kind:'toast',success:plate.served},{kind:'till',success:bill.settled},{kind:'tea',success:cup.served}]) {
      const previous=state;
      state=shift.report(state,result);
      assert.notEqual(state,previous); assert.equal(previous.done[result.kind],false);
      assert.equal(shift.report(state,result),state,'one job cannot award points twice');
      assert.equal(shift.report(state,{...result,success:false}),state,'completed jobs cannot spoil the combo');
    }
    assert.equal(shift.task(state),null);
    if (index<shift.customers.length-1) {
      assert.equal(state.phase,'customer-done'); state=shift.next(state);
    }
  }
  const summary=shift.summary(state);
  assert.equal(summary.served,3); assert.equal(summary.correct,9);
  assert.equal(summary.accuracy,100); assert.equal(summary.stars,3);
  assert.equal(summary.bestCombo,9); assert.equal(summary.finished,true);
  assert.equal(shift.next(state),state); assert.equal(shift.tick(state,20),state);
  assert.equal(JSON.stringify(shift.fresh()),before,'new shifts retain no previous customer state');
});

test('a wrong submission breaks the combo but remains repairable, without advancing a customer or losing earlier jobs',()=>{
  let state=shift.report(shift.fresh(),{kind:'tea',success:true});
  const score=state.score;
  assert.equal(shift.next(state),state);
  state=shift.report(state,{kind:'toast',success:false});
  assert.equal(state.done.tea,true); assert.equal(state.done.toast,false);
  assert.equal(state.customer,0); assert.equal(state.combo,0); assert.equal(state.score,score);
  state=shift.report(state,{kind:'toast',success:true});
  assert.equal(state.combo,1);
  state=shift.report(state,{kind:'till',success:true});
  assert.equal(state.phase,'customer-done'); assert.equal(state.tips,4);
  assert.equal(shift.summary(state).accuracy,75);
  state=shift.next(state);
  assert.equal(state.customer,1); assert.equal(state.customerMistakes,0);
  assert.equal(state.mistakes,1); assert.deepEqual(state.done,{tea:false,toast:false,till:false});
  for (const invalid of [null,{kind:'cat',success:true},{kind:'tea',success:'yes'}]) {
    assert.equal(shift.report(state,invalid),state);
  }
});

test('the optional clock only consumes supplied active time, stops during breaks, and lets an overtime shift finish',()=>{
  let state=shift.fresh('rush');
  assert.equal(state.remaining,180);
  state=shift.tick(state,12.5);
  assert.equal(state.remaining,167.5); assert.equal(state.elapsed,12.5);
  const paused=shift.pause(state);
  assert.equal(shift.tick(paused,90),paused);
  assert.equal(shift.report(paused,{kind:'tea',success:true}),paused);
  state=shift.pause(paused,false);
  for (const invalid of [NaN,Infinity,-10,0]) assert.equal(shift.tick(state,invalid),state);
  state=shift.tick(state,200);
  assert.equal(state.remaining,0); assert.equal(state.phase,'playing');
  for (let guest=0;guest<3;guest++) {
    for (const kind of shift.kinds) state=shift.report(state,{kind,success:true});
    assert.equal(shift.tick(state,10),state,'a completed set does not consume the next customer’s time');
    if (guest<2) state=shift.next(state);
  }
  const summary=shift.summary(state);
  assert.ok(summary.finished && summary.overtime);
  assert.equal(summary.timeBonus,0); assert.equal(summary.stars,2);
  assert.equal(summary.accuracy,100);
});

test('custom shift bills keep an independent item list and preserve the ordinary till practice and undo rules',()=>{
  const request={name:'客人',items:[1,0,1],cash:50};
  let state=till.fresh(0,request);
  request.items[0]=20;
  assert.equal(till.subtotal(till.billFor(state)),46);
  assert.equal(till.balance(state),4);
  state=till.add(state,5);
  assert.equal(till.balance(state),-1); assert.equal(till.settle(state),state);
  state=till.undo(state);
  state=till.add(till.add(state,2),2);
  state=till.settle(state); assert.equal(state.settled,true);
  assert.equal(till.add(state,1),state); assert.equal(till.undo(state),state);
  const practice=till.next(state);
  assert.equal(till.billFor(practice),till.bills[1]);
  assert.equal(practice.request,undefined);
});

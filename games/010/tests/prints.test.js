'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const tea=require('../js/tea');
const {openPage}=require('./support/page');

function illustration(page,pours) {
  const room={drink:tea.appearance({...tea.fresh(),pours})};
  const canvas=page.doc.createElement('canvas');
  page.context.PocketPlaces.prints.paint(canvas,1,false,room);
  assert.equal(canvas.paper.depth,0);
  return canvas.paper;
}
function hasSteam(paper) {
  return paper.commands.some(([op,path])=>op==='stroke' && typeof path==='string' && path.startsWith('M95 46 '));
}

test('the fallback cup visibly measures every pour, including an empty cup without steam',()=>{
  const page=openPage({noWebGL:true});
  for (let count=0;count<=tea.capacity;count++) {
    const paper=illustration(page,Array(count).fill('tea'));
    assert.ok(paper.texts.includes(count+' / '+tea.capacity));
    assert.equal(paper.commands.filter(([op])=>op==='fillRect').length,tea.capacity);
    assert.equal(hasSteam(paper),count>0);
  }
  assert.deepEqual(page.errors,[]);
});

test('the illustrated full cup responds to ingredients and pure milk does not emit tea steam',()=>{
  const page=openPage({noWebGL:true});
  const black=illustration(page,['tea','tea','tea','tea']);
  const house=illustration(page,['tea','tea','tea','milk']);
  const milk=illustration(page,['milk','milk','milk','milk']);
  const shade=paper=>[...paper.colors].filter(color=>color.startsWith('rgb('));
  assert.notDeepEqual(shade(black),shade(house));
  assert.notDeepEqual(shade(house),shade(milk));
  assert.equal(hasSteam(black),true); assert.equal(hasSteam(house),true);
  assert.equal(hasSteam(milk),false);
  const brightness=paper=>shade(paper)[0].match(/\d+/g).reduce((sum,value)=>sum+Number(value),0);
  assert.ok(brightness(black)<brightness(house));
  assert.ok(brightness(house)<brightness(milk));
});

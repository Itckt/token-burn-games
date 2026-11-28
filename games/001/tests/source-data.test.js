'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const data=require('../src/harbour-data.js'),env=require('../src/hk-environment.js');
const root=path.join(__dirname,'..');
test('editable source snapshots exactly reproduce the offline game coordinates and all twelve climate rows',()=>{
  const geo=JSON.parse(fs.readFileSync(path.join(root,'data/harbour-anchors.json')));
  const climate=JSON.parse(fs.readFileSync(path.join(root,'data/hk-climate-normals-1991-2020.json')));
  assert.equal(geo.attribution,'© OpenStreetMap contributors');
  assert.equal(geo.license,'ODbL-1.0');
  for(const anchor of data.anchors) {
    const copy=geo.anchors.find(a=>a.id===anchor.id);
    assert.equal(copy.latitude,anchor.latitude);assert.equal(copy.longitude,anchor.longitude);
    assert.deepEqual(copy.projectedMetres,data.project(anchor.latitude,anchor.longitude));
    assert.equal(copy.source,anchor.source);
  }
  assert.deepEqual(geo.authoredLayout.coastline,data.coastline);
  assert.deepEqual(geo.authoredLayout.roads,data.roads);
  assert.deepEqual(climate.months,env.NORMALS);assert.deepEqual(climate.annual,env.ANNUAL);
});
test('distribution documents retain visible OSM attribution, data licence and clear climate/geometry limits',()=>{
  for(const file of ['README.md','SOURCES.md','DATA_LICENSE.md']) {
    const text=fs.readFileSync(path.join(root,file),'utf8');
    assert.ok(text.includes('© OpenStreetMap contributors'),file);
  }
  const source=fs.readFileSync(path.join(root,'SOURCES.md'),'utf8');
  assert.match(source,/23 m.*投影幕/);assert.match(source,/唔係.*即時/);
  assert.match(source,/唔係.*OSM 路網/);
  assert.match(source,/06:43.*17:38/);
  const licence=fs.readFileSync(path.join(root,'DATA_LICENSE.md'),'utf8');
  assert.match(licence,/opendatacommons\.org\/licenses\/odbl\/1-0/);
  assert.match(licence,/GeoNames/);
});

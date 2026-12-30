'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Survival=require('../wushan/survival.js');
const pack=require('../tools/pack_supplies.cjs');
const read=file=>fs.readFileSync(path.join(__dirname,'../wushan',file),'utf8');

test('the HUD icons and pickup profiles identify the same food',()=>{
  const page=read('index.html');
  for(const [id,name] of [['bun','陶吉吉包'],['milk','华农学士酸牛奶']]){
    assert.equal(Survival.items[id].name,name);
    assert.ok(read(id+'.svg').includes('<title>'+name+'</title>'));
    assert.ok(page.includes('src="'+id+'.svg" alt="'+name+'"'));
  }
});

test('offline WebGL artwork matches the current SVG sources',()=>{
  const bundle=read('assets/supplies.js').replace(/\r\n/g,'\n');
  assert.equal(bundle,pack(),'Update the offline artwork with node tools/pack_supplies.cjs');
  const svg=JSON.parse(bundle.match(/const supplyPrints=(.*);/)[1]);
  for(const [,id] of svg.matchAll(/<use href="#([^"]+)"/g)){
    assert.ok(svg.includes('id="'+id+'"'),'Missing print layer '+id);
  }
});

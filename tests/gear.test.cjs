'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {Gear, placeDrops, findDrop, dropPoint} = require('../wushan/gear.js');
const Pulse = require('../wushan/pulse.js');

// Use the actual anchor positions and terrain, without creating a WebGL context.
const asset = file => fs.readFileSync(path.join(__dirname,'../wushan/assets',file),'utf8');
const {landmarks,floorZ} = vm.runInNewContext(
  [asset('scene.js'),asset('terrain.js'),'({landmarks,floorZ})'].join('\n'));
const anchor = key => landmarks.find(row => row[0] === key).slice(2,5);
const ground = (x,y) => floorZ(x,y) - 1.84;
const layout = name => placeDrops(name,anchor,ground);
const types = ['standard','range','charge'];
const trialTypes = [...types,'dual','axe'];
function setup(type='standard',mode='test') {
  const events=[], shots=[], drops=layout(mode);
  const audio={};
  for(const cue of ['shot','chargeStart','chargeStop','holster','draw','remove','insert','latch','empty']) {
    audio[cue]=(...args)=>events.push([cue,...args]);
  }
  const gear=new Gear(drops,audio,item=>shots.push([item.type,item.rounds,item.profile.damage]));
  if(type!=='standard'){
    assert.ok(gear.pickup(drops.find(drop=>drop.item.type===type)));
    gear.tick(1);
    events.length=0;
  }
  return {gear,events,shots,drops};
}
function addSecond(gear,type) {
  assert.ok(gear.select(1));
  gear.tick(1);
  assert.equal(gear.current,null);
  assert.ok(gear.pickup(gear.drops.find(drop=>drop.item.type===type)));
  gear.tick(1);
}

test('a tap emits one standard pulse, holding repeats, releasing stops',()=>{
  const {gear,events,shots}=setup();
  const {capacity,interval}=gear.current.profile;
  assert.ok(gear.press());
  gear.release();
  gear.tick(interval*4);
  assert.equal(shots.length,1);
  assert.ok(gear.press());
  assert.equal(gear.press(),false);
  gear.tick(interval/2);
  assert.equal(shots.length,2);
  gear.tick(interval/2);
  gear.tick(interval);
  gear.release();
  gear.tick(1);
  assert.equal(shots.length,4);
  assert.equal(gear.current.rounds,capacity-4);
  assert.deepEqual(events,shots.map(()=>['shot','standard']));
  assert.equal(gear.toggleScope(),false);
});

test('a held trigger resumes after automatic reload only if still held',()=>{
  for(const release of [false,true]){
    const {gear,shots}=setup();
    gear.current.rounds=1;
    gear.press();
    assert.ok(gear.current.reloading);
    gear.tick(1.2);
    assert.equal(shots.length,1);
    if(release)gear.release();
    gear.tick(1.2);
    assert.equal(gear.current.rounds,36);
    gear.tick(.02);
    assert.equal(shots.length,release?1:2);
  }
});

test('range toggles magnification, fires once per click and exits zoom on reload',()=>{
  const {gear,shots}=setup('range');
  const base=gear.lens;
  assert.ok(gear.toggleScope());
  assert.equal(gear.lens,base*gear.current.profile.zoom);
  assert.ok(gear.lens>base);
  assert.ok(gear.press());
  assert.equal(gear.press(),false);
  for(let i=0;i<100;i++)gear.tick(1/60);
  gear.release();
  assert.equal(shots.length,1);
  assert.ok(gear.toggleScope());
  assert.equal(gear.lens,base);
  gear.toggleScope();
  assert.ok(gear.reload());
  assert.equal(gear.lens,base);
  assert.equal(gear.toggleScope(),false);
});

test('early release cancels charge, full charge waits and emits only once on release',()=>{
  const {gear,events,shots}=setup('charge');
  const {capacity,chargeTime,damage}=gear.current.profile;
  assert.equal(chargeTime,5);
  assert.ok(gear.press());
  gear.tick(chargeTime/2);
  assert.ok(Math.abs(gear.power-.5)<1e-6);
  assert.equal(gear.release(),false);
  assert.equal(gear.power,0);
  assert.equal(gear.current.rounds,capacity);
  assert.ok(gear.press());
  gear.tick(4.99);
  assert.ok(gear.power<1);
  gear.tick(.01);
  assert.equal(gear.power,1);
  gear.tick(1);
  assert.equal(gear.power,1);
  assert.equal(shots.length,0);
  assert.ok(gear.release());
  assert.equal(gear.release(),false);
  assert.equal(gear.power,0);
  assert.deepEqual(shots,[['charge',capacity-1,damage]]);
  assert.ok(Pulse.profiles.standard.damage<damage && damage<Pulse.profiles.range.damage);
  assert.deepEqual(events,[['chargeStart',chargeTime],['chargeStop'],
    ['chargeStart',chargeTime],['chargeStop'],['shot','charge']]);
});

for(const type of types){
  test(type+' binds its own shot and exchange cues and locks actions until the commit',()=>{
    const {gear,events,shots,drops}=setup(type);
    const item=gear.current,{capacity,stock,chargeTime}=item.profile;
    gear.press();
    if(chargeTime){gear.tick(chargeTime);gear.release();}
    assert.equal(shots.length,1);
    assert.ok(gear.reload());
    assert.ok(!gear.held && gear.busy);
    assert.equal(gear.select(1),false);
    assert.equal(gear.pickup(drops[0]),false);
    assert.equal(gear.press(),false);
    assert.equal(gear.release(),false);
    const duration=type==='charge'?5:2.4;
    gear.tick(duration/2);
    assert.ok(Math.abs(item.reloadPose-Pulse.timeline.end/2)<1e-8);
    assert.deepEqual(events.slice(-1),[['remove',type]]);
    gear.tick(duration/2-.01);
    assert.equal(gear.reload(),false);
    assert.deepEqual([item.rounds,item.stock],[capacity-1,stock]);
    gear.tick(.01);
    assert.equal(gear.busy,false);
    gear.tick(1);
    assert.deepEqual([item.rounds,item.stock],[capacity,stock-1]);
    assert.equal(shots.length,1);
    assert.deepEqual(events.filter(([cue])=>!cue.startsWith('charge')),
      ['shot','remove','insert','latch'].map(cue=>[cue,type]));
  });
}

test('Q requires two slots, keeps distinct counts, and synchronizes lowering and raising',()=>{
  const {gear,events,drops,shots}=setup();
  const first=gear.current;
  assert.equal(gear.cycle(),false);
  assert.ok(!gear.busy && gear.current===first);
  gear.press();gear.release();
  addSecond(gear,'range');
  const second=gear.current;
  gear.press();gear.release();gear.tick(second.profile.interval);
  gear.press();gear.release();gear.toggleScope();
  const before=gear.slots.map(item=>[item.rounds,item.stock]);
  events.length=0;
  assert.ok(gear.cycle());
  assert.equal(gear.scoped,false);
  assert.deepEqual(events,[['holster','range']]);
  gear.tick(.12);
  assert.ok(gear.lower>0 && gear.lower<1 && gear.current===second);
  assert.equal(gear.press(),false);
  assert.equal(gear.reload(),false);
  assert.equal(gear.pickup(drops[0]),false);
  assert.equal(gear.cycle(),false);
  gear.tick(.12);
  assert.ok(gear.current===first && gear.busy);
  assert.deepEqual(events[1],['draw','standard']);
  assert.equal(gear.press(),false);
  gear.tick(.4);
  assert.equal(gear.lower,0);
  assert.ok(gear.cycle());
  gear.tick(1);
  assert.equal(gear.current,second);
  assert.deepEqual(gear.slots.map(item=>[item.rounds,item.stock]),before);
  assert.equal(shots.length,3);
});

test('swapping, reloading, picking up or losing focus cannot release a stored charge',()=>{
  for(const action of ['cycle','reload','pickup','cancel']){
    const {gear,shots,events,drops}=setup();
    addSecond(gear,'charge');
    gear.press();gear.tick(gear.current.profile.chargeTime);gear.release();
    gear.press();gear.tick(gear.current.profile.chargeTime);
    assert.equal(gear.power,1);
    events.length=0;
    if(action==='pickup')assert.ok(gear.pickup(drops[0]));
    else if(action==='cancel')gear.cancel();
    else assert.ok(gear[action]());
    assert.deepEqual(events[0],['chargeStop']);
    assert.equal(gear.power,0);
    assert.equal(gear.release(),false);
    gear.tick(3);
    assert.equal(shots.length,1);
  }
});

test('trial stands refill in place and park the old device only when the other slot is free',()=>{
  const {gear,drops}=setup();
  const old=gear.current, points=drops.map(d=>[...d.point]);
  gear.press();gear.release();
  for(const type of ['range','charge','charge','standard']){
    const stand=drops.find(d=>d.item.type===type);
    const before=gear.current;
    assert.ok(gear.pickup(stand));
    assert.equal(gear.pickup(stand),false);
    gear.tick(1);
    assert.equal(gear.index,0);
    assert.equal(gear.current.type,type);
    assert.notEqual(gear.current,before);
    assert.equal(gear.slots[1],old);
    assert.equal(old.rounds,old.profile.capacity-1);
    assert.equal(gear.slots.length,2);
    assert.deepEqual(drops.map(d=>d.item.type),trialTypes);
    assert.deepEqual(drops.map(d=>d.point),points);
    assert.equal(new Set([...gear.slots,...drops.map(d=>d.item)]).size,2+trialTypes.length);
    assert.equal(gear.current.rounds,gear.current.profile.capacity);
    gear.current.rounds--;
    assert.equal(stand.item.rounds,stand.item.profile.capacity);
  }
});

test('trial pickup into the selected empty slot keeps the other device and all stands',()=>{
  const {gear,drops}=setup();
  const first=gear.current;
  addSecond(gear,'range');
  assert.equal(gear.slots[0],first);
  assert.equal(gear.current.type,'range');
  assert.deepEqual(drops.map(d=>d.item.type),trialTypes);
});

test('field E fills an empty slot, exchanges only the active slot and preserves every object',()=>{
  const {gear,drops}=setup('standard','field');
  const objects=()=>[...gear.slots.filter(Boolean),...drops.map(d=>d.item)];
  const initial=new Set(objects());
  function verify(){
    assert.equal(gear.slots.length,2);
    assert.equal(objects().length,initial.size);
    assert.deepEqual(new Set(objects()),initial);
    for(const item of objects())assert.ok(initial.has(item));
  }
  const first=gear.current, emptyPickup=drops.find(d=>d.item.type==='range');
  const second=emptyPickup.item;
  addSecond(gear,'range');
  assert.equal(drops.length,2);
  assert.equal(gear.pickup(emptyPickup),false);
  assert.equal(gear.current,second);
  verify();
  gear.press();gear.release();
  const plate=drops.find(d=>d.item.type==='charge'),third=plate.item;
  assert.ok(gear.pickup(plate));
  assert.equal(gear.current,third);
  assert.equal(plate.item,second);
  assert.equal(gear.slots[0],first);
  assert.equal(gear.pickup(plate),false);
  verify();
  gear.tick(1);
  assert.ok(gear.pickup(plate));
  assert.equal(gear.current,second);
  assert.equal(second.rounds,second.profile.capacity-1);
  assert.equal(plate.item,third);
  assert.equal(gear.slots[0],first);
  verify();
});

test('reticle chooses nearest visible device, rejecting off-axis, blocked and distant ones',()=>{
  const far={point:[0,4,0]}, near={point:[0,2,0]}, beyond={point:[0,6,0]};
  const aim=(list,dir=[0,1,0],distance=Infinity)=>
    findDrop(list,[0,0,0],dir,()=>Number.isFinite(distance)?{distance}:null);
  assert.equal(aim([far,near]),near);
  assert.equal(aim([near,far],[0,1,0],2.5),near);
  assert.equal(aim([far,near],[0,1,0],1),null);
  for(const dir of [[1,0,0],[0,-1,0],[0,0,1]])assert.equal(aim([near],dir),null);
  assert.equal(aim([beyond]),null);
  const {gear}=setup();
  assert.equal(gear.pickup(null),false);
  assert.equal(gear.busy,false);
});

test('putting a field device down does not freeze its cooldown or refill its counter',()=>{
  const {gear,drops,shots}=setup('range','field');
  const range=gear.current, plate=drops.find(d=>d.item.type==='charge');
  assert.ok(gear.press());
  assert.ok(gear.pickup(plate));
  assert.equal(plate.item,range);
  gear.tick(1);
  assert.equal(range.cooldown,0);
  assert.ok(gear.pickup(plate));
  gear.tick(.3);
  assert.ok(gear.press());
  assert.equal(shots.length,2);
  assert.equal(range.rounds,range.profile.capacity-2);
});

test('holding standard fire through Q never starts firing the other slot',()=>{
  const {gear,shots}=setup();
  addSecond(gear,'charge');
  gear.cycle();gear.tick(1);
  assert.ok(gear.press());
  assert.ok(gear.held);
  assert.ok(gear.cycle());
  assert.equal(gear.held,false);
  gear.tick(1);
  gear.tick(2);
  assert.equal(gear.current.type,'charge');
  assert.equal(gear.power,0);
  assert.equal(gear.release(),false);
  assert.equal(shots.length,1);
});

test('G leaves the other slot intact and E recovers the same object exactly once',()=>{
  const {gear,drops}=setup('range');
  const [current,other]=gear.slots;
  gear.press();
  assert.ok(gear.discard([0,1,.27],true));
  assert.equal(gear.discard([0,1,.27],true),false);
  assert.deepEqual(gear.slots,[null,other]);
  const loose=drops.at(-1);
  assert.equal(loose.item,current);
  assert.ok(gear.pickup(loose));
  gear.tick(.6);
  assert.equal(gear.current,current);
  assert.equal(current.rounds,7);
  assert.equal(gear.pickup(loose),false);
  assert.equal(drops.length,trialTypes.length);
  assert.ok(gear.reload());
  assert.equal(gear.discard([0,1,.27],true),false);
});

test('depot fills only carried items without switching or bypassing a reload',()=>{
  const {gear,drops}=setup('range');
  const [a,b]=gear.slots;
  for(const t of [a,b,drops[0].item]){t.rounds--;t.stock--;}
  gear.reload();
  assert.equal(gear.refill(),false);
  gear.tick(2.5);
  assert.ok(gear.refill());
  assert.equal(a,gear.current);
  for(const t of [a,b])assert.deepEqual([t.rounds,t.stock],[t.profile.capacity,t.profile.stock]);
  assert.equal(drops[0].item.rounds,35);
});

test('discard searches past obstructions and fails safely without room',()=>{
  const p={x:0,y:0},flat=()=>1.84,open=()=>true;
  assert.equal(dropPoint(p,0,[],()=>false,flat,ground),null);
  const point=dropPoint(p,0,[],open,flat,()=>0,([x])=>x>.5);
  assert.ok(point[0]>.5);
});

test('test places all types at spawn; field uses three distinct non-spawn areas',()=>{
  for(const name of ['test','field']){
    const drops=layout(name);
    const expected=name==='test'?trialTypes:types;
    assert.deepEqual(drops.map(d=>d.item.type).sort(),[...expected].sort());
    assert.equal(new Set(drops.map(d=>d.area)).size,name==='test'?1:3);
    for(const drop of drops){
      assert.equal(drop.key==='gate',name==='test');
      const [x,y]=anchor(drop.key), eye=[x,y,floorZ(x,y)];
      const vec=drop.point.map((v,i)=>v-eye[i]);
      const ray=vec.map(n=>n/Math.hypot(...vec));
      assert.equal(findDrop(drops,eye,ray,()=>null),drop);
      const [gx,gy]=anchor('gate');
      const gateDistance=Math.hypot(drop.point[0]-gx,drop.point[1]-gy);
      assert.ok(name==='test'?gateDistance<5.5:gateDistance>5.5);
    }
  }
});

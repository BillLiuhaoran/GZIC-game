'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Survival=require('../wushan/survival.js');
const GroundMotion=require('../wushan/motion.js');
const {findDrop}=require('../wushan/gear.js');
const trialTypes=['bun','milk','noodles','lure','flame'];

function stocked(max){
  const s=new Survival(max);
  s.place([-5,-49,0],()=>.023);
  for(const drop of s.drops)assert.ok(s.collect(drop));
  return s;
}

test('trial starts empty and each pickup enables just its own shortcut',()=>{
  const s=new Survival();
  const empty={bun:0,milk:0,noodles:0};
  assert.deepEqual(s.bag,empty);
  s.place([-5,-49,0],()=>.023);
  s.hurt(60);
  for(const type of Object.keys(empty)){
    assert.equal(s.select(type),false);
    assert.equal(s.use(type),false);
    assert.ok(s.collect(s.drops.find(d=>d.item.type===type)));
    assert.deepEqual(s.bag,{...empty,[type]:1});
    assert.ok(s.select(type));
    assert.ok(s.consume());
    s.tick(2);
  }
  assert.deepEqual(s.bag,empty);
});

test('selecting, reselecting and switching held supplies never consumes them',()=>{
  const s=stocked();
  s.hurt(60);
  assert.equal(s.held,null);
  assert.equal(s.consume(),false);
  for(const type of ['bun','bun','milk','noodles']){
    assert.ok(s.select(type));
    s.tick(2);
    assert.equal(s.held,type);
    assert.equal(s.consuming,false);
    assert.equal(s.progress,0);
  }
  assert.equal(s.hp,40);
  assert.equal(s.haste,0);
  assert.deepEqual(s.bag,{bun:1,milk:1,noodles:1});
  s.bag.milk=0;
  assert.equal(s.select('milk'),false);
  assert.equal(s.select('invalid'),false);
  assert.equal(s.held,'noodles');
  s.stow();
  assert.equal(s.held,null);
  assert.equal(s.consume(),false);
});

test('one click commits one item and protects its animation until auto-stow',()=>{
  for(const [type,seconds,hp] of [['bun',1.05,80],['milk',1.25,55],['noodles',1.4,45]]){
    const s=stocked();
    s.hurt(60);
    assert.ok(s.select(type));
    assert.ok(s.consume());
    assert.equal(s.hp,hp);
    assert.equal(s.bag[type],0);
    assert.equal(s.consuming,true);
    assert.equal(s.progress,0);
    s.tick(seconds/2);
    assert.equal(s.consume(),false);
    assert.equal(s.select(type),false);
    assert.equal(s.select(type==='milk'?'bun':'milk'),false);
    assert.equal(s.held,type);
    assert.equal(s.progress,.5);
    s.tick(seconds/2);
    assert.equal(s.held,null);
    assert.equal(s.consuming,false);
    assert.equal(s.progress,0);
    assert.equal(s.consume(),false);
    assert.equal(s.bag[type],0);
    assert.equal(s.hp,hp);
    if(type==='noodles')assert.ok(Math.abs(s.haste-(60-seconds))<1e-8);
  }
});

test('full health still shows the action but only the bowl is spent',()=>{
  for(const type of ['bun','milk','noodles']){
    const s=stocked();
    s.select(type);
    assert.equal(s.consume(),type==='noodles');
    assert.equal(s.consuming,true);
    s.tick(.5);
    assert.ok(s.progress>0&&s.progress<1);
    assert.equal(s.held,type);
    s.tick(2);
    assert.equal(s.held,null);
    assert.equal(s.bag[type],type==='noodles'?0:1);
    assert.equal(s.hp,100);
    assert.equal(s.multiplier,type==='noodles'?1.3:1);
    assert.equal(s.fullStamina,type==='noodles');
  }
});

test('interrupting an action never refunds an item or stops its boost',()=>{
  const s=stocked();
  s.select('noodles');
  s.consume();
  s.tick(.25);
  s.stow();
  assert.equal(s.held,null);
  assert.equal(s.consuming,false);
  assert.equal(s.progress,0);
  assert.equal(s.bag.noodles,0);
  assert.equal(s.select('noodles'),false);
  assert.equal(s.haste,59.75);
  assert.ok(s.select('milk'));
  s.hurt(100);
  assert.equal(s.consume(),false);
  assert.equal(s.consuming,false);
  assert.equal(s.bag.milk,1);
});

test('bun fills to 80% only below threshold. Milk is additive and capped',()=>{
  for(const hp of [1,74,79,80,81,92,100]){
    const s=stocked();s.hurt(100-hp);
    assert.equal(s.use('bun'),hp<80);
    assert.equal(s.hp,Math.max(hp,80));
    assert.equal(s.bag.bun,Number(hp>=80));
    assert.equal(s.use('milk'),hp<100);
    assert.equal(s.hp,Math.min(100,Math.max(hp,80)+15));
    assert.equal(s.bag.milk,Number(hp===100));
  }
  const s=stocked(150);s.hurt(80);s.use('bun');
  assert.equal(s.hp,120);
});

test('trial supplies refill in place after each use and each slot holds at most one',()=>{
  const eye=[-5,-49,1.84];
  for(const type of ['bun','milk','noodles']){
    const s=stocked();
    const d=s.drops.find(drop=>drop.item.type===type);
    const v=d.point.map((n,i)=>n-eye[i]),dir=v.map(n=>n/Math.hypot(...v));
    assert.equal(findDrop(s.drops,eye,dir,()=>({distance:1})),null);
    assert.equal(findDrop(s.drops,eye,dir,()=>null),d);
    assert.equal(s.collect(d),false);
    for(let i=0;i<2;i++){
      s.hurt(30);
      assert.ok(s.select(type));
      assert.ok(s.consume());
      s.tick(2);
      assert.equal(s.bag[type],0);
      const drop=findDrop(s.drops,eye,dir,()=>null);
      assert.equal(drop.item.type,type);
      assert.deepEqual(drop.point,d.point);
      assert.ok(s.collect(drop));
      assert.equal(s.collect(findDrop(s.drops,eye,dir,()=>null)),false);
      assert.deepEqual(s.bag,{bun:1,milk:1,noodles:1});
      assert.deepEqual(s.drops.map(drop=>drop.item.type),trialTypes);
    }
  }
});

test('a bowl can boost at full health, heals at most 5 and refreshes without stacking',()=>{
  for(const hp of [5,72,95,98,100]){
    const s=stocked();s.hurt(100-hp);
    assert.ok(s.use('noodles'));
    assert.equal(s.hp,Math.min(100,hp+5));
    s.tick(3);
    assert.equal(s.use('noodles'),false);
    assert.equal(s.haste,57);
    assert.ok(s.collect(s.drops.find(d=>d.item.type==='noodles')));
    assert.ok(s.use('noodles'));
    assert.equal(s.haste,60);
    assert.equal(s.multiplier,1.3);
    s.tick(59.99);
    assert.equal(s.multiplier,1.3);
    assert.equal(s.fullStamina,true);
    s.tick(.01);
    assert.equal(s.multiplier,1);
    assert.equal(s.fullStamina,false);
  }
});

test('discarding held food leaves a single pickup and preserves the stand',()=>{
  const s=new Survival();s.place([0,0,0],()=>0);
  const stand=s.drops[0];
  s.collect(stand);s.select('bun');
  assert.ok(s.discard([0,2,.27]));
  assert.equal(s.discard([0,2,.27]),false);
  assert.equal(s.bag.bun,0);
  const loose=s.drops.at(-1);
  assert.ok(s.collect(loose));
  assert.deepEqual(s.drops.map(drop=>drop.item.type),trialTypes);
  assert.equal(s.drops[0],stand);
  s.hurt(50);s.use('bun');
  assert.equal(s.collect(loose),false);
  assert.ok(s.collect(stand));
});

test('noodles clear exhaustion, sustain a full minute of sprint and then resume stamina drain',()=>{
  for(const hz of [20,60,144]){
    const p=new GroundMotion(()=>true,()=>1.84),s=stocked();
    const run={forward:1,sprint:true};
    for(let i=0;i<10.5*hz;i++)p.tick(1/hz,run);
    assert.ok(p.exhausted);
    assert.equal(p.stamina,0);
    assert.ok(s.select('noodles'));
    assert.equal(s.fullStamina,false);
    assert.ok(s.consume());
    for(let i=0;i<hz*60;i++){
      assert.equal(s.fullStamina,true);
      p.tick(1/hz,{...run,paceScale:s.multiplier,fullStamina:s.fullStamina});
      s.tick(1/hz);
      assert.equal(p.stamina,100);
      assert.equal(p.exhausted,false);
      assert.ok(p.running);
    }
    assert.equal(p.speed,12.7*1.3);
    assert.equal(s.fullStamina,false);
    for(let i=0;i<hz;i++)p.tick(1/hz,{...run,paceScale:s.multiplier,fullStamina:s.fullStamina});
    assert.equal(p.speed,12.7);
    assert.ok(Math.abs(p.stamina-90)<1e-8);
  }
});

test('boosted movement returns to ordinary speeds without a second key press',()=>{
  for(const [input,base] of [[{},8.4],[{sprint:true},12.7],[{crouch:true},2]]){
    const p=new GroundMotion(()=>true,()=>1.84),s=stocked();
    s.use('noodles');
    for(let i=0;i<3620;i++){
      p.tick(1/60,{...input,forward:1,paceScale:s.multiplier,fullStamina:s.fullStamina});
      s.tick(1/60);
      if(i===3599)assert.equal(p.speed,base*1.3);
    }
    assert.equal(p.speed,base);
  }
});

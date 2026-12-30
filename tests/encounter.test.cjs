'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Encounter=require('../wushan/encounter.js');
const flat=()=>1.84, open=()=>true;
const player={x:0,y:0,z:1.84};

test('five appearances share health, speed, collision and attack timing',()=>{
  const e=new Encounter(open,flat);
  assert.equal(e.remaining,0);
  e.start([-4,-2,0,2,4].map(x=>[x,14]));
  assert.deepEqual(e.actors.map(a=>a.look),[0,1,2,3,4]);
  const origin=e.actors.map(a=>[a.x,a.y]);
  assert.equal(e.tick(1,player),0);
  e.actors.forEach((a,i)=>{
    assert.equal(a.hp,72);
    assert.equal(a.z,0);
    assert.ok(a.phase>0&&a.moving);
    assert.ok(Math.abs(Math.hypot(a.x-origin[i][0],a.y-origin[i][1])-5.6)<1e-6);
  });
  e.start(Array.from({length:5},(_,i)=>[Math.sin(i*1.2),Math.cos(i*1.2)]));
  assert.equal(e.remaining,5);
  assert.equal(e.tick(1/60,player),8,'immediate attacks share protection');
  assert.ok(e.actors.every(a=>a.strike===1&&a.wind===0&&a.rest===.9));
  assert.equal(e.tick(.89,player),0);
  assert.equal(e.tick(.01,player),8);
  e.clear();
  assert.equal(e.actors.length,0);
  assert.equal(e.tick(1,player),0);
});

test('a walker bites on the first frame in reach and rechecks range, height and cover',()=>{
  let wall=false;
  const e=new Encounter((x,y)=>!wall||Math.abs(y-.5)>.15,flat);
  for(const destination of [{...player,x:10},{...player,z:3.1},player]){
    wall=false;
    e.start([[0,1.4]]);
    assert.equal(e.tick(1/60,player),8);
    wall=destination===player;
    assert.equal(e.tick(1,destination),0);
    assert.equal(e.actors[0].strike,0);
  }
});

test('pursuit cannot enter a wall or cross a high step, and steers around a local obstruction',()=>{
  for(const [free,floor] of [[(x,y)=>y>.45,flat],[open,(x,y)=>y>.45?1.84:2.4]]){
    const e=new Encounter(free,floor);
    e.start([[0,3]]);
    for(let i=0;i<200;i++){
      assert.equal(e.tick(.05,player),0);
      assert.ok(e.actors[0].y>.45);
    }
  }
  const free=(x,y)=>Math.abs(x)>.6||Math.abs(y-2)>.3;
  const e=new Encounter(free,flat);
  e.start([[0,4],[0,2]]);
  assert.equal(e.remaining,1);
  let loss=0;
  for(let i=0;i<60;i++){
    loss+=e.tick(.05,player);
    assert.ok(free(e.actors[0].x,e.actors[0].y));
  }
  assert.equal(loss,24);
});

test('waves start locally, use the selected interval, survive an empty wave and stop on clear',()=>{
  for(const [key,min,max,interval,cap] of [['easy',3,5,16,12],['normal',6,9,11,22],['hard',11,16,6,36]]){
    const e=new Encounter(open,flat,()=>0);
    const moved={...player,x:120,y:32};
    assert.ok(e.begin(key,player));
    assert.ok(e.active);
    assert.equal(e.level,key);
    assert.equal(e.number,1);
    assert.equal(e.next,interval);
    assert.equal(e.remaining,min);
    for(const a of e.actors)e.damage(a,72);
    e.tick(interval-.01,moved);
    assert.equal(e.remaining,0);
    e.random=()=>.999;
    e.tick(.01,moved);
    assert.equal(e.number,2);
    assert.equal(e.remaining,max);
    for(const a of e.actors){
      const d=Math.hypot(a.x-moved.x,a.y-moved.y);
      assert.ok(d>=9&&d<=17);
      assert.ok(a.look>=0&&a.look<5);
    }
    for(let i=0;i<6;i++){
      e.tick(interval,moved);
      assert.ok(e.actors.length<=cap);
    }
    assert(e.remaining>0 && e.remaining<=cap);
    assert(['build','peak','fade','rest'].includes(e.director.phase));
    e.clear();
    e.tick(interval*2,moved);
    assert.equal(e.active,false);
    assert.equal(e.remaining,0);
    assert.equal(e.next,0);
  }
});

test('waves reject points cut off by a wall or cliff and never force a spawn inside a small enclosure',()=>{
  const wall=(x,y)=>x<2||x>3;
  const cliff=(x,y)=>y<2?1.84:5;
  const e=new Encounter(wall,cliff,()=>.5);
  assert.ok(e.begin('hard',player));
  for(const a of e.actors){
    assert.ok(a.x<1.6&&a.y<1.6);
    assert.ok(Math.hypot(a.x,a.y)>=9);
  }
  const room=new Encounter((x,y)=>Math.abs(Math.hypot(x,y)-4)>1,flat);
  assert.equal(room.begin('easy',player),false);
  assert.equal(room.active,false);
  assert.equal(room.remaining,0);
});

test('nearer scenery wins, a valid hit has a unit normal and a defeated walker stops interacting',()=>{
  const e=new Encounter(open,flat),eye=[0,0,1.3],dir=[0,1,0];
  e.start([[0,6],[0,3]]);
  const [far,near]=e.actors;
  assert.equal(e.pick(eye,dir,2.6),null);
  assert.equal(e.pick(eye,[1,0,0]),null);
  const hit=e.pick(eye,dir,5);
  assert.equal(hit.actor,near);
  assert.equal(hit.kind,'walker');
  assert.ok(Math.abs(hit.point[1]-2.68)<1e-8);
  assert.ok(Math.abs(Math.hypot(...hit.normal)-1)<1e-8);
  const above=e.pick([0,3,4],[0,0,-1]);
  assert.equal(above.actor,near);
  assert.ok(Math.abs(above.point[2]-1.81)<1e-8);
  assert.equal(e.damage(near,65),true);
  assert.equal(near.hp,7);
  assert.equal(near.flash,1);
  assert.equal(e.damage(near,18),true);
  assert.equal(e.damage(near,18),false);
  assert.equal(e.pick(eye,dir).actor,far);
  assert.equal(e.remaining,1);
  e.tick(.2,player);
  assert.ok(near.fall>0&&near.fall<1);
  e.tick(.45,player);
  assert.equal(e.actors.length,1);
  e.start([[0,1]]);
  assert.equal(e.damage(far,145),false);
  e.tick(.6,player);
  e.damage(e.actors[0],145);
  assert.equal(e.tick(.7,player),0);
  assert.equal(e.remaining,0);
});

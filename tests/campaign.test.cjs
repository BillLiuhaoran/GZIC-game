'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const Encounter=require('../wushan/encounter.js');
const placeDepots=require('../wushan/depots.js');
require('../wushan/route.js');
require('../wushan/campaign.js');

function terrain(){
  const asset=name=>fs.readFileSync(path.join(__dirname,'../wushan/assets',name+'.js'),'utf8');
  const packed=asset('campus'),offset=JSON.parse(packed.slice('const areas='.length,packed.indexOf(';')))[0].obstacles;
  const bytes=Buffer.from(packed.split('wushanData="')[1].split('"')[0],'base64');
  const blocked=zlib.gunzipSync(bytes).subarray(offset);
  return vm.runInNewContext(asset('scene')+'\n'+asset('terrain')+'\n({free,floorZ,landmarks})',{blocked});
}

const Survival=require('../wushan/survival.js');
const {free,floorZ,landmarks}=terrain();
function setup(){
  const wave=new Encounter(free,floorZ,()=>.421);
  const c=new Campaign(free,floorZ,wave);
  wave.free=(x,y)=>c.open(x,y);
  const ground=(x,y)=>floorZ(x,y)-1.84;
  const gate=placeDepots(landmarks.slice(0,1),p=>p.slice(2),free,floorZ,ground)[0];
  const supplies=new Survival();
  supplies.place(landmarks[0].slice(2),ground);
  c.placeStations(gate,ground);
  c.addRecovery(supplies,ground);
  return {c,wave,supplies};
}
function pos(s){
  const [x,y]=Campaign.at(s);
  return {x,y,z:floorZ(x,y)};
}

test('junctions have layered barriers and directional signs, no ground arrows; supplies remain reachable',()=>{
  const {c,supplies}=setup();
  assert.equal(c.stations.length,8);
  for(const {point:[x,y]} of c.stations){
    const nearby=supplies.drops.filter(a=>Math.hypot(a.point[0]-x,a.point[1]-y)<3&&!a.item.profile.throwable);
    assert.deepEqual(nearby.map(a=>a.item.type).sort(),['bun','milk','noodles']);
    for(const drop of nearby){
      assert(c.open(...drop.point));
      assert(supplies.collect(drop));
      assert(!supplies.collect(drop));
      assert(supplies.drops.includes(drop));
      supplies.bag[drop.item.type]=0;
    }
  }
  const props=c.routeProps.filter(a=>a.fork!==undefined);
  const signs=c.routeProps.filter(a=>a.junction!==undefined);
  assert.equal(props.length+signs.length+1,c.routeProps.length);
  const forks=new Set(props.map(o=>o.fork));
  assert(forks.size>=48);
  for(const id of forks){
    const cluster=props.filter(o=>o.fork===id);
    assert(cluster.length>=6,'sparse roadblock '+id);
    assert(new Set(cluster.map(o=>o.item.type)).size>=3);
  }
  for(const o of props){
    assert(['wreck','bags','wall','block'].includes(o.item.type));
    assert(!c.canMove(...o.point));
    assert(props.some(b=>b.fork===o.fork&&b!==o&&Math.hypot(o.point[0]-b.point[0],o.point[1]-b.point[1])<6));
  }
  assert(signs.length>=40);
  assert.equal(new Set(signs.map(o=>o.item.type)).size,5);
  for(const o of signs){
    const [x,y]=o.point,[a,b]=Campaign.at(o.junction-22);
    const [cx,cy]=Campaign.at(o.junction),[dx,dy]=Campaign.at(o.junction+22);
    assert((x-a)*o.s+(y-b)*o.c>0,'backwards board '+o.junction);
    const right=(dx-cx)*o.c-(dy-cy)*o.s;
    const forward=(dx-cx)*o.s+(dy-cy)*o.c;
    const angle=Math.atan2(right,forward);
    if(o.item.type==='signAhead')assert(Math.abs(angle)<.38);
    else assert.equal(o.item.type.at(-1),angle<0?'L':'R');
    assert(!c.canMove(x,y));
  }
  const nodes=CampusLine.points;
  for(let i=1;i<nodes.length;i++){
    const [x,y]=nodes[i-1],dx=nodes[i][0]-x,dy=nodes[i][1]-y;
    const n=Math.max(Math.abs(dx),Math.abs(dy))*2;
    for(let j=0;j<=n;j++)assert(c.canMove(x+dx*j/n,y+dy*j/n));
  }
  // An open point far from the current route segment stays accessible.
  assert(c.canMove(...Campaign.at(2000)));
});

test('proximity triggers once, advances with survivors and follows the current view for later groups',()=>{
  const {c,wave}=setup();
  const p=pos(CampusLine.distance.bike);
  c.tick(.1,p,0);
  assert.equal(wave.remaining,4);
  assert(wave.actors.every(a=>a.y<p.y));
  c.tick(.1,p,0);
  assert.equal(wave.remaining,4);
  const q=pos(CampusLine.distance.zhongshan);
  assert(c.canMove(q.x,q.y));
  c.tick(.1,q,Math.PI/2);
  assert.equal(c.stage.id,4);
  assert.equal(wave.remaining,10);
  assert(wave.actors.slice(4).every(a=>a.x<q.x));
  const r=pos(CampusLine.distance.hall);
  c.tick(.1,r,Math.PI);
  assert.equal(wave.remaining,15);
  assert(wave.actors.slice(10).every(a=>a.y>r.y));
  c.tick(12.1,r,-Math.PI/2);
  assert.equal(wave.remaining,21);
  assert(wave.actors.slice(15).every(a=>a.x>r.x));
  assert.equal(c.kills,0);
});

test('run past every encounter, keep survivors through retry and require final clear',()=>{
  const {c,wave}=setup();
  for(const stage of Campaign.stages.slice(1,-1)){
    c.tick(18,pos(stage.s),0);
    assert(wave.remaining<=Encounter.levels.normal.cap);
  }
  assert.equal(c.phase,'ready');
  const left=wave.remaining;
  assert(left>0);
  c.restart();
  assert.equal(wave.remaining,left);
  const player=pos(Campaign.total);
  c.useSignal(player);
  assert(c.canMove(...Campaign.at(2000)));
  assert(!c.interactable(player));
  let checked=false;
  for(let i=0;i<90 && c.engaged;i++){
    if(c.phase==='rest'){
      c.tick(14.99,player);
      assert.equal(c.phase,'rest');
      c.tick(.02,player);
      continue;
    }
    if(c.round===2&&!checked){
      const live=wave.actors.filter(a=>a.hp);
      for(const a of live.slice(1))wave.damage(a,a.hp);
      c.tick(.1,player);
      c.useSignal(player);
      assert.equal(c.phase,'fight');
      assert.equal(wave.remaining,1);
      checked=true;
    }
    for(const a of wave.actors)wave.damage(a,a.hp);
    wave.tick(.9,player);
    c.tick(1.1,player);
  }
  assert(checked);
  assert.equal(c.kills,left+12+16+20);
  assert.equal(c.phase,'extract');
  c.useSignal(player);
  assert.equal(c.phase,'complete');
});

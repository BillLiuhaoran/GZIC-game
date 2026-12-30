'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const Encounter=require('../wushan/encounter.js');
const Survival=require('../wushan/survival.js');
const {Gear,findDrop}=require('../wushan/gear.js');
const createPicker=require('../wushan/pick.js');
require('../wushan/route.js');
require('../wushan/campaign.js');
require('../wushan/storyloot.js');

test('story loot is finite and reachable from the route through the actual scene',()=>{
  const asset=name=>fs.readFileSync(path.join(__dirname,'../wushan/assets',name+'.js'),'utf8');
  const packed=asset('campus'),meta=JSON.parse(packed.slice('const areas='.length,packed.indexOf(';')))[0];
  const bytes=Buffer.from(packed.split('wushanData="')[1].split('"')[0],'base64');
  const raw=zlib.gunzipSync(bytes),blocked=raw.subarray(meta.obstacles);
  const {free,floorZ}=vm.runInNewContext(asset('scene')+'\n'+asset('terrain')+'\n({free,floorZ})',{blocked});
  const pick=createPicker(raw.buffer,meta);
  const ground=(x,y)=>{
    const z=floorZ(x,y),surface=pick([x,y,z],[0,0,-1],16/9);
    return surface && Math.abs(surface.point[2]-z+1.84)<.5 ? surface.point[2] : z-1.84;
  };
  const wave=new Encounter(free,floorZ),c=new Campaign(free,floorZ,wave);
  wave.free=(x,y)=>c.open(x,y);
  const gear=new Gear([]),supplies=new Survival();
  const depots=placeStoryLoot(c,gear,supplies,ground);
  const loot=gear.drops.concat(supplies.drops,depots);
  assert.deepEqual(gear.slots,[null,null]);
  assert.equal(depots.length,18);
  assert.deepEqual(loot.filter(d=>d.s<100).map(d=>d.item.type),['dual']);
  assert.equal(gear.drops.filter(d=>d.item.type==='dual').length,1);
  assert(gear.drops.every(d=>d.autoStow));
  assert(!loot.some(d=>d.restock));
  for(const type of ['standard','range','charge','axe',...Object.keys(Survival.items)]){
    const same=loot.filter(d=>d.item.type===type);
    assert(same.some(a=>same.some(b=>Math.hypot(a.point[0]-b.point[0],a.point[1]-b.point[1])>100)),type);
  }
  for(const depot of depots){
    const set=new Set(supplies.drops.filter(d=>Math.hypot(depot.point[0]-d.point[0],depot.point[1]-d.point[1])<5)
      .map(d=>d.item.type).filter(t=>!Survival.items[t].throwable));
    assert(set.size>=1 && set.size<=3);
    if(depot===depots.at(-1))assert.equal(set.size,3);
  }
  const errors=[];
  for(const drop of loot){
    const [x,y]=Campaign.at(drop.s),eye=[x,y,floorZ(x,y)];
    const delta=drop.point.map((n,i)=>n-eye[i]),len=Math.hypot(...delta),dir=delta.map(n=>n/len);
    assert(wave.pathFree({x,y,z:eye[2]-1.84},{x:drop.point[0],y:drop.point[1]},Math.hypot(...delta.slice(0,2))));
    const first=findDrop(loot.concat(c.goals,c.extras),eye,dir,()=>pick(eye,dir,16/9));
    if(first!==drop)errors.push([drop.s,drop.item.type,first?.item.type]);
  }
  assert.deepEqual(errors,[]);
});

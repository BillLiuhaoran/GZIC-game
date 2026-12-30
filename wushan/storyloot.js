// Story-only, finite pickups. Distances are offsets from fictional journal entries.
(() => {
  'use strict';
  const caches={
    fuse:     [['standard',-78,-1],['axe',-32,1],['lure',17,-1],['range',54,1]],
    coil:     [['axe',-72,-1],['charge',-53,1],['flame',-24,-1],['standard',21,1]],
    terminal: [['range',-67,1],['lure',-39,-1],['charge',-17,1],['flame',24,-1],['axe',48,1]],
    shuttle:  [['standard',-166,1],['lure',-153,-1],['axe',-140,1],
               ['charge',-108,-1],['range',-92,1],['flame',-76,-1]]
  };

  function placeStoryLoot(campaign,gear,supplies,ground){
    const {floor,wave,goals}=campaign;
    const stations=[],weapons=[],items=[];
    const [sx,sy]=Campaign.at(0);
    const weapon=(type,point,s)=>weapons.push({item:new PulseState(type),point,s,autoStow:true});
    const dx=sx+1.65,dy=sy+3.35;
    weapon('dual',[dx,dy,ground(dx,dy)+.27],0);

    function place(type,along,side,station=null){
      const depot=type==='depot';
      // Prefer the outer edges for loot and the inner shoulder for refill stations.
      const offsets=depot?[1.5,1,.65]:station?[2.6,1.7,1,.65]:[4.85,4.1,3.45,2.7];
      for(const delta of [0,2,-2,4,-4,7,-7,10,-10]){
        const s=along+delta,[x,y]=Campaign.at(s);
        const [ax,ay]=Campaign.at(s-3),[bx,by]=Campaign.at(s+3);
        const angle=Math.atan2(bx-ax,by-ay);
        for(const off of offsets)for(const sign of [side,-side]){
          const u=x+Math.cos(angle)*off*sign,v=y-Math.sin(angle)*off*sign;
          const near=({point:[a,b]},r)=>Math.hypot(a-u,b-v)<r;
          if(station&&!near(station,5))continue;
          if(goals.some(g=>near(g,11.5)) || campaign.extras.some(e=>near(e,4)) ||
             stations.concat(weapons,items).some(d=>near(d,station?1.5:7)))continue;
          const z=floor(u,v);
          if(Math.abs(z-floor(x,y))>.25 || !wave.pathFree({x,y,z:floor(x,y)-1.84},{x:u,y:v},off))continue;
          const supported=(a,b)=>campaign.open(a,b)&&Math.abs(floor(a,b)-z)<.16;
          if(![-.6,0,.6].every(i=>[-.42,0,.42].every(j=>supported(u+i,v+j))))continue;
          const point=[u,v,ground(u,v)+(depot?.76:.27)];
          if(depot){
            stations.push({depot:true,s,key:'story-'+s,point,size:[.4,.4,.76],
              item:{type,profile:{name:'弹药补给',color:'#aaff5c'}}});
          }else if(Object.hasOwn(Survival.items,type)){
            items.push({...supplies.makeDrop(type,point,false),s});
          }else weapon(type,point,s);
          return;
        }
      }
      throw Error('无可达的任务补给位置 '+type+' / '+along);
    }

    const recovery=['bun','milk','noodles'];
    Campaign.ammoStops.forEach((s,i)=>{
      const side=i%2?1:-1;
      place('depot',s,side);
      const station=stations.at(-1);
      const count=i===Campaign.ammoStops.length-1?3:i<4?1:1+i%3;
      for(let j=0;j<count;j++){
        place(recovery[(i+j)%3],station.s+[-2,2,0][j],j===2?-side:side,station);
      }
    });
    for(const {type,s} of Campaign.stages){
      for(const [item,offset,side] of caches[type]||[])place(item,s+offset,side);
    }
    gear.slots=[null,null];
    gear.index=0;
    gear.drops=weapons;
    supplies.drops=items;
    campaign.stations=stations;
    return stations;
  }
  globalThis.placeStoryLoot=placeStoryLoot;
})();

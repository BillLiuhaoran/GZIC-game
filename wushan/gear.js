// Trial stands restock immediately. Field drops exchange the actual inventory objects.
(() => {
  'use strict';
  const Pulse = globalThis.PulseState || require('./pulse.js');
  const reach = 5.5, downTime = .24, upTime = .29;
  // Rows use a map anchor, forward/right offsets, and a fictional supply area.
  const layouts = {
    test: [
      ['standard','gate',4.5,-2.59,'试用区'],
      ['range','gate',4.5,-1.33,'试用区'],
      ['charge','gate',4.5,-.07,'试用区'],
      ['dual','gate',2.65,-1.92,'试用区'],
      ['axe','gate',2.65,-.62,'试用区']
    ],
    field: [
      ['standard','court',4,0,'雾灯站'],
      ['range','hilltop',4,0,'回声台'],
      ['charge','field',4,0,'流萤港']
    ]
  };

  function placeDrops(layout,anchor,ground) {
    return layouts[layout].map(([type,key,forward,right,area])=>{
      const [x,y,yaw] = anchor(key);
      const s=Math.sin(yaw), c=Math.cos(yaw);
      const px=x+s*forward+c*right, py=y+c*forward-s*right;
      return {area,key,point:[px,py,ground(px,py)+.27],item:new Pulse(type),restock:layout==='test'};
    });
  }

  // A compact box follows the visible model. Reject intervening scene geometry.
  function findDrop(drops,eye,dir,obstacle) {
    let nearest=null, distance=reach;
    for(const drop of drops) {
      const delta=drop.point.map((value,i)=>value-eye[i]);
      if(Math.hypot(...delta)>reach)continue;
      let enter=0, leave=distance;
      for(let i=0;i<3;i++) {
        const size=(drop.size||[.56,.31,.26])[i];
        if(Math.abs(dir[i])<1e-8) {
          if(Math.abs(delta[i])>size) {leave=-1;break;}
        } else {
          const a=(delta[i]-size)/dir[i], b=(delta[i]+size)/dir[i];
          enter=Math.max(enter,Math.min(a,b));
          leave=Math.min(leave,Math.max(a,b));
        }
      }
      if(enter<=leave && enter<distance) {nearest=drop;distance=enter;}
    }
    if(!nearest)return null;
    const surface=obstacle();
    return surface && surface.distance<distance-.005 ? null : nearest;
  }

  // Look for clear, reachable ground in front. Never move a stand to make room.
  function dropPoint(player,yaw,drops,free,floorZ,ground,visible){
    for(const distance of [2.2,1.35,3.25]){
      for(const turn of [0,.6,-.6,1.2,-1.2,1.8,-1.8,Math.PI]){
        const dx=Math.sin(yaw+turn)*distance,dy=Math.cos(yaw+turn)*distance;
        const x=player.x+dx,y=player.y+dy;
        if(drops.some(d=>Math.hypot(d.point[0]-x,d.point[1]-y)<1.24))continue;
        let z=floorZ(player.x,player.y),clear=true;
        const steps=Math.ceil(distance/.16);
        for(let i=1;i<=steps;i++){
          const px=player.x+dx*i/steps,py=player.y+dy*i/steps,next=floorZ(px,py);
          if(!free(px,py)||Math.abs(next-z)>.36){clear=false;break;}
          z=next;
        }
        if(!clear||!free(x-.45,y)||!free(x+.45,y)||!free(x,y+.24)||!free(x,y-.24))continue;
        const surface=ground(x,y);
        if(!Number.isFinite(surface))continue;
        const point=[x,y,surface+.27];
        if(!visible||visible(point))return point;
      }
    }
    return null;
  }

  class Gear {
    constructor(drops,audio,onShot) {
      this.drops=drops;
      this.audio=audio;
      this.onShot=onShot;
      this.slots=[new Pulse(),null];
      this.index=0;
      this.swap=null;
      this.held=this.scoped=false;
      this.power=0;
    }
    get current(){return this.slots[this.index];}
    get busy(){return !!this.swap || !!this.current?.reloading;}
    get lens(){return this.scoped?21*this.current.profile.zoom:21;}
    get lower(){
      if(!this.swap)return 0;
      const t=this.swap.time;
      const p=t<downTime ? t/downTime : 1-(t-downTime)/upTime;
      return p*p*(3-2*p);
    }
    cancel(){
      if(this.held && this.current?.profile.chargeTime)this.audio.chargeStop();
      this.held=false;
      this.power=0;
      this.scoped=false;
    }
    toggleScope(){
      if(this.busy || !this.current?.profile.zoom)return false;
      this.scoped=!this.scoped;
      return true;
    }
    select(index) {
      if(this.busy || index===this.index || (index!==0&&index!==1))return false;
      this.cancel();
      if(this.current)this.audio.holster(this.current.type);
      this.swap={index,time:0};
      return true;
    }
    cycle(){
      if(!this.slots[0]||!this.slots[1])return false;
      return this.select(1-this.index);
    }
    pickup(drop){
      const i=this.drops.indexOf(drop);
      if(this.busy || i<0)return false;
      this.cancel();
      const old=this.current, incoming=drop.item;
      this.slots[this.index]=incoming;
      const other=1-this.index;
      const stow=old && !this.slots[other] && (drop.restock || drop.autoStow);
      if(stow)this.slots[other]=old;
      if(drop.restock)drop.item=new Pulse(incoming.type);
      else if(old && !stow)drop.item=old;
      else this.drops.splice(i,1);
      this.swap={index:this.index,time:downTime};
      this.audio.draw(incoming.type);
      return true;
    }
    discard(point,autoStow=false){
      if(!point || this.busy || !this.current)return false;
      this.cancel();
      this.drops.push({point,item:this.current,autoStow});
      this.audio.holster(this.current.type);
      this.slots[this.index]=null;
      return true;
    }
    refill(){
      if(this.busy || this.held)return false;
      for(const item of this.slots){
        if(!item || item.profile.infinite)continue;
        item.rounds=item.profile.capacity;
        item.stock=item.profile.stock;
      }
      return this.slots.some(Boolean);
    }
    reload(){
      if(!this.current || this.busy || !this.current.reload())return false;
      this.cancel();
      return true;
    }
    press(){
      if(!this.current || this.busy || this.held)return false;
      if(!this.current.rounds){
        this.audio.empty();
        this.reload();
        return false;
      }
      const profile=this.current.profile;
      if(profile.chargeTime){
        this.held=true;
        this.audio.chargeStart(profile.chargeTime);
        return true;
      }
      this.held=!!profile.automatic;
      return this.emit();
    }
    release(){
      if(!this.held)return false;
      const charged=this.power>=1;
      if(this.current.profile.chargeTime)this.audio.chargeStop();
      this.held=false;
      this.power=0;
      return charged && this.emit();
    }
    emit(){
      if(this.busy || !this.current?.fire())return false;
      this.audio.shot(this.current.type);
      this.onShot(this.current);
      if(!this.current.rounds) {
        const keepHeld=this.current.profile.automatic && this.held;
        this.held=this.reload() && !!keepHeld;
      }
      return true;
    }
    tick(dt){
      for(const {item} of this.drops)if(item.cooldown>0)item.tick(dt);
      let justLoaded=false;
      for(const item of this.slots) {
        if(item?.tick(dt,cue=>this.audio[cue](item.type)))justLoaded=true;
      }
      if(this.swap){
        const t=this.swap.time;
        this.swap.time+=dt;
        if(t<downTime && this.swap.time>=downTime){
          this.index=this.swap.index;
          if(this.current)this.audio.draw(this.current.type);
        }
        if(this.swap.time>=downTime+upTime)this.swap=null;
        return;
      }
      if(!this.held || this.busy || justLoaded)return;
      const p=this.current.profile;
      if(p.chargeTime)this.power=Math.min(1,this.power+dt/p.chargeTime+1e-12);
      else if(p.automatic && !this.current.cooldown)this.emit();
    }
  }
  Object.assign(globalThis,{Gear,placeDrops,findDrop,dropPoint});
  if(typeof module!=='undefined' && module.exports)module.exports={Gear,placeDrops,findDrop,dropPoint};
})();

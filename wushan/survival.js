// Local trial inventory. Supplies do not occupy either equipment slot.
(() => {
  'use strict';
  const items = {
    bun: {name:'陶吉吉包', category:'血包', color:'#ff827b', floor:.8, useTime:1.05},
    milk: {name:'华农学士酸牛奶', category:'抗生素', color:'#68ecf8', heal:15, useTime:1.25},
    noodles: {name:'遇见小面', category:'激素', color:'#ffca53', heal:5, multiplier:1.3, duration:60, useTime:1.4},
    lure: {name:'诱饵弹',category:'吸引 · 5 秒后爆发',color:'#62f4ff',throwable:true,useTime:.62,life:5,radius:5.5,damage:165},
    flame: {name:'燃烧瓶',category:'持续灼烧',color:'#ffa34a',throwable:true,useTime:.62,life:7,radius:4,damage:36}
  };
  class Survival {
    static items = items;
    constructor(max=100) {
      this.max=this.hp=max;
      this.haste=0;
      this.bag={bun:0,milk:0,noodles:0};
      this.belt={lure:0,flame:0};
      this.drops=[];
      this.held=null;
      this.useElapsed=null;
    }
    place([x,y,az],ground) {
      const s=Math.sin(az),c=Math.cos(az);
      this.drops=Object.keys(items).map((type,i)=>{
        const front=items[type].throwable?2.65:4.45;
        const r=type==='lure'?.63:type==='flame'?1.8:1+i*.83;
        const px=x+front*s+r*c,py=y+front*c-r*s;
        return this.makeDrop(type,[px,py,ground(px,py)+.27],true);
      });
    }
    makeDrop(type,point,restock){
      return {supply:true,item:{type,profile:items[type]},size:[.34,.25,.3],point,restock};
    }
    inventory(type){return items[type]?.throwable?this.belt:this.bag;}
    discard(point){
      if(!point || !this.held || this.consuming || !this.inventory(this.held)[this.held])return false;
      this.drops.push(this.makeDrop(this.held,point,false));
      this.inventory(this.held)[this.held]=0;
      this.stow();
      return true;
    }
    collect(drop) {
      const index=this.drops.indexOf(drop);
      if(index<0 || this.inventory(drop.item.type)[drop.item.type]!==0)return false;
      if(!drop.restock)this.drops.splice(index,1);
      this.inventory(drop.item.type)[drop.item.type]=1;
      return true;
    }
    hurt(amount) {this.hp=Math.max(0,this.hp-amount);}
    get consuming(){return this.useElapsed!==null;}
    get progress(){return this.consuming?this.useElapsed/items[this.held].useTime:0;}
    select(type) {
      if(this.consuming || !Object.hasOwn(items,type) || !this.inventory(type)[type])return false;
      this.held=type;
      return true;
    }
    stow() {
      this.held=null;
      this.useElapsed=null;
    }
    consume() {
      if(!this.held || this.consuming || !this.hp || !this.inventory(this.held)[this.held])return false;
      // Even an ineffective heal plays the gesture. Return whether an item was spent.
      // A throw is committed on release. Only the follow-through is timed.
      this.useElapsed=items[this.held].throwable ? .46*items[this.held].useTime : 0;
      return this.use(this.held);
    }
    use(type) {
      const p=items[type];
      if(!p || !this.hp || !this.inventory(type)[type])return false;
      if(p.throwable){this.belt[type]--;return true;}
      const next=p.floor?Math.max(this.hp,Math.round(this.max*p.floor)):Math.min(this.max,this.hp+p.heal);
      // Preserve an ineffective heal. A bowl can still grant speed at full health.
      if(next===this.hp && !p.duration)return false;
      this.hp=next;
      if(p.duration)this.haste=p.duration;
      this.inventory(type)[type]--;
      return true;
    }
    get multiplier(){return this.haste>0?items.noodles.multiplier:1;}
    get fullStamina(){return this.haste>0;}
    tick(dt){
      if(!(dt>0))return;
      this.haste=Math.max(0,this.haste-dt);
      if(this.haste<1e-8)this.haste=0;
      if(this.consuming){
        this.useElapsed+=dt;
        if(this.useElapsed+1e-8>=items[this.held].useTime)this.stow();
      }
    }
  }
  globalThis.Survival=Survival;
  if(typeof module!=='undefined' && module.exports)module.exports=Survival;
})();

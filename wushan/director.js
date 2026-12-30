// The same finite population budget drives the story and local practice.
(() => {
  'use strict';
  const elites=['caller','leaper','heavy'];
  const profiles={
    easy:  {weights:[82,12,5,1],cooldown:12,eliteCap:2,rest:15},
    normal:{weights:[69,16,12,3],cooldown:8,eliteCap:3,rest:12},
    hard:  {weights:[54,21,19,6],cooldown:5,eliteCap:5,rest:9}
  };
  function seeded(seed){
    let state=seed>>>0;
    return ()=>{
      state=(Math.imul(1664525,state)+1013904223)>>>0;
      return state/4294967296;
    };
  }
  class Director {
    static seeded=seeded;
    constructor(wave,story=null){
      this.wave=wave;
      this.story=story;
      this.level=wave.constructor.levels[wave.level];
      this.config=profiles[wave.level];
      this.pressure=this.cooldown=this.heavyDelay=this.debt=this.cycle=0;
      this.phase='build';
      this.node=-1;
      if(story)this.advance(story.index);
    }
    advance(index){
      if(index===this.node)return;
      this.node=index;
      this.phase='build';
      this.wave.next=1.5;
      this.shelter=3.5;
      this.feature=index===2?'caller':index===3?'leaper':null;
      this.built=false;
    }
    safe(x,y){
      if(!this.story)return false;
      const near=(p,r)=>Math.hypot(x-p[0],y-p[1])<r;
      return !this.node || this.story.phase==='complete' || near(this.story.goals[0].point,14) ||
        this.story.stations.some(s=>near(s.point,7)) || this.story.goals.some(g=>near(g.point,5));
    }
    // Reserve the stadium for one announced encounter, never an ambient heavy.
    finale(player){
      if(!this.permitted(player)||this.story.phase!=='warning')return null;
      const {wave}=this;
      if(wave.actors.length>=this.level.cap){
        const i=wave.actors.findIndex(a=>!a.hp||wave.unseen(player,a.x,a.y)&&Math.hypot(a.x-player.x,a.y-player.y)>25);
        if(i<0)return null;
        wave.actors.splice(i,1);
      }
      if(!wave.spawn(player,1,'heavy'))return null;
      return wave.actors.at(-1);
    }
    permitted(player){
      return !(this.shelter>0 || this.safe(player.x,player.y));
    }
    allowed(player,x,y){
      return !this.safe(x,y) && this.wave.unseen(player,x,y);
    }
    choose(){
      const {wave,config}=this;
      const live=wave.actors.filter(a=>a.hp && a.kind!=='walker');
      if(this.cooldown>0 || live.length>=config.eliteCap)return 'walker';
      const unlocked=this.story?Math.min(2,this.node-1):Math.min(3,1+Math.floor(wave.number/2));
      const heavy=unlocked>=3 && this.phase==='peak' && this.heavyDelay<=0 &&
        !live.some(a=>a.kind==='heavy');
      if(this.feature && (this.feature!=='heavy'||heavy))return this.feature;
      // A rare heavy is guaranteed on a later practice crest, even with unlucky rolls.
      if(!this.story && heavy && this.cycle%3===1)return 'heavy';
      const roll=wave.random()*100;
      let sum=config.weights[0];
      for(let i=0;i<unlocked;i++){
        if(roll<sum)return 'walker';
        sum+=config.weights[i+1];
        if(roll<sum)return i===2&&!heavy?'walker':elites[i];
      }
      return 'walker';
    }
    dispatch(player){
      const {wave,level}=this;
      wave.actors=wave.actors.filter(a=>a.lure?.life>0||Math.hypot(a.x-player.x,a.y-player.y)<80);
      let amount=level.min+Math.floor(wave.random()*(level.max-level.min+1));
      if(this.story && this.node===1)amount=Math.ceil(amount*.55);
      // Called helpers borrow against the next grant. No stored spawn backlog.
      const cost=Math.min(amount,this.debt);
      amount-=cost;this.debt-=cost;
      if(!amount)return 0;
      const kind=this.choose();
      const count=wave.spawn(player,amount,kind);
      if(count){
        wave.number++;
        if(kind!=='walker'){
          this.cooldown=this.config.cooldown;
          if(kind===this.feature)this.feature=null;
          if(kind==='heavy')this.heavyDelay=65;
        }
      }
      return count;
    }
    call(player){
      if(this.story?.finale || !this.permitted(player)||this.debt || this.phase==='fade'||this.phase==='rest')return;
      this.debt+=this.wave.spawn(player,2,'walker');
    }
    begin(player){
      const count=this.dispatch(player);
      this.built=true;
      this.wave.next=this.level.interval;
      return count>0;
    }
    tick(dt,player,loss){
      const {wave}=this;
      if(this.story)this.advance(this.story.index);
      this.shelter=Math.max(0,(this.shelter||0)-dt);
      this.cooldown=Math.max(0,this.cooldown-dt);
      this.heavyDelay=Math.max(0,this.heavyDelay-dt);
      const close=wave.actors.filter(a=>a.hp && Math.hypot(a.x-player.x,a.y-player.y)<5).length;
      this.pressure=Math.max(0,Math.min(1,this.pressure+loss*.027+dt*(close?Math.min(.3,.055*close):-.16)));
      if(this.story?.finale || !this.permitted(player))return;
      wave.next=Math.max(0,wave.next-dt);
      if(this.phase==='fade'){
        if(wave.next>0 && (close || this.pressure>.32))return;
        this.phase='rest';wave.next=this.config.rest;
        return;
      }
      if(this.phase==='rest'){
        if(wave.next>0)return;
        this.phase='build';this.cycle++;
      }
      if(this.phase==='peak'){
        if(wave.next>0)return;
        this.phase='fade';wave.next=8;
        return;
      }
      if(wave.next>1e-8 && this.pressure<.78)return;
      const peak=this.pressure>=.78 || this.built;
      if(peak)this.phase='peak';
      const count=this.dispatch(player);
      if(peak){
        this.built=false;
        wave.next=4;
      }else{
        this.built=true;
        wave.next=count?this.level.interval:2;
      }
    }
  }
  globalThis.Director=Director;
  if(typeof module!=='undefined'&&module.exports)module.exports=Director;
})();

// Short-lived game effects. Flight, attraction and damage pause with play.
(() => {
  'use strict';
  const stepTime=.01, speed=24, lift=8.5, gravity=19;
  class Fields {
    constructor(wave,audio,free,floorZ){
      Object.assign(this,{wave,audio,free,floorZ});
      this.clear();
    }
    clear(){
      this.flying=[];
      this.zones=[];
    }
    get active(){return this.flying.length || this.zones.length;}
    get models(){
      return this.flying.concat(this.zones.filter(z=>z.type==='lure'));
    }
    area(point,radius,damage){
      const [x,y,z]=point;
      for(const a of this.wave.actors){
        // Measure to the closest height on the standing body.
        const base=a.z+(a.lift||0);
        const dz=Math.max(0,base-z,z-base-(a.kind==='heavy'?2.45:1.81));
        if(a.hp && Math.hypot(a.x-x,a.y-y,dz)<=radius)this.wave.damage(a,damage);
      }
    }
    burst(type,point,profile){
      this.area(point,profile.radius,profile.damage);
      this.zones.push({type,point,radius:profile.radius,age:0,life:.42});
    }
    projectile(type,player,dir){
      const point=[player.x,player.y,player.eyeZ-.14];
      return {air:true,item:{type},point,v:[dir[0]*speed,dir[1]*speed,dir[2]*speed+lift],time:0};
    }
    // The marker and the live prop use identical steps, including wall stops.
    advance({point,v}){
      const x=point[0]+v[0]*stepTime,y=point[1]+v[1]*stepTime;
      if(!this.free(x,y)||this.floorZ(x,y)-1.84>point[2]+.1){
        v[0]=v[1]=0;v[2]=Math.min(0,v[2]);
      }else{point[0]=x;point[1]=y;}
      v[2]-=gravity*stepTime;
      point[2]+=v[2]*stepTime;
      const floor=this.floorZ(point[0],point[1])-1.84;
      return point[2]<=floor+.17?floor:null;
    }
    preview(type,player,dir){
      const ball=this.projectile(type,player,dir);
      for(let i=0;i<500;i++){
        const floor=this.advance(ball);
        if(floor!==null)return {type,point:[ball.point[0],ball.point[1],floor+.12]};
      }
      return null;
    }
    launch(type,player,dir){
      this.flying.push(this.projectile(type,player,dir));
      this.audio.action('toss');
    }
    land(ball,ground){
      const {item,point}=ball,type=item.type,p=Survival.items[type];
      const [x,y]=point;
      const z={air:true,item,type,x,y,point:[x,y,ground+.17],radius:p.radius,age:0,life:p.life,next:.7};
      this.zones.push(z);
      if(type==='lure'){
        // Only the living population present at landing follows this beacon.
        for(const a of this.wave.actors)if(a.hp){a.lure=z;a.rest=0;a.strike=0;}
      }
      this.audio.action(type,z.point);
    }
    tick(dt){
      for(let i=this.zones.length-1;i>=0;i--){
        const z=this.zones[i],step=Math.min(dt,z.life);
        z.age+=step;z.life-=step;
        if(z.type==='flame')this.area(z.point,z.radius,Survival.items.flame.damage*step);
        if(z.life<=1e-8){
          this.zones.splice(i,1);
          if(z.type==='lure'){
            z.life=0;
            this.burst('pop',z.point,Survival.items.lure);
            this.audio.action('pop',z.point);
          }
        }else if(z.item && z.age>=z.next){
          this.audio.action(z.type==='lure'?'ping':'crackle',z.point);
          z.next+=z.type==='lure'?Math.max(.16,z.life*.22):.55;
        }
      }
      for(let i=this.flying.length-1;i>=0;i--){
        const ball=this.flying[i];
        ball.time+=dt;
        while(ball.time>=stepTime){
          ball.time-=stepTime;
          const floor=this.advance(ball);
          if(floor!==null){
            this.flying.splice(i,1);
            this.land(ball,floor);
            break;
          }
        }
      }
    }
  }
  globalThis.Fields=Fields;
})();

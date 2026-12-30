// All five appearances share the same rules, hit volume and animation clock.
(() => {
  'use strict';
  const EYE=1.84, STEP=.36, SPEED=5.6, HEALTH=72;
  const REACH=1.35, REST=.9, GRACE=.6, LOSS=8;
  const NEAR=9, FAR=17, SEPARATION=1.3;
  const clearance=[[.4,0],[-.4,0],[0,.4],[0,-.4],[.29,.29],[.29,-.29],[-.29,.29],[-.29,-.29]];
  const turns=[0,.44,.88,1.23,Math.PI/2,1.96,-.44,-.88,-1.23,-Math.PI/2,-1.96];

  // A common vertical capsule in world space. The caller supplies a unit ray
  // and the distance to the nearest static surface, so walls always win ties.
  function intersect(actor,eye,dir,limit){
    const radius=.32, low=radius, high=1.81-radius;
    const [dx,dy,dz]=dir, x=eye[0]-actor.x,y=eye[1]-actor.y,z=eye[2]-actor.z;
    const plane=dx*dx+dy*dy, projection=x*dx+y*dy;
    const disc=projection*projection-plane*(x*x+y*y-radius*radius);
    let distance=limit;
    if(plane>1e-10 && disc>=0){
      const t=(-projection-Math.sqrt(disc))/plane;
      if(t>0 && t<distance && z+t*dz>=low && z+t*dz<=high)distance=t;
    }
    for(const center of [low,high]){
      const h=z-center, dot=projection+h*dz;
      const gap=dot*dot-x*x-y*y-h*h+radius*radius;
      if(gap<0)continue;
      const t=-dot-Math.sqrt(gap);
      if(t>0 && t<distance)distance=t;
    }
    if(distance===limit)return null;
    const point=eye.map((n,i)=>n+dir[i]*distance);
    const height=point[2]-actor.z;
    const normal=[(point[0]-actor.x)/radius,(point[1]-actor.y)/radius,
      (height-Math.max(low,Math.min(high,height)))/radius];
    return {actor,kind:'walker',distance,point,normal};
  }

  class Encounter {
    static levels={
      easy:{name:'简单',min:3,max:5,interval:16,cap:12},
      normal:{name:'普通',min:6,max:9,interval:11,cap:22},
      hard:{name:'困难',min:11,max:16,interval:6,cap:36}
    };
    constructor(free,floorZ,random=Math.random){
      this.free=free;
      this.floorZ=floorZ;
      this.random=random;
      this.clear();
    }
    clear(){
      this.actors=[];this.grace=0;this.defeated=0;
      this.active=false;this.level=null;this.number=this.next=this.lastAdded=0;
    }
    add(x,y,look,yaw=Math.PI){
      this.actors.push({look,x,y,z:this.floorZ(x,y)-EYE,yaw,phase:0,time:0,
        hp:HEALTH,moving:false,wind:0,strike:0,rest:0,flash:0,fall:0,side:1});
    }
    start(points){
      this.clear();
      points.forEach(([x,y],i)=>{
        if(this.free(x,y))this.add(x,y,i%5);
      });
    }
    begin(level,player){
      if(!Object.hasOwn(Encounter.levels,level))return false;
      this.clear();
      this.level=level;
      this.spawn(player);
      if(!this.actors.length){this.clear();return false;}
      this.active=true;
      this.next=Encounter.levels[level].interval;
      return true;
    }
    spawn(player,requested,allowed,relocate=null){
      const {min,max,cap}=Encounter.levels[this.level];
      // Stragglers far outside this encounter should not fill the active cap.
      if(requested===undefined)this.actors=this.actors.filter(a=>Math.hypot(a.x-player.x,a.y-player.y)<80);
      // Avoid consecutive identical rolls when the cap and available space allow.
      const skip=min<max && this.lastAdded>=min && this.lastAdded<=max;
      let count=min+Math.floor(this.random()*(max-min+1-Number(skip)));
      if(skip && count>=this.lastAdded)count++;
      count=relocate?1:Math.min(cap-this.actors.length,requested??count);
      const phase=this.random()*Math.PI*2,look=Math.floor(this.random()*5);
      let added=0;
      // A golden-angle sweep spreads the candidates even along a narrow path.
      // Never trade away clearance or reachability to meet the requested count.
      for(let i=0;i<256&&added<count;i++){
        const az=phase+i*2.39996323, d=NEAR+this.random()*(FAR-NEAR);
        const x=player.x+Math.sin(az)*d,y=player.y+Math.cos(az)*d;
        if(allowed&&!allowed(x,y))continue;
        if(!this.free(x,y)||this.actors.some(a=>Math.hypot(a.x-x,a.y-y)<SEPARATION))continue;
        const z=this.floorZ(x,y)-EYE;
        if(clearance.some(([dx,dy])=>!this.free(x+dx,y+dy)||
          Math.abs(this.floorZ(x+dx,y+dy)-EYE-z)>STEP))continue;
        if(!this.pathFree({x,y,z},player,d))continue;
        if(relocate){
          Object.assign(relocate,{x,y,z,yaw:az+Math.PI,moving:false,blockedTime:0,push:null,strike:0});
        }else this.add(x,y,(look+added)%5,az+Math.PI);
        added++;
      }
      if(relocate)return added===1;
      this.lastAdded=added;
      if(added)this.number++;
      return added;
    }
    get remaining(){return this.actors.reduce((count,a)=>count+Number(a.hp>0),0);}
    pick(eye,dir,maxDistance=Infinity){
      let best=null;
      for(const a of this.actors){
        if(!a.hp)continue;
        const hit=intersect(a,eye,dir,best?.distance??maxDistance);
        if(hit)best=hit;
      }
      return best;
    }
    damage(a,amount){
      if(!this.actors.includes(a)||!a.hp||!Number.isFinite(amount)||amount<=0)return false;
      a.hp=Math.max(0,a.hp-amount);
      a.flash=1;
      if(!a.hp){this.defeated++;a.wind=a.strike=0;a.moving=false;}
      return true;
    }
    // Both generation and close contact require a traversable ground segment.
    pathFree(a,p,d){
      const count=Math.ceil(d/.1);
      let z=a.z;
      for(let i=1;i<=count;i++){
        const x=a.x+(p.x-a.x)*i/count,y=a.y+(p.y-a.y)*i/count;
        const next=this.floorZ(x,y)-EYE;
        if(!this.free(x,y)||Math.abs(next-z)>STEP)return false;
        z=next;
      }
      return true;
    }
    move(a,dt,dx,dy,d){
      // Neighbours push apart. Sidestep blocked cells, remembering which
      // side worked last so a flat wall does not cause left/right jitter.
      let vx=dx/(d||1),vy=dy/(d||1);
      for(const other of this.actors){
        if(other===a||!other.hp)continue;
        const x=a.x-other.x,y=a.y-other.y,r2=x*x+y*y;
        if(r2>=.94*.94||!r2)continue;
        const r=Math.sqrt(r2);
        const force=(.94-r)*4/r;
        vx+=x*force;vy+=y*force;
      }
      const heading=Math.atan2(vx,vy),stride=SPEED*dt;
      for(const angle of turns){
        const az=heading+angle*a.side;
        const x=a.x+Math.sin(az)*stride,y=a.y+Math.cos(az)*stride;
        if(!this.free(x,y))continue;
        const ground=this.floorZ(x,y)-EYE;
        if(Math.abs(ground-a.z)>STEP)continue;
        if(angle<0)a.side=-a.side;
        a.x=x;a.y=y;a.z=ground;
        a.moving=true;
        a.phase+=stride*4.1;
        return;
      }
    }
    inFront(a,player,yaw,reach,cosine){
      const x=a.x-player.x,y=a.y-player.y,d=Math.hypot(x,y);
      return a.hp>0 && d<=reach && Math.abs(a.z+EYE-player.z)<1.25 &&
        x*Math.sin(yaw)+y*Math.cos(yaw)>=d*cosine && this.pathFree(a,player,d);
    }
    shove(player,yaw){
      for(const a of this.actors){
        if(!this.inFront(a,player,yaw,3.4,.34))continue;
        const angle=Math.atan2(a.x-player.x,a.y-player.y);
        a.push={x:Math.sin(angle),y:Math.cos(angle),left:.38};
        a.strike=0;
        a.rest=.56;
      }
    }
    tick(dt,player,guardYaw=null){
      if(!(dt>0)||!Number.isFinite(dt))return 0;
      let loss=0;
      // Substeps are shorter than the half-metre cells of the campus mask.
      const elapsed=Math.min(1,dt),n=Math.ceil(elapsed*30),step=elapsed/n;
      for(let i=0;i<n;i++){
        this.grace=Math.max(0,this.grace-step);
        for(const a of this.actors){
          a.time+=step;
          a.flash=Math.max(0,a.flash-step/.16);
          a.strike=Math.max(0,a.strike-step/.28);
          a.moving=false;
          if(!a.hp){a.fall=Math.min(1,a.fall+step/.65);continue;}
          if(a.push){
            const push=a.push,dist=12*step*push.left/.38;
            const x=a.x+push.x*dist,y=a.y+push.y*dist;
            if(this.pathFree(a,{x,y},dist)){
              a.x=x;a.y=y;a.z=this.floorZ(x,y)-EYE;
            }
            push.left-=step;
            if(push.left<=0)a.push=null;
          }
          const lure=a.lure?.life>0?a.lure:null;
          const target=lure||player;
          const dx=target.x-a.x,dy=target.y-a.y;
          let d=Math.hypot(dx,dy);
          if(d>.001)a.yaw=Math.atan2(dx,dy);
          a.rest=Math.max(0,a.rest-step);
          if(a.rest>1e-9)continue;
          if(lure){
            if(d>.52)this.move(a,step,dx,dy,d);
            continue;
          }
          if(d>REACH || !this.pathFree(a,player,d)){
            this.move(a,step,dx,dy,d);
            d=Math.hypot(player.x-a.x,player.y-a.y);
            if(d>REACH || !this.pathFree(a,player,d))continue;
          }
          if(Math.abs(player.z-EYE-a.z)>.95)continue;
          if(guardYaw!==null && this.inFront(a,player,guardYaw,REACH,.34))continue;
          a.strike=1;a.rest=REST;
          if(this.grace<=1e-9){
            this.grace=GRACE;
            loss+=LOSS;
          }
        }
      }
      for(let i=this.actors.length-1;i>=0;i--){
        if(this.actors[i].fall>=1-1e-9)this.actors.splice(i,1);
      }
      // Keep the timer alive between waves, including after a full clear.
      if(this.active){
        this.next-=dt;
        if(this.next<=1e-9){
          this.spawn(player);
          const interval=Encounter.levels[this.level].interval;
          this.next=Math.abs(this.next)<1e-8?interval:interval+this.next%interval;
        }
      }
      return loss;
    }
  }
  globalThis.Encounter=Encounter;
  if(typeof module!=='undefined' && module.exports)module.exports=Encounter;
})();

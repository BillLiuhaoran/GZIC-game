// The five ordinary outfits share rules. Specials announce a committed action before resolving it.
(() => {
  'use strict';
  const EYE=1.84, STEP=.36, SPEED=5.6, HEALTH=72;
  const Pacing=globalThis.Director||require('./director.js');
  const types={
    walker:{hp:HEALTH,speed:SPEED},
    caller:{hp:118,speed:5.2,warn:1.6,range:18,rest:2.2,period:11},
    leaper:{hp:155,speed:7.6,warn:.9,range:15,rest:1.45,period:3.5,dash:18,duration:.59,hit:14},
    heavy:{hp:540,speed:4.6,warn:1.5,range:19,rest:2.5,period:4.8,dash:15,duration:1.1,hit:24}
  };
  const REACH=1.35, REST=.9, GRACE=.6, LOSS=8;
  const NEAR=9, FAR=17, SEPARATION=1.3;
  const clearance=[[.4,0],[-.4,0],[0,.4],[0,-.4],[.29,.29],[.29,-.29],[-.29,.29],[-.29,-.29]];
  const turns=[0,.44,.88,1.23,Math.PI/2,1.96,-.44,-.88,-1.23,-Math.PI/2,-1.96];

  // A common vertical capsule in world space. The caller supplies a unit ray
  // and the distance to the nearest static surface, so walls always win ties.
  function intersect(actor,eye,dir,limit){
    const radius=actor.kind==='heavy'?.52:.32, low=radius, high=(actor.kind==='heavy'?2.45:1.81)-radius;
    const [dx,dy,dz]=dir, x=eye[0]-actor.x,y=eye[1]-actor.y,z=eye[2]-actor.z-actor.lift;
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
    const height=point[2]-actor.z-actor.lift;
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
    constructor(free,floorZ,random=null,seed=Math.floor(Math.random()*4294967296)){
      this.free=free;
      this.floorZ=floorZ;
      this.seed=seed>>>0;
      this.source=random;
      this.yaw=this.pitch=0;
      this.clear();
    }
    clear(){
      this.actors=[];this.grace=0;this.defeated=0;
      this.active=false;this.level=null;this.number=this.next=0;
      this.director=null;this.random=this.source||Pacing.seeded(this.seed);
    }
    add(x,y,look,yaw=Math.PI,kind='walker'){
      this.actors.push({look,x,y,z:this.floorZ(x,y)-EYE,yaw,phase:0,time:0,
        kind,hp:types[kind].hp,state:'hunt',action:0,lift:0,wait:0,moving:false,wind:0,strike:0,rest:0,flash:0,fall:0,side:1});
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
      this.director=new Pacing(this);
      if(!this.director.begin(player)){this.clear();return false;}
      this.active=true;
      return true;
    }
    story(campaign){
      this.level='normal';
      this.director=new Pacing(this,campaign);
    }
    unseen(player,x,y){
      // Require the entire spawn volume to be behind the actual view plane.
      const along=(x-player.x)*Math.sin(this.yaw)+(y-player.y)*Math.cos(this.yaw);
      const sin=Math.sin(this.pitch),ground=this.floorZ(x,y)-EYE;
      return along<-.8 && along*Math.cos(this.pitch)+
        (ground+(sin>0?2.6:0)-(player.eyeZ??player.z))*sin<-.65;
    }
    spawn(player,requested,kind){
      const count=Math.min(Encounter.levels[this.level].cap-this.actors.length,requested);
      if(count<=0)return 0;
      const phase=this.random()*Math.PI*2,look=Math.floor(this.random()*5);
      let added=0;
      // A golden-angle sweep spreads the candidates even along a narrow path.
      // Never trade away clearance or reachability to meet the requested count.
      for(let i=0;i<256&&added<count;i++){
        const az=phase+i*2.39996323, d=NEAR+this.random()*(FAR-NEAR);
        const x=player.x+Math.sin(az)*d,y=player.y+Math.cos(az)*d;
        if(!this.free(x,y)||!this.director.allowed(player,x,y))continue;
        if(this.actors.some(a=>Math.hypot(a.x-x,a.y-y)<SEPARATION))continue;
        const z=this.floorZ(x,y)-EYE;
        const size=!added&&kind==='heavy'?1.6:1;
        if(clearance.some(([dx,dy])=>!this.free(x+dx*size,y+dy*size)||
          Math.abs(this.floorZ(x+dx*size,y+dy*size)-EYE-z)>STEP))continue;
        if(!this.pathFree({x,y,z},player,d))continue;
        this.add(x,y,(look+added)%5,az+Math.PI,added?'walker':kind);
        added++;
      }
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
      if(!a.hp){this.defeated++;a.wind=a.strike=a.lift=0;a.moving=false;a.state='hunt';}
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
      const heading=Math.atan2(vx,vy),stride=types[a.kind].speed*dt;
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
        if(a.kind!=='walker')this.recover(a);
      }
    }
    recover(a){
      a.state='recover';a.action=a.lift=0;
      a.wait=types[a.kind].period;
    }
    special(a,step,player,d,guardYaw){
      const t=types[a.kind];
      if(a.state==='recover'){
        a.action=Math.min(1,a.action+step/t.rest);
        if(a.action>=1){a.state='hunt';a.action=0;}
        return 0;
      }
      if(a.state==='hunt'){
        a.wait=Math.max(0,a.wait-step);
        if(a.wait || d>t.range || (d<=2 && a.kind!=='caller') || !this.pathFree(a,player,d))return null;
        a.state='warn';a.action=0;
        a.course=a.yaw;
        this.warn?.(a);
        return 0;
      }
      // Once telegraphed, a rush cannot track a sidestep.
      a.yaw=a.course;
      if(a.state==='warn'){
        a.action=Math.min(1,a.action+step/t.warn);
        if(a.action>=1){
          if(a.kind==='caller'){
            this.director?.call(player);this.recover(a);
          }else{a.action=0;a.state='rush';}
        }
        return 0;
      }
      const stride=Math.min(step,t.duration*(1-a.action))*t.dash;
      const x=a.x+Math.sin(a.course)*stride,y=a.y+Math.cos(a.course)*stride;
      if(!this.pathFree(a,{x,y},stride)){this.recover(a);return 0;}
      a.x=x;a.y=y;a.z=this.floorZ(x,y)-EYE;
      a.moving=true;a.phase+=stride*4.1;
      a.action=Math.min(1,a.action+step/t.duration);
      if(a.kind==='leaper')a.lift=.78*Math.sin(Math.PI*a.action);
      const reach=a.kind==='heavy'?1.5:1.1;
      const gap=Math.hypot(player.x-x,player.y-y);
      if(gap<=reach && Math.abs(player.z-EYE-a.z)<1.2 && this.pathFree(a,player,gap)){
        this.recover(a);
        if(this.grace>0||(guardYaw!==null && this.inFront(a,player,guardYaw,reach,.34)))return 0;
        this.grace=GRACE;a.strike=1;
        return t.hit;
      }
      if(a.action>=1)this.recover(a);
      return 0;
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
            if(a.state!=='hunt'){a.state='hunt';a.action=a.lift=0;a.wait=1;}
            if(d>.52)this.move(a,step,dx,dy,d);
            continue;
          }
          if(a.kind!=='walker'){
            const cost=this.special(a,step,player,d,guardYaw);
            if(cost!==null){loss+=cost;continue;}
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
      this.director?.tick(dt,player,loss);
      return loss;
    }
  }
  globalThis.Encounter=Encounter;
  if(typeof module!=='undefined' && module.exports)module.exports=Encounter;
})();

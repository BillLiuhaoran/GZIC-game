// Route distances follow the approved centreline, including its bends.
(() => {
  'use strict';
  const {points,distance:d}=CampusLine;
  const stages=[
    [1,'南门',0,[]],
    [2,'林荫道 · 树下单车',d.bike,[4]],
    [3,'中山像',d.zhongshan,[6]],
    [4,'一号楼',d.hall,[5,6],12],
    [5,'百步梯',d.steps,[6]],
    [6,'梯顶广场 · 十二号楼',d.twelve,[8,8]],
    [7,'西南运动场',d.field,[10,8]],
    [8,'金银岛桥 · 湖中亭',d.arch,[6,8]],
    [9,'红楼庭院',d.court,[8,10]],
    [10,'东湖南岸',d.lake,[6]],
    [10,'东湖东端',d.lake+276,[6]],
    [11,'校训石 · 励吾楼',d.mottoname,[10,10]],
    [12,'北上林道 A',d.link+65,[8]],
    [12,'北上林道 B',d.road+173,[8]],
    [12,'北上林道 C',d.north-343,[8]],
    [13,'北湖',d.north,[8]],
    [14,'北区运动场 · 场边整备',d.arrival,[]],
    [14,'北区运动场 · 信号台',d.finish,[12,16,20]]
  ].map(([id,name,s,waves,rest=15])=>({id,name,s,waves,rest}));
  const last=stages.length-1;
  const cumulative=[0];
  for(let i=1;i<points.length;i++){
    cumulative.push(cumulative[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  }
  const total=cumulative.at(-1);
  function at(s){
    if(s<=0)return points[0];
    if(s>=total)return points.at(-1);
    let a=0,b=points.length-1;
    while(b-a>1){
      const m=(a+b)>>1;
      if(cumulative[m]<=s)a=m;else b=m;
    }
    const u=(s-cumulative[a])/(cumulative[b]-cumulative[a]);
    return [points[a][0]*(1-u)+points[b][0]*u,points[a][1]*(1-u)+points[b][1]*u];
  }
  function heading(s,r=4){
    const [x,y]=at(s-r),[a,b]=at(s+r);
    return Math.atan2(a-x,b-y);
  }
  const samples=Array.from({length:Math.ceil(total)+1},(_,i)=>at(i));
  const end=points.at(-1);
  const district=(x,y)=>Math.floor(x/12)*4096+Math.floor(y/12);
  const ammo=[0,d.twelve+17,d.field+15,d.arch+12,d.court+16,d.tower+12,d.road,d.arrival];
  // Mouths of side streets in the north-up planning atlas. Bearing faces
  // into the unused branch, clockwise from north, not along the main road.
  const forks=[
    [1086,2297,270],[1126,2297,90],[1086,2133,270],[1121,2133,90],
    [1149,2050,90],[749,2018,327],[475,2170,180],[438,2040,110],
    [445,1861,347],[687,1961,148],[667,1708,357],[847,1721,99],
    [925,1812,7],[1111,1984,90],[1367,1789,91],[1281,1718,355],
    [920,1749,185],[942,1582,90],[779,1582,270],[719,1275,223],
    [745,938,242],[748,899,297],[563,654,212],[461,571,205],
    // Secondary exits on the avenue, at the west field and on the lakeside loop.
    [1129,2318,62],[1116,2038,0],[1041,2070,180],[761,2064,155],
    [662,2060,330],[475,2137,10],[442,2177,270],[403,2019,68],
    [413,1859,341],[559,1856,344],[634,1800,263],[903,1729,280],
    [946,1818,90],[1023,1960,0],[1126,1906,90],[1037,1819,270],
    [1281,1839,158],[1207,1713,0],[921,1566,0],[810,1382,90],
    // Branches along the northern road and stadium approach.
    [733,1235,342],[782,887,35],[699,699,138],[690,675,56],
    [439,561,215],[498,472,111],[515,430,65]
  ];
  // Distances along the approved route, at decision points rather than at equal intervals.
  const junctions=[
    54,218,309,351,562,705,788,1032,1064,1155,1205,1279,1391,1566,
    1701,1792,1958,2058,2162,2229,2358,2440,2520,2564,2652,2700,
    2963,2997,3262,3298,3363,3502,3652,3783,3990,4144,4229,4532,
    4586,4650,4740,4862,4969,5149,5216,5277,5337
  ];
  const extent={wreck:[2.54,1.23],wall:[2.26,.72],bags:[2.26,.55],block:[2.19,.61]};
  function clearOfRoute(x,y,r){
    for(const [a,b] of samples)if((x-a)**2+(y-b)**2<r*r)return false;
    return true;
  }
  class Campaign {
    static stages=stages;
    static at=at;
    static total=total;
    constructor(free,floor,wave){
      Object.assign(this,{free,floor,wave});
      this.scenery=new Map();
      this.routeProps=[];
      this.stations=[];
      this.elapsed=0;
      this.viewYaw=this.pitch=0;
      this.checkpoint={s:0,index:1,kills:0,survivors:[]};
      this.restart();
      this.buildRoad();
    }
    get kills(){return this.wave.defeated;}
    get stage(){return stages[this.index];}
    get finale(){return this.index===last;}
    get engaged(){return this.phase==='fight'||this.phase==='rest';}
    restart(){
      this.wave.clear();
      this.progress=this.checkpoint.s;
      this.index=this.checkpoint.index;
      this.wave.level='normal';
      this.wave.defeated=this.checkpoint.kills;
      for(const {x,y,hp,look} of this.checkpoint.survivors){
        this.wave.add(x,y,look);
        this.wave.actors.at(-1).hp=hp;
      }
      this.queue=[];
      this.regroup=0;
      this.phase=this.finale?'ready':'walk';
      this.round=this.timer=this.outstanding=0;
      return [...at(this.progress),heading(this.progress)];
    }
    // Project onto the current leg only for navigation. It never limits motion.
    nearest(x,y){
      const lo=stages[this.index-1].s,hi=this.stage.s;
      let best=Infinity,s=lo;
      for(let i=lo;i<=hi;i++){
        const dx=x-samples[i][0],dy=y-samples[i][1],r=dx*dx+dy*dy;
        if(r<best){s=i;best=r;}
      }
      return {s,r:best};
    }
    open(x,y){
      if(!this.free(x,y))return false;
      const cell=this.scenery.get(district(x,y));
      if(cell)for(const b of cell){
        const a=x-b.point[0],d=y-b.point[1];
        if(Math.abs(a*b.c-d*b.s)<b.w && Math.abs(a*b.s+d*b.c)<b.h)return false;
      }
      return true;
    }
    canMove(x,y){return this.open(x,y);}
    addProp(type,x,y,angle,meta){
      const [w,h]=extent[type]||[.41,.41];
      const obj={item:{type},point:[x,y,this.floor(x,y)-1.84],angle,
        w,h,c:Math.cos(angle),s:Math.sin(angle),...meta};
      for(const dx of [-4,0,4])for(const dy of [-4,0,4]){
        const k=district(x+dx,y+dy);
        if(!this.scenery.has(k))this.scenery.set(k,new Set());
        this.scenery.get(k).add(obj);
      }
      this.routeProps.push(obj);
    }
    blockBranch(u,v,degrees,id){
      const az=degrees*Math.PI/180,cs=Math.cos(az),sn=Math.sin(az);
      // Close the gaps in a front row with a staggered second row. Wider
      // shoulders have flanking barriers, with wrecks farther into the branch.
      const rows=[
        ['wall',-4.45,0,-.045],['wreck',0,0,.09],['bags',4.4,0,.04],
        ['block',-8.58,.54,.22],['block',8.52,.54,-.22],
        ['bags',-2.1,2.45,.08],['wall',2.07,2.45,-.08],
        ['wall',-6.35,3.04,-.15],['bags',6.27,2.8,.21],
        ['wreck',-2.52,5.6,-.24],['block',2.38,5.35,.16]
      ];
      const flip=id%2?1:-1;
      for(const [type,offset,depth,turn] of rows){
        const x=u-1100+flip*offset*cs+depth*sn;
        const y=2300-v-flip*offset*sn+depth*cs;
        if(!this.free(x,y)||!clearOfRoute(x,y,5))continue;
        const angle=az+turn*flip,z=this.floor(x,y);
        const supported=side=>{
          const a=x+side*Math.cos(angle),b=y-side*Math.sin(angle);
          return this.free(a,b)&&Math.abs(this.floor(a,b)-z)<.64;
        };
        if(!supported(-1.7)||!supported(1.7))continue;
        this.addProp(type,x,y,angle,{fork:id});
      }
    }
    signAt(s){
      const [cx,cy]=at(s),[ax,ay]=at(s-22),[bx,by]=at(s+22);
      const approach=Math.atan2(cx-ax,cy-ay),exit=Math.atan2(bx-cx,by-cy);
      const change=Math.atan2(Math.sin(exit-approach),Math.cos(exit-approach));
      const bend=Math.abs(change),side=change>0?1:-1;
      const type=bend<.38?'signAhead':(bend<1?'signBear':'signTurn')+(side>0?'R':'L');
      // Place the front of the board before the turn, facing the incoming lane.
      // Prefer the outside shoulder. Try the opposite side if trees obscure it.
      for(const back of [7,10,5,13,16]){
        const [a,b]=at(s-back);
        for(const offset of [-4.3,4.3,-6,6,-3.3,3.3]){
          const x=a+side*offset*Math.cos(approach),y=b-side*offset*Math.sin(approach);
          if(!clearOfRoute(x,y,3)||!this.open(x,y)||Math.abs(this.floor(x,y)-this.floor(a,b))>.85)continue;
          if(this.routeProps.some(p=>Math.hypot(p.point[0]-x,p.point[1]-y)<3.6))continue;
          if(ammo.some(stop=>Math.abs(stop-s+back)<6))continue;
          let visible=true;
          for(let i=1;i<30;i++){
            const u=ax+(x-ax)*i/30,v=ay+(y-ay)*i/30;
            if(!this.open(u,v)){visible=false;break;}
          }
          if(!visible)continue;
          this.addProp(type,x,y,approach,{junction:s});
          return;
        }
      }
    }
    buildRoad(){
      forks.forEach(([u,v,degrees],id)=>this.blockBranch(u,v,degrees,id));
      for(const s of junctions)this.signAt(s);
      this.signal={signal:true,item:{type:'signal',profile:{color:'#68f5de'}},point:[...end,this.floor(...end)-1.84],angle:0};
      this.routeProps.push(this.signal);
    }
    placeStations(gate,ground){
      this.stations=[gate];
      for(const s of ammo.slice(1)){
        let station;
        for(const shift of [0,2,-2,4,-4,7,-7]){
          const [x,y]=at(s+shift),az=heading(s+shift);
          for(const off of [-2.4,2.4,-1.4,1.4,0]){
            const a=x+Math.cos(az)*off,b=y-Math.sin(az)*off;
            if(!this.open(a,b)||Math.abs(this.floor(a,b)-this.floor(x,y))>.25)continue;
            if(!this.wave.pathFree({x,y,z:this.floor(x,y)-1.84},{x:a,y:b},Math.abs(off)))continue;
            station={...gate,s,key:'route-'+s,point:[a,b,ground(a,b)+.76]};
            break;
          }
          if(station)break;
        }
        if(!station)throw Error('战役补给点无法落地 '+s);
        this.stations.push(station);
      }
      return this.stations;
    }
    addRecovery(supplies,ground){
      // The gate already has a full display. Use the same one-item pickup rules.
      for(const station of this.stations.slice(1)){
        const [x,y]=station.point;
        const road=at(station.s);
        const view=Math.atan2(x-road[0],y-road[1]);
        const flat=(a,b)=>this.open(a,b)&&Math.abs(this.floor(a,b)-this.floor(x,y))<.3&&
          this.wave.pathFree({x,y,z:this.floor(x,y)-1.84},{x:a,y:b},Math.hypot(a-x,b-y));
        const positions=[];
        for(const r of [1.22,1.95,2.7]){
          for(const turn of [-1.42,1.42,0,-.71,.71,-2.14,2.14,Math.PI]){
            const a=x+r*Math.sin(view+Math.PI+turn),b=y+r*Math.cos(view+Math.PI+turn);
            if(!flat(a,b)||positions.some(([px,py])=>Math.hypot(a-px,b-py)<.91))continue;
            positions.push([a,b]);
            if(positions.length===3)break;
          }
          if(positions.length===3)break;
        }
        for(const [i,type] of ['bun','milk','noodles'].entries()){
          const [a,b]=positions[i];
          supplies.drops.push(supplies.makeDrop(type,[a,b,ground(a,b)+.27],true));
        }
      }
    }
    // Use a conservative sector behind the player, even with a zoom lens.
    behind(player,x,y){
      const dx=x-player.x,dy=y-player.y,r=Math.hypot(dx,dy);
      const along=dx*Math.sin(this.viewYaw)+dy*Math.cos(this.viewYaw);
      if(along>=-.17*r)return false;
      const dz=this.floor(x,y)-.94-(player.eyeZ??player.z);
      return along*Math.cos(this.pitch)+dz*Math.sin(this.pitch)<.2*Math.hypot(r,dz);
    }
    spawn(player,count){
      return this.wave.spawn(player,count,(x,y)=>this.behind(player,x,y));
    }
    beginRound(player){
      this.phase='fight';
      this.outstanding=this.stage.waves[this.round];
      this.timer=0;
      this.reinforce(player);
    }
    reinforce(player){
      this.outstanding-=this.spawn(player,this.outstanding);
      this.timer=1;
    }
    regroupOne(player,a){
      return this.wave.spawn(player,1,(x,y)=>this.behind(player,x,y),a);
    }
    canRegroup(player,a){
      if(!a.hp||a.lure?.life>0)return false;
      const d=Math.hypot(a.x-player.x,a.y-player.y);
      return d>=160 || (d>6 && this.behind(player,a.x,a.y));
    }
    recoverStragglers(dt,player){
      // In the finale, bring surviving stragglers back without counting a kill.
      this.regroup-=dt;
      if(this.regroup>0)return;
      this.regroup=.55;
      for(const a of this.wave.actors){
        if(!a.hp||a.lure?.life>0)continue;
        const d=Math.hypot(player.x-a.x,player.y-a.y);
        if(d<6 || (d<48 && this.wave.pathFree(a,player,d))){a.blockedTime=0;continue;}
        a.blockedTime=(a.blockedTime||0)+.55;
        if(d<48&&a.blockedTime<8)continue;
        if(this.canRegroup(player,a)&&this.regroupOne(player,a))break;
      }
    }
    interactable(player){
      return (this.phase==='ready'||(this.phase==='extract'&&!this.wave.remaining&&!this.outstanding)) &&
        Math.hypot(player.x-end[0],player.y-end[1])<4.5;
    }
    useSignal(player,yaw=this.viewYaw,pitch=this.pitch){
      if(!this.interactable(player))return;
      this.viewYaw=yaw;this.pitch=pitch;
      if(this.phase==='extract')this.phase='complete';
      else this.beginRound(player);
    }
    arrive(player){
      // Only a real visit triggers a group. Detours may rejoin at a later node.
      for(let i=this.index;i<last;i++){
        const stage=stages[i],[x,y]=samples[stage.s];
        if(Math.hypot(player.x-x,player.y-y)>24)continue;
        this.saveProgress(i);
        if(this.finale)return '场边整备区 · 补给后前往信号台';
        stage.waves.forEach((count,j)=>this.queue.push({count,due:this.elapsed+j*stage.rest}));
        return stage.name+'　·　有丧尸靠近，可继续前进';
      }
      // The stadium is also reachable from other directions now.
      if(Math.hypot(player.x-end[0],player.y-end[1])<38){
        this.saveProgress(last-1);
        return '北区运动场 · 前往信号台';
      }
    }
    saveProgress(i){
      this.index=i+1;
      if(this.finale){this.phase='ready';this.queue=[];}
      this.checkpoint={index:this.index,s:stages[i].s,kills:this.kills,
        survivors:this.wave.actors.filter(a=>a.hp).map(({x,y,hp,look})=>({x,y,hp,look}))};
    }
    roadside(player){
      // A full active pool reuses distant living pursuers instead of accumulating
      // an unlimited backlog. Failing to find a blind spot never blocks travel.
      for(const group of this.queue){
        if(this.elapsed<group.due)continue;
        group.count-=this.spawn(player,group.count);
        for(const a of this.wave.actors){
          if(!group.count)break;
          if(Math.hypot(a.x-player.x,a.y-player.y)>55&&this.canRegroup(player,a)&&this.regroupOne(player,a))group.count--;
        }
        group.until??=this.elapsed+5;
        group.due=this.elapsed+.5;
      }
      this.queue=this.queue.filter(g=>g.count>0 && (g.until===undefined||this.elapsed<g.until));
    }
    tick(dt,player,yaw=0,pitch=0){
      this.viewYaw=yaw;this.pitch=pitch;
      this.elapsed+=dt;
      const loc=this.nearest(player.x,player.y);
      this.progress=loc.s;
      this.offRoute=loc.r>35**2;
      if(this.phase==='walk'){
        const note=this.arrive(player);
        if(this.queue.length)this.roadside(player);
        return note;
      }
      if(this.phase==='rest'){
        this.timer-=dt;
        if(this.timer<=0){this.beginRound(player);return '第 '+(this.round+1)+' 波到达';}
      }else if(this.phase==='fight'){
        this.timer-=dt;
        this.recoverStragglers(dt,player);
        if(this.outstanding && this.timer<=0)this.reinforce(player);
        if(this.wave.remaining||this.outstanding)return;
        this.round++;
        if(this.round<this.stage.waves.length){
          this.timer=this.stage.rest;this.phase='rest';
          return '本波清场　·　休整 '+this.timer+' 秒';
        }
        this.phase='extract';
        return '场内已清空　·　返回信号台撤离';
      }
    }
    objective(player){
      const {stage,phase,progress}=this;
      let target=at(Math.min(stage.s,progress+13)),info='前往下一站',name=stage.name;
      let distance=Math.max(0,stage.s-progress);
      if(phase==='fight'){
        let best=Infinity;
        for(const a of this.wave.actors)if(a.hp){
          const r=Math.hypot(a.x-player.x,a.y-player.y);
          if(r<best){best=r;target=[a.x,a.y];}
        }
        distance=null;
        info='第 '+(this.round+1)+' / '+stage.waves.length+' 波 · 剩余 '+(this.wave.remaining+this.outstanding)+' 只';
        if(best>48)info+=' · 转身查看';
      }else if(phase==='rest'){
        info='下一波还有 '+Math.ceil(this.timer)+' 秒 · 箭头指向补给';distance=null;
        target=this.stations.at(-1).point;
      }else if(phase==='extract'||phase==='ready'){
        info=phase==='extract'?'返回信号台 · E 撤离':'场边可补给 · E 启动决战';
        target=end;distance=Math.hypot(end[0]-player.x,end[1]-player.y);
      }else if(progress<34){name='南门 · 领取装备';info='下一站 林荫道';}
      else if(this.offRoute||distance<=1){
        target=at(stage.s);distance=Math.hypot(player.x-target[0],player.y-target[1]);
        info='箭头指向下一站 · M 查看地图';
      }
      if(phase==='walk'||phase==='ready'){
        const station=this.stations.find(u=>Math.hypot(u.point[0]-player.x,u.point[1]-player.y)<19);
        if(station)info='弹药和恢复道具 · 对准按 E';
      }
      return {target,info,name,distance};
    }
  }
  globalThis.Campaign=Campaign;
})();

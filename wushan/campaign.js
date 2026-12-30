// Only an explicit interaction advances the story. CampusLine supplies walkable
// geometry for directions, never triggers, enemy gates or invisible walls.
(() => {
  'use strict';
  const {points}=CampusLine;
  const stages=[
    {type:'memo',s:0,name:'断讯的收音机',action:'拾取并阅读接驳便笺',
      info:'广播中断了。检查前方亮着黄灯的收音机',
      note:'便笺背面写着「末班车还在等。发射台烧了，先去雾灯架拿橙色电芯，再去弦月台取线圈。」'},
    {type:'fuse',s:143,name:'雾灯架 · 备用电芯',action:'取下橙色电芯',
      info:'广播缺电。找到橙色电芯，给终端供电',
      note:'电芯仍有余电。盒盖上贴着「天线已拆，备用线圈挂在弦月台的蓝灯下」。'},
    {type:'coil',s:372,name:'弦月台 · 天线线圈',action:'收好天线线圈',
      info:'找蓝灯下的线圈，让广播重新发出信号',
      note:'两件备件已齐。线圈标签指向坡上另一侧的回声终端，装好就能收到末班车停靠点。'},
    {type:'terminal',s:812,name:'回声终端',action:'装入两件备件并接通广播',
      info:'电芯、线圈已齐。修复广播，查收接驳通知',
      note:'终端回执「末班接驳停靠星帆站。请到黄色候车标柱前确认登车，车辆将立即发车。」'},
    {type:'shuttle',s:1188,name:'星帆站 · 末班接驳',action:'确认登车撤离',
      info:'末班车正在等你。到黄色候车标柱前确认撤离',
      note:'已登车。'}
  ];
  const cumulative=[0];
  for(let i=1;i<points.length;i++){
    cumulative.push(cumulative[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  }
  const total=stages.at(-1).s;
  function at(s){
    if(s<=0)return points[0];
    if(s>=cumulative.at(-1))return points.at(-1);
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
  const samples=Array.from({length:Math.ceil(cumulative.at(-1))+1},(_,i)=>at(i));
  const district=(x,y)=>Math.floor(x/12)*4096+Math.floor(y/12);
  const ammo=[0,250,584,783,1004,1170];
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

      this.checkpoint={index:0,kills:0};
      this.buildRoad();
      this.goals=stages.map(({type,s,action},i)=>{
        const [x,y]=i?at(s):[points[0][0],points[0][1]+3.12];
        return {story:true,item:{type,profile:{name:action,color:'#ffda72'}},
          point:[x,y,this.floor(x,y)-1.84+1.05],angle:i?heading(s):0,
          size:i<3?[.45,.45,.45]:[.52,.52,.78]};
      });
      this.restart();
    }
    get kills(){return this.wave.defeated;}
    get stage(){return stages[this.index];}
    get goal(){return this.goals[this.index];}
    get path(){
      if(!this.index)return [at(0),this.goal.point.slice(0,2)];
      return samples.slice(stages[this.index-1].s,this.stage.s+1);
    }
    restart(){
      this.wave.clear();
      this.index=this.checkpoint.index;
      this.wave.level='normal';
      this.wave.defeated=this.checkpoint.kills;
      this.phase='search';
      this.progress=this.index?stages[this.index-1].s:0;
      return [...at(this.progress),this.progress?heading(this.progress):0];
    }
    use(drop,player){
      if(this.phase!=='search'||drop!==this.goal)return;
      const [x,y]=drop.point,d=Math.hypot(x-player.x,y-player.y);
      if(d>5.5||!this.wave.pathFree({x,y,z:this.floor(x,y)-1.84},player,d))return;
      const note=this.stage.note;
      if(this.index===stages.length-1){
        this.phase='complete';
      }else{
        // Collected parts live in this monotonic journal, outside disposable slots.
        this.index++;
        this.checkpoint={index:this.index,kills:this.kills};
      }
      return note;
    }
    // Project onto the current leg only for navigation. It never limits motion.
    nearest(x,y){
      const lo=stages[Math.max(0,this.index-1)].s,hi=this.stage.s;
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
      for(const s of junctions)if(s<total)this.signAt(s);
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
    tick(dt,player){
      this.elapsed+=dt;
      const loc=this.nearest(player.x,player.y);
      this.progress=loc.s;
      this.offRoute=loc.r>14**2;
    }
    objective(player){
      const {stage,goal,progress}=this;
      const [x,y]=goal.point,d=Math.hypot(player.x-x,player.y-y);
      const close=d<15 || stage.s-progress<8;
      const target=close?[x,y]:at(Math.min(stage.s,progress+(this.offRoute?0:12)));
      return {target,name:stage.name,info:d<=5.5?'对准亮灯处按 E · '+stage.action:stage.info,
        distance:close?d:stage.s-progress+Math.hypot(player.x-at(progress)[0],player.y-at(progress)[1])};
    }
  }
  globalThis.Campaign=Campaign;
})();

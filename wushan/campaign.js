// Only an explicit interaction advances the story. CampusLine supplies walkable
// geometry for directions, never triggers, enemy gates or invisible walls.
(() => {
  'use strict';
  const {points}=CampusLine;
  const stages=[
    {type:'memo',landmark:'南门',s:0,name:'断讯的收音机',action:'拾取并阅读接驳便笺',
      info:'广播中断了。取双枪，读前方亮灯处的便笺',
      note:'便笺背面写着「末班车还在等。发射台烧了，先到一号楼旁的雾灯架取电芯。别忘了天线。」'},
    {type:'fuse',landmark:'一号楼',s:312,name:'雾灯架 · 备用电芯',action:'取下橙色电芯',
      info:'广播缺电。找到橙色电芯，给终端供电',
      note:'电芯仍有余电。盒盖上贴着「天线已拆，备用线圈挂在金银岛桥旁的弦月台蓝灯下」。'},
    {type:'coil',landmark:'金银岛桥',s:1701,name:'弦月台 · 天线线圈',action:'收好天线线圈',
      info:'找蓝灯下的线圈，让广播重新发出信号',
      note:'两件备件已齐。线圈标签指向励吾楼附近的回声终端，装好就能收到末班车停靠点。'},
    {type:'terminal',landmark:'励吾楼',s:3298,name:'回声终端',action:'装入两件备件并接通广播',
      info:'电芯、线圈已齐。修复广播，查收接驳通知',
      note:'终端回执「末班车停靠北区操场。场内传来沉重脚步，请先补给，排除威胁后到黄色标柱确认登车。」'},
    {type:'shuttle',landmark:'北区操场',s:5414,name:'北区操场 · 末班接驳',action:'确认登车撤离',
      info:'前往北区操场，先在沿途绿灯站补给',
      note:'已登车。'}
  ];
  // Optional dispatches use map anchors already present in the bundled game.
  const entries=[
    [1,12,'南门题字','半张车票','票背写着「阿桥，我跟最后一班车走。你要是回来，找贴着黄条的收音机。小满」','查看车票'],
    [1,30,'南门碑记','断掉的半句话','缓存 01　「广播若中断，切到备用电源……」收音机的红灯随即熄灭。','回放广播'],
    [1,96,'林荫道','发光的测试条','试纸只在橙色电芯旁发亮。维修员圈出了一个字：橙。','检查试纸'],
    [1,114,'树下单车','车篮录音','小满喘着气说「车链断了，电芯太重，我把它放回一号楼的架子上了。」','播放录音'],
    [1,133,'林荫路牌','第一次交班','交班簿翻到最后一页，「前面的绿灯站里有补给，弹药能一次补满两个槽。」','翻看交班簿'],
    [1,252,'中山像','灯光暗号','维修队用黄白灯标记任务，青灯记录沿路留言。下一处黄灯就是雾灯架。','读灯标说明'],
    [2,351,'一号楼校训','调谐草图','小满画了两组波形。电芯接通后只有杂音，接上线圈才能听清停靠点。','展开草图'],
    [2,448,'百步梯','三声长鸣','录音里有三段升高的尖鸣，随后是杂乱的脚步。边上写着「趁它还在叫，推开它！」','听预警录音'],
    [2,557,'梯顶广场','遗落的药箱','盒底贴着一张提示「前面的绿灯站有恢复品。包只能装一份，留给需要的时候。」','查看药箱'],
    [2,567,'十二号楼','第二段广播','缓存 02　「……已为未报到的乘客保留座位。接驳组将在收到回执后发车。」','回放广播'],
    [2,1155,'运动场','备用线圈签收单','签收人是阿桥。「送到桥边了，蓝灯一直亮着。小满，别回来找车了。」','核对签收单'],
    [3,1732,'湖中亭','空白磁带','录音末尾突然传出两声短哨。紧接着一声撞击，阿桥喊「别直退，往旁边闪！」','倒带播放'],
    [3,2496,'红楼庭院','未寄出的信','「小满，我把你写的最后一句留在广播里了。只等有人把回声终端接上。」','拆读信件'],
    [3,2700,'东湖','水面回音','缓存 03　「终端在励吾楼附近。修好后，停靠信息会先从屏幕送达。」','恢复录音'],
    [3,3263,'校训石','维修工单','两格故障灯分别代表电芯和线圈。两件备件都在记录里，对准回声终端按 E 就能装入。','查阅工单'],
    [4,4946,'北湖','末班车的警告','司机留言「北区操场上那家伙低吼后就往前冲。避开正面，等它停下来。上车前还有一处绿灯站。」','听司机留言']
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
    static ammoStops=[185,540,920,1240,1610,1950,2250,2540,2830,3160,3480,3780,4050,4320,4570,4810,5070,5285];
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
      this.extras=entries.map(([index,s,landmark,name,note,action])=>{
        const [x,y]=at(s);
        return {extra:true,index,s,landmark,name,note,read:false,point:[x,y,this.floor(x,y)-.79],
          size:[.45,.45,.45],angle:heading(s),item:{type:'record',profile:{name:action+' · '+name,color:'#76ede6'}}};
      });
      this.restart();
    }
    get kills(){return this.wave.defeated;}
    get stage(){return stages[this.index];}
    get goal(){return this.goals[this.index];}
    get finale(){return this.index===stages.length-1 && (this.checkpoint.s>0 || this.phase!=='search');}
    get canUse(){return this.index<stages.length-1 || this.phase==='extract';}
    get path(){
      if(!this.index)return [at(0),this.goal.point.slice(0,2)];
      return samples.slice(stages[this.index-1].s,this.stage.s+1);
    }
    restart(){
      this.wave.clear();
      this.index=this.checkpoint.index;
      this.wave.story(this);
      this.wave.defeated=this.checkpoint.kills;
      this.boss=null;
      this.phase=this.checkpoint.cleared?'extract':'search';
      this.progress=this.checkpoint.s??(this.index?stages[this.index-1].s:0);
      return [...at(this.progress),this.progress?heading(this.progress):0];
    }
    use(drop,player){
      if(drop?.extra){
        if(!this.extras.includes(drop)||drop.index>this.index||drop.read||this.phase==='complete')return;
        const [x,y]=drop.point,d=Math.hypot(x-player.x,y-player.y);
        if(d>5.5||!this.wave.pathFree({x,y,z:this.floor(x,y)-1.84},player,d))return;
        drop.read=true;
        return drop.note;
      }
      if(!this.canUse || this.phase==='complete' || drop!==this.goal)return;
      const [x,y]=drop.point,d=Math.hypot(x-player.x,y-player.y);
      if(d>5.5||!this.wave.pathFree({x,y,z:this.floor(x,y)-1.84},player,d))return;
      const note=this.stage.note;
      if(this.index===stages.length-1){
        this.phase='complete';
      }else{
        // Collected parts live in this monotonic journal, outside disposable slots.
        this.index++;
        this.wave.director.advance(this.index);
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
          if(Campaign.ammoStops.some(stop=>Math.abs(stop-s+back)<6))continue;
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
    tick(dt,player){
      this.elapsed+=dt;
      const loc=this.nearest(player.x,player.y);
      this.progress=loc.s;
      this.offRoute=loc.r>14**2;
      if(this.index!==stages.length-1||this.phase==='complete'||this.phase==='extract')return;
      const [x,y]=this.goal.point;
      const range=Math.hypot(x-player.x,y-player.y);
      if(!this.finale && (range<72 || (loc.s>=5280 && loc.r<18**2))){
        this.checkpoint={index:this.index,kills:this.kills,s:5281};
        this.wave.actors=this.wave.actors.filter(a=>Math.hypot(player.x-a.x,player.y-a.y)<65);
        return '终章检查点　·　北区操场前可补给';
      }
      if(this.phase==='search' && range<49){
        this.phase='warning';this.warning=2.4;
        return '北区操场　·　重墟者接近，留意冲刺前的低吼';
      }
      if(this.phase==='warning'){
        this.warning-=dt;
        if(this.warning<=0 && range<51){
          this.boss=this.wave.director.finale(player);
          if(this.boss)this.phase='fight';
        }
      }
      if(this.phase==='fight' && !this.boss.hp){
        this.phase='extract';
        this.checkpoint={index:this.index,kills:this.kills,s:5281,cleared:true};
        return '重墟者已倒下　·　对准黄色候车标柱按 E 登车';
      }
    }
    objective(player){
      const {stage,goal,progress}=this;
      const [x,y]=goal.point,d=Math.hypot(player.x-x,player.y-y);
      if(this.phase==='fight'){
        const a=this.boss;
        return {target:[a.x,a.y],name:'北区操场 · 重墟者',info:'侧移躲开冲刺，趁停步时反击',
          distance:Math.hypot(a.x-player.x,a.y-player.y)};
      }
      if(this.phase==='warning'){
        const info=d<6?'离开候车标柱，回到场内空地':'重墟者接近 · 向场内空地移动';
        return {target:d<6?at(total-21):[x,y],name:stage.name,info,distance:d};
      }
      const close=d<15 || stage.s-progress<8;
      const target=close?[x,y]:at(Math.min(stage.s,progress+(this.offRoute?0:12)));
      return {target,name:stage.name,info:d<=5.5&&this.canUse?'对准亮灯处按 E · '+stage.action:this.phase==='extract'?'末班车已到，去黄灯标柱确认登车':stage.info,
        distance:close?d:stage.s-progress+Math.hypot(player.x-at(progress)[0],player.y-at(progress)[1])};
    }
  }
  globalThis.Campaign=Campaign;
})();

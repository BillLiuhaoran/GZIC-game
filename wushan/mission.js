// Campaign-only UI. The free-roam atlas and all its destinations remain intact.
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const set=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text;};
  const pad=n=>String(n).padStart(2,'0');
  const title='最后一班接驳';
  const bossHealth=540,nearbyRange=80;
  const health=a=>Math.ceil(a.hp)+' / '+bossHealth;
  function element(tag,className,text){
    const node=document.createElement(tag);
    node.className=className;
    if(text)node.textContent=text;
    return node;
  }
  function svg(tag,attrs){
    const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [name,value] of Object.entries(attrs))node.setAttribute(name,value);
    return node;
  }
  function setup(){
    document.body.classList.add('campaign');
    $('wave').hidden=$('layout-link').hidden=$('restart').hidden=true;
    $('mission').hidden=$('checkpoint').hidden=false;
    $('resume-game').firstChild.textContent='继续主线 ';
    $('return').firstChild.textContent='继续主线 ';
    $('pause-map').firstChild.textContent='地图与便笺 ';
    $('map-open').lastChild.textContent=' 地图与便笺';
    $('map-title').textContent=title;
    $('place').querySelector('small').textContent='主线 / STORY';
    set('loc',title);
    const nearby=element('div','');
    nearby.id='nearby-note';nearby.hidden=true;
    nearby.append(element('b','note-arrow','↑'),element('span',''));
    $('place').after(nearby);
    document.querySelector('.destinations h2').textContent='接驳记录';
    document.querySelectorAll('.destinations aside span').forEach(node=>{
      if(node.textContent.includes('Home')||node.textContent.includes('纯净视野'))node.hidden=true;
    });
    $('layout-info').textContent='橙圈为主线，青色编号为可选记录，绿方块为补给。对准目标按 E 互动。';
    document.querySelector('.entry-kicker').textContent='主线 · '+title;
    $('spots').replaceChildren();
    $('map-layer').insertBefore(svg('svg',{id:'route-map',viewBox:'0 0 1800 2800'}),$('pin'));
    const pins=element('div','');
    pins.id='journal-pins';
    $('pin').before(pins);
    new ResizeObserver(spacePins).observe(pins);
  }
  // The atlas zooms by changing its dimensions. Keep numbers legible at every scale.
  function pin(x,y,kind,label){
    const node=element('span',kind,label);
    node.style.left=(1100+x)/18+'%';
    node.style.top=(2300-y)/28+'%';
    $('journal-pins').append(node);
    return node;
  }
  // Several notes share a short stretch of path. Offset their labels at low
  // zoom, with a leader that still points to the exact interaction location.
  function spacePins(){
    const panel=$('journal-pins'),w=panel.clientWidth,h=panel.clientHeight;
    if(!w||!h)return;
    const occupied=[[$('pin').offsetLeft,$('pin').offsetTop,26]];
    const main=$('route-target');
    if(main)occupied.push([main.offsetLeft,main.offsetTop,32]);
    for(const marker of panel.querySelectorAll('.note-anchor')){
      const x=parseFloat(marker.style.left)*w/100,y=parseFloat(marker.style.top)*h/100;
      let dx=0,dy=0;
      for(let n=1;n<=32 && occupied.some(([a,b,r])=>Math.hypot(x+dx-a,y+dy-b)<r);n++){
        const radius=23*Math.ceil(n/8),angle=(n-1)*Math.PI/4;
        dx=radius*Math.cos(angle);dy=radius*Math.sin(angle);
      }
      occupied.push([x+dx,y+dy,23]);
      marker.firstChild.style.width=Math.hypot(dx,dy)+'px';
      marker.firstChild.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
      marker.lastChild.style.transform='translate(-50%,-50%) translate('+dx+'px,'+dy+'px)';
    }
  }
  function map(campaign){
    if(campaign.phase==='complete')return;
    const {index,stage,goal,path,stations,extras=[],phase,boss}=campaign;
    const fight=phase==='fight'&&boss;
    const layer=$('route-map'),[x,y]=goal.point;
    // Reveal only the current leg. An unread note can contain the next clue.
    const points=path.map(([a,b])=>[1100+a,2300-b]).join(' ');
    layer.replaceChildren(svg('polyline',{points,stroke:'#fff','stroke-width':6}),
      svg('polyline',{points,stroke:'#d24b20','stroke-width':3}));
    for(const {point:[a,b],s} of stations){
      if(s>stage.s)continue;
      layer.append(svg('rect',{x:1090+a,y:2290-b,width:20,height:20,fill:'#08735b',stroke:'white','stroke-width':3}));
    }
    $('journal-pins').replaceChildren();
    const log=$('spots');
    log.replaceChildren();
    for(let i=0;i<=index;i++){
      const entry=Campaign.stages[i],current=i===index;
      const row=element('div',current?'current':'done');
      const task=current&&fight?'重墟者　'+health(boss)+'　侧移躲开冲刺，趁停步时反击':
        current&&phase==='extract'?'重墟者已倒下，去黄灯标柱确认登车。':entry.info;
      const heading=entry.name.startsWith(entry.landmark)?entry.name:entry.landmark+'　'+entry.name;
      row.append(element('b','',pad(i+1)+'  /  '+heading),
        element('p','',current?task:entry.note));
      extras.forEach((extra,j)=>{
        if(extra.index!==i)return;
        const number=pad(j+1),[a,b]=extra.point;
        const item=element('div','side-note'+(extra.read?' read':''));
        const heading=element('div','note-heading');
        heading.append(element('b','note-number',number),element('strong','',extra.landmark),
          element('span','',extra.name),element('small','',extra.read?'已读':'可选'));
        item.append(heading);
        if(extra.read)item.append(element('p','',extra.note));
        row.append(item);
        pin(a,b,'note-anchor'+(extra.read?' read':'')).append(element('i',''),element('b','note-number',number));
      });
      log.append(row);
    }
    log.scrollTop=log.lastElementChild.offsetTop;
    if(fight)pin(boss.x,boss.y,'boss-pin','重墟者　'+health(boss));
    else pin(x,y,'main-pin').id='route-target';
    spacePins();
  }
  function nearbyNote(campaign,player,yaw){
    const panel=$('nearby-note');
    let nearest,number,distance=nearbyRange;
    if(campaign.phase==='search'||campaign.phase==='extract'){
      const extras=campaign.extras||[];
      for(let i=0;i<extras.length;i++){
        const extra=extras[i];
        if(extra.read||extra.index>campaign.index)continue;
        const d=Math.hypot(extra.point[0]-player.x,extra.point[1]-player.y);
        if(d>distance)continue;
        nearest=extra;number=i+1;distance=d;
      }
    }
    panel.hidden=!nearest;
    if(!nearest)return;
    const angle=Math.atan2(nearest.point[0]-player.x,nearest.point[1]-player.y)-yaw;
    panel.firstChild.style.transform='rotate('+angle+'rad)';
    const text='可选 '+pad(number)+' · '+nearest.landmark+'　'+Math.ceil(distance)+' m';
    if(panel.lastChild.textContent!==text)panel.lastChild.textContent=text;
  }
  function update(campaign,player,yaw){
    if(campaign.phase==='complete')return;
    const {target,info,name,distance}=campaign.objective(player);
    const angle=Math.atan2(target[0]-player.x,target[1]-player.y)-yaw;
    $('bearing').firstElementChild.style.transform='rotate('+angle+'rad)';
    $('mission').dataset.state=campaign.phase;
    const count=Campaign.stages.length;
    set('chapter',pad(campaign.index+1)+'/'+pad(count));
    const fight=campaign.phase==='fight'&&campaign.boss;
    const {landmark}=campaign.stage;
    set('destination',name.startsWith(landmark)?name:landmark+' · '+name);
    set('objective',fight?health(fight)+'　'+info:info);
    set('meters',distance===null?'':Math.ceil(distance)+' m');
    $('advance').style.transform='scaleX('+(fight?fight.hp/bossHealth:campaign.index/count)+')';
    nearbyNote(campaign,player,yaw);
  }
  globalThis.MissionUI={setup,map,update};
})();

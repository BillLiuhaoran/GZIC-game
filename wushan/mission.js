// Campaign-only UI. The free-roam atlas and all its destinations remain intact.
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const set=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text;};
  const pad=n=>String(n).padStart(2,'0');
  const title='最后一班接驳';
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
    document.querySelector('.destinations h2').textContent='接驳记录';
    document.querySelectorAll('.destinations aside span').forEach(node=>{
      if(node.textContent.includes('Home')||node.textContent.includes('纯净视野'))node.hidden=true;
    });
    $('layout-info').textContent='橙圈为当前目标，绿方块为补给站。对准物品或设施按 E 互动。';
    document.querySelector('.entry-kicker').textContent='主线 · '+title;
    $('spots').replaceChildren();
    $('map-layer').insertBefore(svg('svg',{id:'route-map',viewBox:'0 0 1800 2800'}),$('pin'));
  }
  function map(campaign){
    if(campaign.phase==='complete')return;
    const {index,stage,goal,path,stations}=campaign;
    const layer=$('route-map'),[x,y]=goal.point;
    // Reveal only the current leg. An unread note can contain the next clue.
    const points=path.map(([a,b])=>[1100+a,2300-b]).join(' ');
    layer.replaceChildren(svg('polyline',{points,stroke:'#fff','stroke-width':6}),
      svg('polyline',{points,stroke:'#d24b20','stroke-width':3}));
    for(const {point:[a,b],s} of stations){
      if(s>stage.s)continue;
      layer.append(svg('rect',{x:1090+a,y:2290-b,width:20,height:20,fill:'#08735b',stroke:'white','stroke-width':3}));
    }
    layer.append(svg('circle',{id:'route-target',cx:1100+x,cy:2300-y,r:17,fill:'#ffb62f',stroke:'#812f0a','stroke-width':4}));

    const log=$('spots');
    log.replaceChildren();
    for(let i=index;i>=0;i--){
      const entry=Campaign.stages[i],current=i===index;
      const row=document.createElement('div'),label=document.createElement('b'),text=document.createElement('p');
      row.className=current?'current':'done';
      label.textContent=pad(i+1)+'  /  '+entry.name;
      text.textContent=current?entry.info:entry.note;
      row.append(label,text);log.append(row);
    }
    log.scrollTop=0;
  }
  function update(campaign,player,yaw){
    if(campaign.phase==='complete')return;
    const {target,info,name,distance}=campaign.objective(player);
    const angle=Math.atan2(target[0]-player.x,target[1]-player.y)-yaw;
    $('bearing').firstElementChild.style.transform='rotate('+angle+'rad)';
    $('mission').dataset.state=campaign.phase;
    const count=Campaign.stages.length;
    set('chapter',pad(campaign.index+1)+'/'+pad(count));
    set('destination',name);set('objective',info);
    set('meters',distance===null?'':Math.ceil(distance)+' m');
    $('advance').style.transform='scaleX('+campaign.index/count+')';
  }
  globalThis.MissionUI={setup,map,update};
})();

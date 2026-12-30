// Campaign-only UI. The free-roam atlas and all its destinations remain intact.
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const set=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text;};
  const pad=n=>String(n).padStart(2,'0');
  const names=['南门','林荫道','中山像','一号楼','百步梯','梯顶广场 · 十二号楼','西南运动场',
    '金银岛桥 · 湖中亭','红楼庭院','东湖','校训石 · 励吾楼','北上林道','北湖','北区运动场'];
  function setup(campaign){
    document.body.classList.add('campaign');
    $('wave').hidden=$('layout-link').hidden=$('restart').hidden=true;
    $('mission').hidden=$('checkpoint').hidden=false;
    $('resume-game').firstChild.textContent='继续战役 ';
    $('return').firstChild.textContent='继续战役 ';
    $('pause-map').firstChild.textContent='路线地图 ';
    $('map-title').textContent='五山校区 / 战役路线';
    document.querySelector('.destinations h2').textContent='任务进度';
    document.querySelectorAll('.destinations aside span').forEach(node=>{
      if(node.textContent.includes('Home')||node.textContent.includes('纯净视野'))node.hidden=true;
    });
    $('layout-info').textContent='绿色方块提供弹药和三种恢复道具 · 沿途无需清场';
    document.querySelector('.entry-kicker').textContent='线性战役 · 北区撤离';
    $('spots').replaceChildren(...names.map((name,i)=>{
      const e=document.createElement('div');e.id='stage-'+(i+1);
      e.innerHTML='<b>'+pad(i+1)+'</b>'+name+([0,5,6,7,8,10,11,13].includes(i)?'<small>补给</small>':'');
      return e;
    }));
    const ns='http://www.w3.org/2000/svg',layer=document.createElementNS(ns,'svg');
    layer.id='route-map';layer.setAttribute('viewBox','0 0 1800 2800');
    const path=CampusLine.points.map(([x,y])=>[1100+x,2300-y]).join(' ');
    layer.innerHTML='<polyline points="'+path+'" fill="none" stroke="#fff" stroke-width="8" stroke-linejoin="round"/>'+
      '<polyline points="'+path+'" fill="none" stroke="#d24b20" stroke-width="4" stroke-linejoin="round"/>';
    for(const {point:[x,y]} of campaign.stations){
      const mark=document.createElementNS(ns,'rect');
      mark.setAttribute('x',1090+x);mark.setAttribute('y',2290-y);
      mark.setAttribute('width',20);mark.setAttribute('height',20);
      mark.setAttribute('fill','#08735b');mark.setAttribute('stroke','white');mark.setAttribute('stroke-width',3);
      layer.append(mark);
    }
    const aim=document.createElementNS(ns,'circle');aim.id='route-target';
    for(const [k,v] of Object.entries({r:14,fill:'#ffb62f',stroke:'#812f0a','stroke-width':5}))aim.setAttribute(k,v);
    layer.append(aim);$('map-layer').insertBefore(layer,$('pin'));
  }
  function map(campaign){
    const {stage}=campaign,[x,y]=Campaign.at(stage.s);
    $('route-target').setAttribute('cx',1100+x);
    $('route-target').setAttribute('cy',2300-y);
    for(let i=1;i<=14;i++)$('stage-'+i).className=i<stage.id?'done':i===stage.id?'current':'';
    const row=$('stage-'+stage.id);
    $('spots').scrollTop=row.offsetTop-$('spots').clientHeight/2;
  }
  function update(campaign,player,yaw){
    const {target,info,name,distance}=campaign.objective(player);
    const angle=Math.atan2(target[0]-player.x,target[1]-player.y)-yaw;
    $('bearing').firstElementChild.style.transform='rotate('+angle+'rad)';
    $('mission').dataset.state=campaign.phase;
    set('chapter',pad(campaign.progress<34?1:campaign.stage.id)+'/14');
    set('destination',name);set('objective',info);
    set('meters',distance===null?'':Math.ceil(distance)+' m');
    $('advance').style.transform='scaleX('+Math.min(1,campaign.progress/Campaign.total)+')';
    if(campaign.finale)set('loc','北区运动场');
  }
  globalThis.MissionUI={setup,map,update};
})();

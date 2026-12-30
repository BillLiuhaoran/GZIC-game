/* Five Mountains / Wushan. Independent player and HUD, original campus renderer.
   Derived from Geezer565 / scut-campus-walk v1.0.7, GPL-3.0-only. */
'use strict';
// These bindings are used by the unmodified upstream scene.js.
const mobile = matchMedia('(pointer:coarse)').matches || innerWidth < 700;
const air = false, active = 0;
let blocked;
(() => {
  const $ = id => document.getElementById(id);
  const world = $('world'), guide = $('guide'), difficulty=$('difficulty'), keys = new Set();
  // Only intercept Ctrl combinations that control movement in the active game.
  const movementKeys = new Set(['ControlLeft','ControlRight','ShiftLeft','ShiftRight',
    'KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','Space']);
  const cross = document.querySelector('.reticle');
  let atlas, player, draw, view, pick, effects, gear, dropView, focused=null;
  const audio = createGameAudio(), trace = $('trace'), pendingHits=[];
  const layout=new URLSearchParams(location.search).get('layout')==='field'?'field':'test';
  const seed=new URLSearchParams(location.search).get('seed');
  const trial=layout==='test', supplies=new Survival(), wave=new Encounter(free,floorZ,null,
    seed!==null&&/^\d+$/.test(seed)?Number(seed):undefined);
  document.body.dataset.seed=String(wave.seed);
  const fields=new Fields(wave,audio,free,floorZ);
  const supplyKeys={Digit4:'bun',Digit5:'milk',Digit6:'noodles',Digit7:'lure',Digit8:'flame'};
  const slots=[0,1,...Object.values(supplyKeys)];
  function nextSlot(){
    const current=slots.indexOf(supplies.held??gear.index);
    for(let step=1;step<slots.length;step++){
      const slot=slots[(current+step)%slots.length];
      if(typeof slot==='number'){
        const item=gear.slots[slot];
        if(item && (item.profile.infinite||item.rounds||item.stock))return slot;
      }else if(trial && supplies.inventory(slot)[slot])return slot;
    }
    return null;
  }
  let guarding=false,guard=0,side=-1,throwAim=null,swingItem=null;
  const levelKeys=Object.keys(Encounter.levels);
  let depots=[],ground,campaign=null,chosenMode='free';
  const traversable=(x,y)=>campaign?campaign.open(x,y):free(x,y);
  let walkerView, hurtTime=0, lastVitals='';
  let releasePulse=0, slideAmount=0, previousLens=21, hudState='', firingPointer=null;
  let yaw = 0, pitch = 0, swayX = 0, swayY = 0, kick = 0;
  let last = 0, prevBusy = false, dirty = true, lastView = 0;
  let hidden = false, propShown = true, dragging = null, notifyTimer;
  let locked = false, touchMode = null, padX = 0, padY = 0;
  let dragOnly = !world.requestPointerLock, hitFlash = 0, slideTap = false;
  let wasLocked = false, paused = false, fresh = true;
  const pad = $('pad');
  const menu = $('entry-menu');
  const menuPanels = ['home','modes','pause','controls','settings','exit','complete'];
  let ending=false;
  let menuScreen='home', menuOrigin='home', ready=false, started=false, pendingEntry=false, sensitivity=1;
  function menuNotice(text=''){
    $('entry-notice').textContent=text;
    $('entry-notice').hidden=!text;
  }
  function showMenu(screen){
    menuScreen=screen;
    if(screen==='home'||screen==='pause')menuOrigin=screen;
    menu.dataset.origin=menuOrigin;
    for(const p of menuPanels)$('entry-'+p).hidden=p!==screen;
    menu.hidden=false;document.body.classList.add('entry-ui-active');
    menu.setAttribute('aria-label',screen==='home'?'游戏开始界面':screen==='pause'?'暂停菜单':screen==='controls'?'操作说明':screen==='modes'?'选择模式':screen==='complete'?'撤离成功':screen==='exit'?'离开当前游戏':'设置');
    const target=screen==='home'?$('enter-game'):screen==='pause'?$('resume-game'):$('entry-'+screen).querySelector('button');
    target?.focus({preventScroll:true});
  }
  function hideMenu(){
    menu.hidden=true;document.body.classList.remove('entry-ui-active');menuNotice();
  }
  function pauseGame(){
    if(ending||!ready||!started||guide.open||difficulty.open||!menu.hidden)return;
    paused=true;clearInputs();unlock();showMenu('pause');
  }
  function activateGame(){
    if(!started && chosenMode==='campaign')startCampaign();
    pendingEntry=false;started=true;hideMenu();paused=false;last=0;dirty=true;
    $('prompt').classList.add('invisible');
    world.focus({preventScroll:true});
  }
  function entryFailure(){
    if(!pendingEntry||document.pointerLockElement===world)return;
    pendingEntry=false;
    menuNotice('鼠标锁定没有成功。请点一次进入或继续；若刚按过 Esc，稍等片刻再试。');
  }
  function enterGame(){
    if(!ready||pendingEntry)return;
    menuNotice();audio.unlock();
    if(mobile||dragOnly||document.pointerLockElement===world){activateGame();return;}
    pendingEntry=true;
    try {world.requestPointerLock()?.catch(entryFailure);}
    catch {entryFailure();}
  }
  function bindMenu(){
    $('enter-game').onclick=()=>trial?showMenu('modes'):enterGame();
    $('start-campaign').onclick=()=>{chosenMode='campaign';enterGame();};
    $('start-free').onclick=()=>{chosenMode='free';enterGame();};
    $('resume-game').onclick=enterGame;
    $('checkpoint').onclick=()=>{if(campaign){retryCheckpoint();enterGame();}};
    for(const button of document.querySelectorAll('[data-new-game]')){
      button.onclick=()=>{
        if(location.search==='?modes')location.reload();
        else location.search='?modes';
      };
    }
    $('pause-map').onclick=openMap;
    document.querySelectorAll('[data-entry-panel]').forEach(button=>button.onclick=()=>{
      menuNotice();showMenu(button.dataset.entryPanel);
    });
    document.querySelectorAll('[data-entry-back]').forEach(button=>button.onclick=()=>showMenu(menuOrigin));
    $('entry-fullscreen').onclick=()=>$('fullscreen').click();
    const setting=$('entry-sensitivity');
    setting.oninput=()=>{
      sensitivity=Number(setting.value)/100;
      $('entry-sensitivity-value').textContent=setting.value+'%';
    };
  }
  function message(text, ms = 1300) {
    $('notify').textContent = text;
    $('notify').style.opacity = '1';
    clearTimeout(notifyTimer);
    notifyTimer = setTimeout(() => $('notify').style.opacity = '0', ms);
  }
  function resetPad() {
    padX = padY = 0;
    pad.firstElementChild.style.transform = '';
  }
  function setTouchMode(mode) {
    touchMode = mode;
    for (const id of ['sprint','crouch']) {
      $(id).setAttribute('aria-pressed', String(mode === id));
    }
  }
  function clearInputs() {
    keys.clear(); dragging = null; resetPad();
    guarding=false;guard=0;swingItem=null;throwAim=null;
    gear.cancel();audio.stop();Shuttle.stop();
    pendingHits.length=0; releasePulse=hitFlash=kick=slideAmount=0; trace.hidden=true; slideTap=false;
    firingPointer=null;
    setTouchMode(null);
    if(player) player.stop();
    last = 0; dirty = true;
  }
  function unlock(){
    if (document.pointerLockElement === world) document.exitPointerLock();
    locked = false;
  }
  function capture(){
    if (paused || !player) return;
    $('prompt').classList.add('invisible');
    if (dragOnly || mobile || locked) return;
    const fallback=()=>{
      if(document.pointerLockElement)return;
      pauseGame();
      if(!menu.hidden)menuNotice('鼠标未被锁定，请点「继续漫游」。');
    };
    try {
      world.requestPointerLock()?.catch(fallback);
    } catch { fallback(); }
  }
  function openMap(){
    if (ending || !player || !started || guide.open || difficulty.open) return;
    wasLocked = !mobile && !dragOnly;
    if(!menu.hidden)hideMenu();
    paused = true;
    clearInputs(); unlock();
    guide.showModal();
    atlas.refresh(player.x,player.y,yaw);
    if(campaign)MissionUI.map(campaign);
    $('return').focus({preventScroll:true});
  }
  function resume(){
    if (!guide.open) return;
    guide.close(); paused = false; last = 0; dirty = true; world.focus();
    if (wasLocked) capture();
  }
  function anchor(p){
    let [,,x,y,az,tilt] = p;
    // The original adjusts the camera at the gate on portrait displays.
    if (!campaign && innerWidth < innerHeight) {
      const portrait = {gate:[-5,-61,.12,.018],wstone:[0,-45.5,0,-.032],inscribed:[0,-23.65,Math.PI,-.085],
        zhongshan:[2.1,176.6,-.095,.128],roadplate:[8.81,64.48,.084,.253],
        hallmark:[-16.5,249,0,0],mottoname:[2.5,570,0,-.02]};
      if (portrait[p[0]]) [x,y,az,tilt] = portrait[p[0]];
    }
    if(trial && p[0]==='gate')tilt=-.255;
    return [x,y,az,tilt];
  }
  function startCampaign(){
    campaign=new Campaign(free,floorZ,wave);
    player.free=(x,y)=>campaign.canMove(x,y);
    wave.free=fields.free=traversable;
    depots=placeStoryLoot(campaign,gear,supplies,ground);
    MissionUI.setup(campaign);
    focused=undefined;cells();vitals();
    const [x,y]=Campaign.at(0);
    player.reset(x,y);yaw=0;pitch=-.255;
    Shuttle.broadcast('start');
    message('接驳广播　「最后一班接驳即将……」　信号中断',5200);
  }
  function retryCheckpoint(){
    clearInputs();fields.clear();effects.clear();supplies.stow();
    const [x,y,az]=campaign.restart();
    player.reset(x,y);yaw=az;pitch=-.12;
    supplies.hp=supplies.max;supplies.haste=hurtTime=0;
    gear.swap=null;
    for(const item of gear.slots)if(item)item.reset();
    focused=undefined;dirty=true;nearest();vitals();cells();
    message('已回到检查点　·　生命和携带装备弹量已恢复',2100);
  }
  function finishCampaign(){
    if(ending||campaign?.phase!=='complete')return;
    ending=true;paused=true;
    clearInputs();unlock();fields.clear();effects.clear();
    const t=Math.floor(campaign.elapsed);
    const read=campaign.extras.filter(e=>e.read).length;
    $('result').textContent='接驳记录 '+read+' / '+campaign.extras.length+'　·　清除 '+campaign.kills+' 只　·　'+Math.floor(t/60)+' 分 '+t%60+' 秒';
    Shuttle.depart(draw,dropView,campaign.goal,()=>{
      showMenu('complete');
      ending=false;
    });
  }
  function visit(index){
    if(campaign)return;
    const p = landmarks[index];
    if (!p || !player) return;
    const [x,y,az,tilt]=anchor(p);
    if (!free(x,y)) { message('此处无法落地'); return; }
    clearInputs();
    supplies.stow();
    wave.clear();fields.clear();
    hurtTime=0;
    effects.clear();
    player.reset(x,y); yaw = az; pitch = tilt;
    swayX = swayY = kick = 0;
    $('loc').textContent = p[1];
    dirty = true; resume();
  }
  function toggleWave(){
    if(campaign||!trial||paused||hidden)return;
    if(wave.active){
      wave.clear();fields.clear();throwAim=null;hurtTime=0;dirty=true;vitals();
      message('已结束试炼');
      return;
    }
    wasLocked=document.pointerLockElement===world;
    paused=true;
    clearInputs();unlock();
    difficulty.showModal();
    $('levels').children[1].focus({preventScroll:true});
  }
  function chooseLevel(level){
    if(!difficulty.open)return;
    difficulty.close();
    paused=false;dirty=true;last=0;world.focus();
    if(wasLocked)capture();
    if(!level)return;
    wave.yaw=yaw;wave.pitch=pitch;
    if(!wave.begin(level,player)){
      message('附近没有合适的生成位置，请移到开阔处重试',2100);
      return;
    }
    $('prompt').classList.add('invisible');
    vitals();
    message(Encounter.levels[level].name+'试炼　·　第 1 波',900);
  }
  function holdSupply(type){
    if(!trial||paused||hidden||supplies.consuming||guarding||swingItem)return;
    if(!propShown){message('按 V 显示手持道具');return;}
    if(gear.busy){message('请等手上动作完成',650);return;}
    if(!supplies.select(type)){message(Survival.items[type].throwable?'投掷栏为空，对准投掷物按 E 拾取':'补给栏为空，对准补给按 E 拾取');return;}
    throwAim=null;
    gear.cancel();
    firingPointer=null;
    if(dragging)dragging.fired=true;
    releasePulse=kick=0;trace.hidden=true;
    $('prompt').classList.add('invisible');
    dirty=true;cells();
  }
  function boostLabel(p){
    return '移速 +'+Math.round((p.multiplier-1)*100)+'% · 体力满格';
  }
  function showStamina(){
    $('stamina').style.transform='scaleX('+player.stamina*.01+')';
    $('stamina').style.background=player.exhausted?'#ff8540':'';
  }
  function useSupply(){
    const type=supplies.held,p=Survival.items[type],before=supplies.hp;
    const spent=supplies.consume();
    if(spent && p.duration){
      player.refillStamina();
      showStamina();
    }
    cells();vitals();
    if(!spent){
      message(type==='bun'?'生命已达 80%　·　未消耗':'生命已满　·　未消耗',950);
      return;
    }
    const restored=supplies.hp-before;
    message(p.name+(restored?'　+'+restored+' 生命':'')+(p.duration?'　'+boostLabel(p)+' '+p.duration+' 秒':''));
  }
  function vitals(){
    const seconds=Math.ceil(supplies.haste);
    const remaining=wave.remaining;
    const countdown=Math.ceil(wave.next),phase=wave.director?.phase;
    const timing=phase==='fade'?'回落':phase==='rest'?'喘息 '+countdown+'s':phase==='peak'?'高峰':'下波 '+countdown+'s';
    const state=[supplies.hp,remaining,seconds,wave.active,wave.number,phase,countdown,...Object.values(supplies.bag),...Object.values(supplies.belt)].join('/');
    if(state===lastVitals)return;
    lastVitals=state;
    const fraction=supplies.hp/supplies.max;
    $('hp').textContent=supplies.hp;
    $('hp-fill').style.transform='scaleX('+fraction+')';
    $('player').style.setProperty('--good',fraction>.55?'#a8ea63':fraction>.25?'#ffc358':'#ff7962');
    $('haste').hidden=!seconds;
    if(seconds)$('haste').textContent=boostLabel(Survival.items.noodles)+'　'+seconds+' 秒';
    for(const [type,count] of Object.entries({...supplies.bag,...supplies.belt})){
      $(type).querySelector('b').textContent=count;
      $(type).disabled=count===0;
    }
    $('wave').classList.toggle('active',wave.active);
    $('wave').querySelector('span').textContent=wave.active?
      Encounter.levels[wave.level].name+' · 第 '+wave.number+' 波　'+remaining+' 只　'+timing+'　结束':'丧尸试炼';
    $('wave').title=wave.active?'结束当前试炼':'选择难度，在当前位置开始试炼';
  }
  const tactics={caller:'鸣群者 · 打断呼叫',leaper:'裂步者 · 侧移避扑',heavy:'重墟者 · 避开冲刺'};
  wave.warn=a=>audio.warning(a.kind,[a.x,a.y,a.z+1.4]);
  function showThreat(){
    const node=$('threat');
    const threat=wave.actors.find(a=>a.hp && a.state==='warn');
    node.hidden=!threat;
    if(!threat)return;
    const angle=Math.atan2(threat.x-player.x,threat.y-player.y)-yaw;
    const bearing=['前方','右前','右侧','右后','后方','左后','左侧','左前'][Math.round(angle*4/Math.PI)&7];
    const text=bearing+'　'+tactics[threat.kind];
    if(node.textContent!==text)node.textContent=text;
  }
  function updateTrial(dt){
    wave.yaw=yaw;wave.pitch=pitch;
    if(campaign){
      const note=campaign.tick(dt,player);
      if(note)message(note,3400);
    }
    if(wave.active || campaign){
      if(wave.actors.length)dirty=true;
      const prior=wave.number;
      const damage=wave.tick(dt,player,guarding?yaw:null);
      if(wave.number!==prior)dirty=true;
      if(!campaign&&wave.number!==prior)message('第 '+wave.number+' 波　·　场上 '+wave.remaining+' 只',1050);
      if(damage){
        hurtTime=.3;
        supplies.hurt(damage);
        if(!supplies.hp){
          if(campaign){retryCheckpoint();return;}
          wave.clear();fields.clear();clearInputs();supplies.stow();
          supplies.hp=supplies.max;supplies.haste=0;
          message('试炼结束　·　生命已恢复，按 P 再试',2500);
        }
      }
    }
    showThreat();
    $('hurt').hidden=hurtTime<=0;
    if(hurtTime>0){
      $('hurt').style.opacity=hurtTime/.3;
      hurtTime=Math.max(0,hurtTime-dt);
    }
    vitals();
  }
  function nearest(){
    if(campaign)return;
    let d = 128, text = '五山';
    for (const p of landmarks) {
      const dist = Math.hypot(player.x-p[2],player.y-p[3]);
      if(dist < d) {text=p[1];d=dist;}
    }
    if ($('loc').textContent!==text) $('loc').textContent = text;
  }
  function pose(dx,dy){
    dx*=21/gear.lens;dy*=21/gear.lens;
    yaw += dx; pitch = clamp(pitch+dy,-1.535,1.41);
    swayX = clamp(swayX+dx*6,-1,1); swayY = clamp(swayY-dy*6,-1,1);
    dirty=true;
  }
  function updateDisplay(){
    if(hidden||!propShown){guarding=false;swingItem=null;throwAim=null;gear.cancel();}
    $('hud').hidden = hidden;
    $('prop').hidden = hidden || !propShown;
    $('equipment').style.visibility = propShown ? 'visible' : 'hidden';
    $('fire').hidden = !propShown;
    trace.hidden=true;
    $('toggle-prop').textContent = propShown ? '隐藏手持' : '显示手持';
    $('prompt').classList.add('invisible');
    dirty=true;
  }
  function cells(){
    const food=supplies.held,using=supplies.consuming;
    const ammo=food?null:gear.current,p=ammo?.profile;
    const state=[gear.index,gear.slots[0]?.type,gear.slots[1]?.type,ammo?.rounds,ammo?.stock,
      gear.busy,ammo?.reloading,gear.scoped,propShown,food,using,guarding,!!throwAim,nextSlot()].join('/');
    if(state===hudState)return;
    hudState=state;
    gear.slots.forEach((item,i)=>{
      const slot=$('slot-'+(i+1));
      slot.querySelector('span').textContent=item?.profile.model||'空槽';
      slot.style.setProperty('--accent',item?.profile.color||'#fff');
      slot.setAttribute('aria-pressed',String(!food && gear.index===i));
    });
    $('cycle').disabled=using||gear.busy||guarding||(!throwAim && nextSlot()===null);
    $('discard').disabled=using||gear.busy||(!food&&!ammo);
    $('cycle').title=throwAim?'取消投掷并切换':'循环切换装备';
    for(const type of Object.values(supplyKeys)){
      $(type).setAttribute('aria-pressed',String(type===food));
    }
    const panel=$('held-food');
    panel.hidden=!food;
    panel.classList.toggle('throwing',!!Survival.items[food]?.throwable);
    $('fire').textContent=food?(Survival.items[food].throwable?(throwAim?'松开投掷':'按住举起'):'使用'):p?.reach?'挥砍':'发射';
    $('fire').disabled=using;
    if(food){
      const item=Survival.items[food];
      $('equipment').style.setProperty('--accent',item.color);
      panel.querySelector('strong').textContent=item.name;
      panel.querySelector('span').textContent=item.throwable?(using?'已投出':throwAim?'松开投掷 · Q 取消':(mobile?'按住举起':'按住左键举起')+' · Q 切换'):using?(food==='milk'?'饮用中':'食用中'):
        (mobile?'点按使用':'左键使用')+' · Q 切换';
      $('use-progress').style.transform='scaleX('+(using?0:1)+')';
    }
    $('scope').hidden=!gear.scoped;
    $('magnification').textContent=gear.scoped?p.zoom+'×':'';
    $('zoom-item').hidden=!propShown||!p?.zoom;
    $('ammo').hidden=!ammo;
    if(!ammo)return;
    $('equipment').style.setProperty('--accent',p.color);
    $('stock').hidden=$('stock').previousElementSibling.hidden=!!p.infinite;
    $('reload').querySelector('use').setAttribute('href',p.reach?'#axe-icon':ammo.type==='dual'?'#dual-icon':'#pulse-icon');
    $('rounds').textContent=p.reach?'斧':p.infinite?'∞':String(ammo.rounds).padStart(2,'0');
    $('stock').textContent=String(ammo.stock);
    $('charge').style.transform='scaleX('+ammo.fill+')';
    $('charge').style.background=ammo.fill<=.22?'#ff9b56':'';
    $('tool-label').textContent=guarding?'正面格挡':p.reach?'左键挥砍':p.automatic?'点按 / 连发':p.zoom?(gear.scoped?'中键退出':'中键 '+p.zoom+'×'):'按住蓄力';
    const label=ammo.reloading?'换弹中':gear.swap?'切换中':p.infinite?'':!ammo.stock?'无备用弹':ammo.fill<=.22?'R  换弹':'';
    $('tool-label').hidden=!!label;
    $('reload-label').hidden=!label;
    $('reload-label').textContent=label;
  }
  function replenish(){
    if (guarding || supplies.held || !gear.current || gear.current.profile.infinite || gear.busy || hidden || !propShown || paused) return;
    audio.unlock();
    if (!gear.reload()) {
      message(gear.current.fill===1?'弹匣已满':'备用弹已用尽',850);
      return;
    }
    cells();
  }
  function direction(){
    const cp=Math.cos(pitch);
    return [Math.sin(yaw)*cp,Math.cos(yaw)*cp,Math.sin(pitch)];
  }
  function sceneTarget(eye,dir){
    const surface=pick(eye,dir,world.clientWidth/world.clientHeight,gear.lens);
    return wave.pick(eye,dir,surface?.distance)||surface;
  }
  function groundItems(){
    const items=gear.drops.concat(supplies.drops,depots);
    if(campaign){
      items.push(campaign.goal);
      for(const entry of campaign.extras)if(!entry.read && entry.index<=campaign.index)items.push(entry);
    }
    return items;
  }
  function discard(){
    if(hidden||paused||!propShown||gear.busy||supplies.consuming||guarding||swingItem)return;
    const food=supplies.held;
    if(!food&&!gear.current)return;
    const nearby=groundItems(),eye=[player.x,player.y,player.eyeZ];
    const point=dropPoint(player,yaw,nearby,traversable,floorZ,ground,p=>{
      // Can the same player immediately pick this up through the real scene?
      const candidate={point:p,size:food?[.34,.25,.3]:undefined};
      const delta=p.map((n,i)=>n-eye[i]),len=Math.hypot(...delta);
      const dir=delta.map(n=>n/len);
      return findDrop(nearby.concat(candidate),eye,dir,()=>sceneTarget(eye,dir))===candidate;
    });
    if(!point){message('附近没有空位，请移到开阔处');return;}
    const name=food?Survival.items[food].name:gear.current.profile.model;
    if(food){throwAim=null;supplies.discard(point);}
    else gear.discard(point,trial);
    focused=undefined;
    firingPointer=null;
    if(dragging)dragging.fired=true;
    kick=0;trace.hidden=true;
    dirty=true;vitals();cells();
    message('已放下 '+name+'　·　对准按 E 拾回',1050);
  }
  function target(){
    if(gear.busy||hidden||paused||gear.held||supplies.consuming||guarding||swingItem||throwAim)return null;
    const eye=[player.x,player.y,player.eyeZ],dir=direction();
    const drop=findDrop(groundItems(),eye,dir,()=>sceneTarget(eye,dir));
    if(drop?.story && !campaign.canUse)return null;
    if((drop?.story||drop?.extra)&&!campaign.reachable(drop,player))return null;
    return drop;
  }
  function interact(){
    // A changed target must get its own prompt, never reuse a stale press.
    const drop=target();
    if(!drop || drop!==focused || $('interact').disabled)return;
    audio.unlock();
    if(drop.story||drop.extra){
      const note=campaign.use(drop,player);
      if(!note)return;
      focused=undefined;dirty=true;$('interact').hidden=true;
      if(campaign.phase==='complete')finishCampaign();
      else{
        if(drop.item.type==='terminal')Shuttle.broadcast('stop');
        message(note,drop.item.type==='terminal'?8800:6200);
      }
      return;
    }
    if(drop.depot){
      if(!gear.refill()){message('尚未携带装备');return;}
      cells();
      const counts=gear.slots.filter(Boolean).map(i=>i.profile.model+' '+(i.profile.infinite?'∞':i.rounds+'/'+i.stock));
      message('补给完成　'+counts.join('　'),1600);
      return;
    }
    if(drop.supply){
      if(supplies.collect(drop)){
        dirty=true;vitals();
        message(drop.item.profile.name+'　+1',850);
      }
      return;
    }
    if(gear.pickup(drop)){
      supplies.stow();
      $('prompt').classList.add('invisible');
      dirty=true;cells();
    }
  }
  function change(index){
    if(hidden||!propShown||paused||gear.busy||supplies.consuming||guarding||swingItem)return;
    if(index===undefined){
      index=nextSlot();
      if(throwAim){
        // Disarm mouseup before changing the preview, including a one-item belt.
        throwAim=null;dirty=true;cells();
      }
      if(index===null)return;
      if(typeof index==='string'){holdSupply(index);return;}
    }
    if(supplies.held){
      throwAim=null;supplies.stow();dirty=true;cells();
      if(index===gear.index)return;
    }
    audio.unlock();
    if(gear.select(index)){
      firingPointer=null;
      if(dragging)dragging.fired=true;
      $('prompt').classList.add('invisible');
      dirty=true;cells();
    }
  }
  function zoom(){
    if(!guarding && !supplies.held && !hidden && propShown && !paused && gear.toggleScope()){dirty=true;cells();}
  }
  function shoot(item){
    if(item.type==='axe'){swingItem=item;return;}
    if(item.type==='dual')side=-side;
    kick=1;
    const origin=[player.x,player.y,player.eyeZ],dir=direction();
    const hit=sceneTarget(origin,dir);
    if(item.type==='charge'){
      effects.beam(origin,dir,hit);
      player.pushBack(yaw);
      releasePulse=1;
    }
    if(hit){
      const {damage,burstScale}=item.profile;
      if(item.type==='charge')fields.burst('charge',hit.point,item.profile);
      else if(hit.actor)wave.damage(hit.actor,damage);
      pendingHits.push({hit:{...hit,type:item.type,damage,burstScale},delay:.035});
    }
  }
  function strike(){
    const {damage,reach,burstScale}=swingItem.profile;
    swingItem=null;
    for(const a of wave.actors){
      if(!wave.inFront(a,player,yaw,reach,.58))continue;
      const distance=Math.hypot(a.x-player.x,a.y-player.y);
      wave.damage(a,damage);
      pendingHits.push({delay:0,hit:{kind:'walker',actor:a,type:'axe',damage,burstScale,distance,
        point:[a.x,a.y,a.z+1.1],normal:[-Math.sin(yaw),-Math.cos(yaw),0]}});
    }
  }
  function raiseGuard(){
    if(guarding||hidden||!propShown||paused||gear.swap||supplies.consuming||swingItem)return;
    if(supplies.held){throwAim=null;supplies.stow();}
    // Cancel trigger and scope only. PulseState retains the running reload.
    guarding=true;firingPointer=null;gear.cancel();
    if(dragging)dragging.fired=true;
    audio.unlock();audio.action('guard');
    wave.shove(player,yaw);
    dirty=true;cells();
  }
  function beginFire(e){
    if(hidden||!propShown||paused||gear.busy||guarding||firingPointer!==null||throwAim)return;
    if(supplies.held){
      if(supplies.consuming)return;
      if(Survival.items[supplies.held].throwable){
        audio.unlock();
        throwAim={id:e.pointerId,type:supplies.held,raised:0};
        dirty=true;cells();
      }else useSupply();
      return;
    }
    if(!gear.current){message('当前槽为空，按 E 拾取道具');return;}
    firingPointer=e.pointerId;
    audio.unlock();
    gear.press();cells();
  }
  function finishFire(e){
    if(throwAim && (throwAim.id===e.pointerId || (e.type==='pointercancel' && e.pointerType==='mouse' && throwAim.id==='mouse'))){
      const {type}=throwAim;
      throwAim=null;
      if(e.type!=='pointercancel' && !paused && !hidden && propShown &&
          supplies.held===type && supplies.consume()){
        fields.launch(type,player,direction());
        vitals();
      }
      dirty=true;cells();
      return;
    }
    if(firingPointer!==e.pointerId)return;
    firingPointer=null;
    if(e.type==='pointercancel')gear.cancel();
    else gear.release();
    cells();
  }
  function interactionHint(){
    const next=target();
    const button=$('interact');
    const full=!!next?.supply && supplies.inventory(next.item.type)[next.item.type]>=1;
    if(focused===next && button.disabled===full)return;
    focused=next;dirty=true;
    button.hidden=!next;
    button.disabled=full;
    button.querySelector('kbd').hidden=full;
    if(!next)return;
    const p=next.item.profile;
    button.style.setProperty('--accent',p.color);
    const replace=gear.current && (!(next.restock||next.autoStow) || gear.slots[1-gear.index]);
    button.querySelector('span').textContent=(next.story||next.extra)?p.name:next.depot?'弹药补给 · 补满全部装备':next.supply?
      (full?p.name+' · 已满 1/1':'收取 '+p.name+' · '+p.category):
      (replace?'替换为 ':'拾取 ')+p.name+'  '+p.model;
  }
  function frame(t) {
    requestAnimationFrame(frame);
    if (paused || document.hidden) {last=0;return;}
    const elapsed = last ? Math.max(0,(t-last)/1000) : 1/60;
    const dt = Math.min(.115,elapsed);
    last = t;
    const held = (a,b)=>Number(keys.has(a)||keys.has(b));
    const forward = held('KeyW','ArrowUp')-held('KeyS','ArrowDown')-padY;
    const right = held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')+padX;
    const sprint = touchMode==='sprint' || held('ShiftLeft','ShiftRight');
    const crouch = slideTap || touchMode==='crouch' || held('ControlLeft','ControlRight');
    slideTap=false;
    const prevX=player.x,prevY=player.y,prevZ=player.eyeZ;
    player.tick(dt,{forward,right,sprint,crouch,paceScale:supplies.multiplier,fullStamina:supplies.fullStamina},yaw);
    if(trial){
      if(fields.active){fields.tick(elapsed);dirty=true;}
      if(throwAim)throwAim.raised=Math.min(1,throwAim.raised+elapsed/.16);
      supplies.tick(elapsed);
      if(supplies.consuming)$('use-progress').style.transform='scaleX('+supplies.progress+')';
      if(!hidden)updateTrial(dt);
    }
    const {x,y,speed,eyeZ:z,running,crouched,grounded} = player;
    const eye=[x,y,z],dir=direction();
    audio.listen(eye,dir);
    for(const entry of pendingHits)entry.delay-=elapsed;
    while(pendingHits.length && pendingHits[0].delay<=0){
      const {hit}=pendingHits.shift();
      effects.hit(hit);
      audio.hit(hit.kind,hit.distance,hit.point,hit.type);
      world.dispatchEvent(new CustomEvent('pulsehit',{detail:hit}));
      hitFlash=.115;
    }
    // All prop timers are independent of player speed and stance.
    gear.tick(elapsed);
    if(swingItem && swingItem.cooldown<=swingItem.profile.interval*.64)strike();
    guard=clamp(guard+(guarding?1:-1)*dt/.16,0,1);
    if(dragOnly && dragging?.mouse && dragging.d<6 && t-dragging.time>=120 &&
      !dragging.fired && dragging.food===supplies.held){
      dragging.fired=true;
      beginFire({pointerId:dragging.id});
    }
    // A brief pull in the field of view leaves the aim direction and inputs intact.
    const lens=gear.lens*(1-.064*releasePulse**2),ammo=gear.current;
    releasePulse=Math.max(0,releasePulse-dt/.22);
    if(previousLens!==lens){dirty=true;previousLens=lens;}
    slideAmount=clamp(slideAmount+(player.sliding?dt/.2:-dt/.23),0,1);
    const slide=slideAmount*slideAmount*(3-2*slideAmount);
    cells();
    const charging=gear.held && !!ammo?.profile.chargeTime;
    $('power').hidden=!charging;
    if(charging){
      $('power').querySelector('b').style.transform='scaleX('+gear.power+')';
      $('power').querySelector('span').textContent=gear.power===1?'已蓄满 · 松开发射':'蓄力 '+Math.floor(gear.power*100)+'%';
    }
    const moving = prevX!==x || prevY!==y || speed>.001 || !grounded || Math.abs(z-prevZ)>.0001;
    if (moving) nearest();
    if(campaign)MissionUI.update(campaign,player,yaw);
    interactionHint();
    let offset;
    if(view && !hidden && propShown && (supplies.held || gear.busy || slide || charging || t-lastView>30 || speed || !grounded || kick>.005 || Math.abs(swayX)+Math.abs(swayY)>.01)){
      offset=view.render({time:t*.001,speed,running,grounded,swayX,swayY,kick,reload:ammo?.reloadPose||0,
        held:supplies.held,progress:throwAim?.raised ? .23*throwAim.raised : supplies.progress,guard,side,
        swing:ammo?.profile.reach && ammo.cooldown && !guarding?1-ammo.cooldown/ammo.profile.interval:0,
        type:ammo?.type||null,slide,lower:gear.lower,power:gear.power,scoped:gear.scoped});
      trace.hidden=!offset;
      if(offset){
        trace.style.width=Math.hypot(...offset)+'px';
        trace.style.transform='rotate('+Math.atan2(offset[1],offset[0])+'rad)';
        trace.style.opacity=kick;
      }
      lastView=t;
    }
    if (dirty || moving || prevBusy || effects.active) {
      const aim=eye.map((v,i)=>v+dir[i]*32);
      world.style.backgroundPosition='center '+(50+pitch*36)+'%';
      // Match the original 21 mm lens and full-resolution still frame.
      const preview = !fresh && (moving || Math.abs(swayX)+Math.abs(swayY)>.06);
      draw(eye,aim,lens,preview);
      if(!hidden){
        const props=groundItems().concat(fields.models);
        if(campaign)props.push(...campaign.routeProps);
        dropView.draw(eye,dir,props,focused,lens);
        if(wave.actors.length)walkerView.draw(eye,dir,wave.actors,lens);
        const marker=throwAim?fields.preview(throwAim.type,player,dir):null;
        effects.draw(eye,dir,dt,lens,offset,fields.zones,marker);
      }
      else effects.clear();
      prevBusy = preview; dirty=false; fresh=false;
    }
    const pace = guarding?'格挡':!grounded ? '腾空' : player.sliding ? '滑铲' : crouched ? (speed>.1 ? '蹲行' : '蹲下') :
      player.exhausted ? '恢复中' : running ? '奔跑' : speed>.1 ? '步行' : '幸存者';
    if ($('pace').textContent!==pace) $('pace').textContent=pace;
    showStamina();
    cross.style.setProperty('--gap',Math.round(7+speed*.86+(!grounded?7:0)+kick*10)+'px');
    cross.style.color=hitFlash>0?'#69f8ee':'';
    hitFlash=Math.max(0,hitFlash-dt);
    kick*=Math.exp(-dt*18);
    swayX*=Math.exp(-dt*10);swayY*=Math.exp(-dt*10);
  }
  function bind(){
    bindMenu();
    $('fire').onpointerdown=e=>{if(e.button===0)beginFire(e);};
    window.addEventListener('pointerup',finishFire);
    window.addEventListener('pointercancel',finishFire);
    $('reload').onclick=replenish;
    $('slot-1').onclick=()=>change(0);
    $('slot-2').onclick=()=>change(1);
    $('cycle').onclick=()=>change();
    $('discard').onclick=discard;
    $('zoom-item').onclick=zoom;
    $('interact').onclick=interact;
    if(trial){
      $('wave').hidden=$('supplies').hidden=$('belt').hidden=false;
      $('wave').onclick=toggleWave;
      levelKeys.forEach((key,i)=>{
        const level=Encounter.levels[key],button=document.createElement('button');
        button.style.setProperty('--signal',['#a5e38a','#ffcb54','#ff8d70'][i]);
        button.innerHTML='<kbd>'+(i+1)+'</kbd><strong>'+level.name+'</strong><span>每波 '+
          level.min+'–'+level.max+' 只　场上限 '+level.cap+' 只</span><b>积累间隔 '+level.interval+' 秒</b>';
        button.onclick=()=>chooseLevel(key);
        $('levels').append(button);
      });
      $('cancel-trial').onclick=()=>chooseLevel();
      difficulty.oncancel=e=>{e.preventDefault();chooseLevel();};
      for(const type of Object.values(supplyKeys)){
        const p=Survival.items[type];
        $(type).onclick=()=>holdSupply(type);
        $(type).style.setProperty('--accent',p.color);
        $(type).title='拿起'+p.name+' · '+(p.throwable?p.category:p.floor?'补至 80%':('生命 +'+p.heal+(p.duration?'，'+boostLabel(p)+' '+p.duration+' 秒':'')));
      }
    }
    const test=layout==='test';
    $('layout-link').href=test?'?layout=field':'?layout=test';
    $('layout-link').textContent=test?'正式投放 · 重开':'测试投放 · 重开';
    $('layout-info').textContent=test?'P 原地试炼 / 结束　·　G 丢弃　·　E 拾取或在地标补弹　·　4–6 补给 / 7–8 投掷物，按住左键举起，松开投出，Q 切换':
      '正式投放 · '+gear.drops.map(d=>d.area+' / '+landmarks.find(p=>p[0]===d.key)[1]).join('　');
    $('map-open').onclick=openMap;
    $('return').onclick=resume;
    $('restart').onclick=()=>visit(0);
    $('toggle-prop').onclick=()=>{propShown=!propShown;updateDisplay();};
    $('fullscreen').onclick=async()=>{
      try{if(document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();}
      catch { $('fullscreen').textContent='请按 F11'; }
    };
    guide.oncancel=e=>{e.preventDefault();resume();};
    document.addEventListener('keydown',e=>{
      if (e.metaKey||e.altKey || !player) return;
      const code = e.code;
      if(!menu.hidden){
        if(e.repeat || e.ctrlKey)return;
        if(code==='KeyM'&&menuScreen==='pause'){e.preventDefault();enterGame();}
        if(code==='Escape'&&['controls','settings','modes','exit'].includes(menuScreen)){e.preventDefault();showMenu(menuOrigin);}
        return;
      }
      if(difficulty.open){
        if(e.repeat || e.ctrlKey)return;
        if(code==='KeyP'||code==='Escape'){e.preventDefault();chooseLevel();}
        else if(['Digit1','Digit2','Digit3'].includes(code)){
          e.preventDefault();chooseLevel(levelKeys[Number(code.at(-1))-1]);
        }
        return;
      }
      const gearKey=['KeyR','KeyQ','KeyE','Digit1','Digit2','KeyG'].includes(code) ||
        (trial && (code==='KeyP'||Object.hasOwn(supplyKeys,code)));
      const crouchAction=gearKey && (keys.has('ControlLeft')||keys.has('ControlRight'));
      if (e.ctrlKey && (guide.open || !(movementKeys.has(code)||crouchAction))) return;
      if(code==='KeyM'||code==='Escape'){
        e.preventDefault();
        if(!e.repeat) guide.open?resume():pauseGame();
        return;
      }
      if(guide.open) return;
      if (movementKeys.has(code)||gearKey) e.preventDefault();
      if(e.repeat) return;
      // Keep a quick Ctrl tap even if its keyup arrives before the next frame.
      if((code==='ControlLeft'||code==='ControlRight') && player.grounded && player.running &&
          (keys.has('KeyW')||keys.has('ArrowUp')) && (keys.has('ShiftLeft')||keys.has('ShiftRight'))){
        slideTap=true;
      }
      keys.add(code);
      if(code==='Space') player.jump();
      if(code==='KeyH'&&!campaign){
        hidden=!hidden;
        if(hidden){wave.clear();fields.clear();supplies.stow();} // Pure campus view exits the trial, like a map visit.
        updateDisplay();
      }
      if(code==='KeyV'){propShown=!propShown;updateDisplay();}
      if(code==='KeyR') replenish();
      if(code==='KeyQ') change();
      if(code==='Digit1'||code==='Digit2') change(code==='Digit1'?0:1);
      if(code==='KeyE')interact();
      if(code==='KeyG') discard();
      if(code==='KeyP') toggleWave();
      if(Object.hasOwn(supplyKeys,code))holdSupply(supplyKeys[code]);
      if(code==='Home') visit(0);
      if (code==='ShiftLeft'||code==='ShiftRight'||code==='ControlLeft'||code==='ControlRight') $('prompt').classList.add('invisible');
    });
    document.addEventListener('keyup',e=>keys.delete(e.code));
    window.addEventListener('blur',()=>{if(ready&&menu.hidden&&!guide.open&&!difficulty.open)pauseGame();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&ready&&menu.hidden&&!guide.open&&!difficulty.open)pauseGame();});
    document.addEventListener('pointerlockchange',()=>{
      const hadLock=locked;
      locked=document.pointerLockElement===world;
      if(locked&&pendingEntry)activateGame();
      else if(hadLock&&!locked&&!paused)pauseGame();
    });
    document.addEventListener('pointerlockerror',entryFailure);
    world.oncontextmenu=e=>e.preventDefault();
    world.onauxclick=e=>{if(e.button===1)e.preventDefault();};
    // Mouse buttons can overlap. Pointer events alone report only the first
    // button down and last button up, which can swallow a click while guarding.
    world.onmousedown=e=>{
      if(paused || guide.open || e.sourceCapabilities?.firesTouchEvents)return;
      if(e.button===1){e.preventDefault();zoom();}
      else if(e.button===2)raiseGuard();
      else if(locked && e.button===0)beginFire({pointerId:'mouse'});
    };
    window.addEventListener('mouseup',e=>{
      if(e.button===2){guarding=false;cells();}
      if(e.button===0)finishFire({pointerId:'mouse'});
    });
    world.onpointerdown=e=>{
      if(e.button!==0||paused||guide.open)return;
      audio.unlock();
      if(locked)return;
      if(dragging) return;
      // Bind a pending click to the item held on press. A later release
      // must not activate the slot restored at the end of a meal.
      dragging={id:e.pointerId,x:e.clientX,y:e.clientY,d:0,time:performance.now(),
        mouse:e.pointerType==='mouse',food:supplies.held,fired:supplies.consuming};
      world.setPointerCapture(e.pointerId);
      if(dragging.mouse && Survival.items[supplies.held]?.throwable){
        dragging.fired=true;
        beginFire(e);
      }
    };
    world.onpointermove=e=>{
      if(locked||paused||guide.open||!dragging||dragging.id!==e.pointerId)return;
      const dx=e.clientX-dragging.x,dy=e.clientY-dragging.y;
      dragging.d+=Math.abs(dx)+Math.abs(dy);
      dragging.x=e.clientX;dragging.y=e.clientY;
      pose(-dx*.004*sensitivity,dy*.004*sensitivity);
    };
    world.onpointerup=e=>{
      if(dragging?.id!==e.pointerId)return;
      const click=dragging.d<6&&dragging.mouse&&!dragging.fired&&dragging.food===supplies.held;
      dragging=null;
      if(click && (dragOnly||supplies.held))beginFire(e);
    };
    world.onpointercancel=world.onlostpointercapture=()=>{dragging=null;};
    document.addEventListener('mousemove',e=>{
      if(locked&&!paused)pose(e.movementX*.0022*sensitivity,-e.movementY*.0022*sensitivity);
    });
    for (const id of ['sprint','crouch']) {
      $(id).onclick=()=>setTouchMode(touchMode===id ? null : id);
    }
    $('leap').onpointerdown=()=>{if(!paused)player.jump();};
    function steer(e){
      const b=pad.getBoundingClientRect(),a=e.clientX-b.left-b.width/2,c=e.clientY-b.top-b.height/2,r=Math.max(b.width*.32,Math.hypot(a,c));
      padX=a/r;padY=c/r;
      pad.firstElementChild.style.transform='translate('+padX*b.width*.31+'px,'+padY*b.height*.31+'px)';
    }
    pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);steer(e);};
    pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))steer(e);};
    pad.onpointerup=pad.onlostpointercapture=pad.onpointercancel=resetPad;
    window.addEventListener('resize',()=>{dirty=true;if(guide.open)atlas.refresh(player.x,player.y,yaw);});
  }
  function fail(e){
    console.error(e);$('loading').hidden=false;
    $('load-text').textContent='场景载入失败，请按 Ctrl + R 重试。'+String(e.message||e);
    document.querySelector('.loader').hidden=true;
  }
  async function start(){
    world.addEventListener('webglcontextlost',e=>{e.preventDefault();fail(Error('WebGL 2'));});
    const raw=Uint8Array.fromBase64 ? Uint8Array.fromBase64(wushanData) : Uint8Array.from(atob(wushanData),c=>c.charCodeAt(0));
    wushanData='';
    draw=await createOvercastRenderer(world,raw,areas[0]);
    pick=createPicker(blocked.buffer,areas[0],mobile);
    effects=createImpacts(world);
    dropView=await createDropView(world);
    ground=(x,y)=>{
      const z=floorZ(x,y);
      const surface=pick([x,y,z],[0,0,-1],world.clientWidth/world.clientHeight);
      return surface && Math.abs(surface.point[2]-z+1.84)<.5 ? surface.point[2] : z-1.84;
    };
    const drops=placeDrops(layout,key=>anchor(landmarks.find(p=>p[0]===key)),ground);
    depots=placeDepots(landmarks,anchor,free,floorZ,ground);
    if(trial){
      supplies.place(anchor(landmarks[0]),ground);
      walkerView=createWalkerView(world);
    }
    gear=new Gear(drops,audio,shoot);
    player=new GroundMotion(free,floorZ);
    atlas=createAtlas(visit);
    try {view=createViewmodel($('prop'),trial?dropView:null);}
    catch(e){console.error(e);propShown=false;updateDisplay();message('手持图层暂不可用');}
    bind(); visit(0);
    ready=true;paused=true;showMenu(location.search==='?modes'?'modes':'home');
    $('loading').hidden=true;
    requestAnimationFrame(frame);
  }
  start().catch(fail);
})();

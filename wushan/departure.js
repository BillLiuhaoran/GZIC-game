// Only a confirmed boarding calls depart(). Gameplay stays paused until results.
(() => {
  'use strict';
  let voice;
  function stop(){
    voice?.pause();
    voice=null;
  }
  function broadcast(part){
    stop();
    voice=new Audio('assets/radio-'+part+'.wav');
    voice.volume=.87;
    voice.play().catch(()=>{}); // Captions are independent of audio permissions.
  }
  function depart(draw,props,goal,settle){
    const root=document.getElementById('departure');
    const caption=root.querySelector('p'),skip=root.querySelector('button');
    const frame=root.querySelector('iframe');
    const curtain=root.querySelector('.fade');
    let done=false,time=0,last=0,ready=false,cut=0;
    function loaded(event){
      if(event.source===frame.contentWindow && event.data==='town-ready'){
        ready=true;frame.style.visibility='visible';
      }
    }
    function finish(){
      if(done)return;
      done=true;
      stop();
      window.removeEventListener('message',loaded);
      document.removeEventListener('keydown',key,true);
      document.removeEventListener('visibilitychange',visibility);
      frame.remove();
      skip.onclick=null;
      root.hidden=true;
      document.body.classList.remove('cinematic');
      settle();
    }
    function visibility(){
      last=0;
      if(document.hidden)voice?.pause();
      else if(voice&&!voice.ended)voice.play().catch(()=>{});
    }
    function key(e){
      e.preventDefault();e.stopImmediatePropagation();
      if(!e.repeat&&(e.code==='Space'||e.code==='Escape'))finish();
    }
    const [x,y,z]=goal.point;
    const [a,b]=Campaign.at(Campaign.total-6);
    function move(t){
      const u=t*t*(3-2*t);
      const eye=[x+(a-x)*(.64+.42*u)-u*.7,y+(b-y)*(.64+.42*u),z+.47+u*1.35];
      const aim=[x,y,z+.54+.88*u];
      const ray=unit(sub(aim,eye));
      draw(eye,aim,25,true);
      props.draw(eye,ray,[goal],null,25);
    }
    function run(now){
      if(done)return;
      if(!document.hidden && last)time+=Math.min(.35,(now-last)/1000);
      last=document.hidden?0:now;
      if(!cut){
        if(time<4.15)move(Math.min(1,time/4.15));
        if(time>3.14)caption.textContent='请坐稳。';
        curtain.style.opacity=clamp((time-3.45)/.7,0,1);
        if(time>=4.15 && (ready||time>=5.45)){
          cut=time;
          root.classList.add('arrived');
          root.dataset.shot=ready?'town':'cover';
          caption.textContent='下一站，大学城校区。';
        }
      }else{
        curtain.style.opacity=Math.max(0,1-(time-cut)/.6);
        if(time>=7.25)root.classList.add('evacuated');
      }
      if(time>=10.3){finish();return;}
      requestAnimationFrame(run);
    }
    root.hidden=false;
    document.body.classList.add('cinematic');
    document.addEventListener('keydown',key,true);
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('message',loaded);
    skip.onclick=finish;
    frame.src='town.html';
    broadcast('end');
    requestAnimationFrame(run);
  }
  globalThis.Shuttle={broadcast,stop,depart};
})();

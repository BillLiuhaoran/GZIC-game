// Reusable pulse energy stations. Positions are relative to the arrival view.
(() => {
  'use strict';
  const profile={name:'弹药补给',color:'#aaff5c'};
  // Keep the gate displays clear and use the lakeshore and the flat bridge
  // deck. Other stops favour the left of the player's view.
  const offsets={gate:[4.08,3.4],lake:[1,-2],arch:[4,-.4],roadplate:[3.55,1.8]};
  function placeDepots(landmarks,anchor,free,floorZ,ground){
    const stations=[];
    for(const landmark of landmarks){
      const key=landmark[0],[x,y,yaw]=anchor(landmark);
      const s=Math.sin(yaw),c=Math.cos(yaw);
      const choices=[offsets[key], [3.55,-1.8],[3.55,1.8],[2.8,-1.3],[2.8,1.3],[2.7,0]];
      for(const offset of choices){
        if(!offset)continue;
        const [forward,right]=offset;
        const px=x+s*forward+c*right,py=y+c*forward-s*right,z=floorZ(px,py);
        const supported=(a,b)=>free(a,b)&&Math.abs(floorZ(a,b)-z)<.16;
        if(![-.4,0,.4].every(i=>[-.4,0,.4].every(j=>supported(px+i,py+j))))continue;
        if(stations.some(d=>Math.hypot(px-d.point[0],py-d.point[1])<1.5))continue;
        let height=floorZ(x,y),clear=true;
        for(let i=1;i<=24;i++){
          const a=x+(px-x)*i/24,b=y+(py-y)*i/24,next=floorZ(a,b);
          if(!free(a,b)||Math.abs(next-height)>.36){clear=false;break;}
          height=next;
        }
        if(!clear)continue;
        stations.push({depot:true,key,point:[px,py,ground(px,py)+.76],size:[.4,.4,.76],
          item:{type:'depot',profile}});
        break;
      }
    }
    return stations;
  }
  globalThis.placeDepots=placeDepots;
  if(typeof module!=='undefined' && module.exports)module.exports=placeDepots;
})();

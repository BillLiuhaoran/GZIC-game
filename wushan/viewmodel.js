/* Wushan — separate transparent WebGL view model. No changes to world rendering. */
(() => {
  'use strict';
  const unit = a => a.map(x=>x/(Math.hypot(...a)||1));
  const sub = (a,b) => a.map((v,i)=>v-b[i]);
  const add = (a,b,t=1) => a.map((v,i)=>v+t*b[i]);
  const cross = ([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
  function smooth(t,a,b){
    const x=Math.min(1,Math.max(0,(t-a)/(b-a)));
    return x*x*(3-2*x);
  }
  // Two separate paths meet the left hand at the exposed PX energy bay.
  function exchange(t){
    const {remove,insert,latch,end}=PulseState.timeline;
    const present=smooth(t,0,remove)*(1-smooth(t,latch+.1,end));
    const grip=smooth(t,.03,remove)*(1-smooth(t,latch+.05,end-.06));
    const fresh=t>=1.12;
    const out=smooth(t,remove,.8), drop=smooth(t,.76,1.115);
    const rise=1-smooth(t,1.12,insert), seat=1-smooth(t,insert,latch);
    const snap=smooth(t,latch-.06,latch)*(1-smooth(t,latch,latch+.11));
    const x=fresh?-160*seat+5*snap:-174*out;
    const y=fresh?-54*seat-510*rise:-51*out-540*drop;
    const z=fresh?32*seat+18*rise:42*out-20*drop;
    const twist=fresh?.18*seat-.44*rise:-.18*out-.24*drop;
    return {present,grip,fresh,snap,offset:[x,y,z,twist]};
  }
  function createMesh(){
    const verts=[];
    let group=0;
    const ink=0x21262c, black=0x15191d, metal=0x394348, dark=0x313639, olive=0x62695e;
    const brass=0xe1ad44, steel=0x878e8d, ice=0x70ffed;
    const lamp=1,cloth=2,rubber=3,alloy=4,shell=13;
    function tri(a,b,c,col,type=0){
      const n=unit(cross(sub(b,a),sub(c,a)));
      const rgb=[(col>>16)/255,((col>>8)&255)/255,(col&255)/255];
      if(type===0 && col===olive)type=shell;
      for(const v of [a,b,c])verts.push(...v,...n,...rgb,type,group);
    }
    function surface(rings,col,type){
      for(const r of [rings[0],rings.at(-1)])for(let j=2;j<r.length;j++) tri(r[0],r[j-1],r[j],col,type);
      for(let k=1;k<rings.length;k++){
        const a=rings[k-1],b=rings[k];
        for(let j=0;j<a.length;j++){
          const i=(j+1)%a.length;
          tri(a[j],a[i],b[i],col,type);tri(a[j],b[i],b[j],col,type);
        }
      }
    }
    function loft(cx,cy,sections,col,type){
      surface(sections.map(([z,w,h,c,dy=0])=>[[w-c,h],[w,h-c],[w,-h+c],[w-c,-h],[-w+c,-h],
        [-w,-h+c],[-w,h-c],[-w+c,h]].map(([x,y])=>[x+cx,y+cy+dy,z])),col,type);
    }
    function panel(x,y,a,b,w,h,c,col,type){
      const e=Math.min(1.5,w*.25,h*.25,(b-a)*.2);
      loft(x,y,[[a,w-e,h-e,c*.85],[a+e,w,h,c],[b-e,w,h,c],[b,w-e,h-e,c*.85]],col,type);
    }
    function tube(a,b,profile,col,type,n=16,ratio=1){
      const d=sub(b,a),axis=unit(d),ref=Math.abs(axis[0])<.8?[1,0,0]:[0,0,1];
      const u=unit(cross(axis,ref)),v=unit(cross(axis,u));
      surface(profile.map(([t,r])=>Array.from({length:n},(_,i)=>{
        const angle=2*Math.PI*i/n;
        return add(add(add(a,d,t),u,r*Math.sin(angle)),v,r*ratio*Math.cos(angle));
      })),col,type);
    }
    const rod=(a,b,r,col,type=alloy,n=12)=>tube(a,b,[[0,r*.78],[.08,r],[.92,r],[1,r*.78]],col,type,n);
    function stud(a,b,r){
      rod(a,b,r,black,rubber);
      rod(add(a,sub(b,a),.55),add(b,sub(b,a),.15),r*.72,steel);
      rod(b,add(b,sub(b,a),.25),r*.32,black,rubber,6);
    }
    loft(0,-4,[[185,35,22,8,-12],[258,45,37,11],[343,53,48,14],[548,47,46,12],
      [709,42,39,11],[827,34,35,9],[909,31,30,10]],ink,rubber);
    panel(0,-35,390,716,45,22,10,dark);
    for(let i=0;i<13;i++)panel(-2,-40,510+i*14,517+i*14,47,14,6,black,rubber);
    // Induction stack, teal light seams, ceramic shields.
    for(let i=0;i<8;i++){
      const z=675+i*19;
      rod([0,5,z],[0,5,z+14],41,i===0||i===7?olive:metal,0,24);
      rod([0,5,z+14],[0,5,z+19],38,i===1||i===6?ice:0x277478,lamp,24);
    }
    loft(0,2,[[818,36,36,9],[823,43,41,14],[873,40,38,13],[889,28,34,10]],olive);
    panel(0,1,851,862,42,40,13,brass);
    panel(0,1,881,919,32,33,9,metal,alloy);
    for(const s of [-1,1]){
      panel(43*s,6,622,857,6,14,4,ink,alloy);
      panel(49*s,8,658,801,2,4,1,olive);
      panel(50*s,9,689,757,1.5,1.4,.6,ice,lamp);
      loft(24*s,38,[[791,7,4,2],[822,8,20,3],[843,8,20,3],[869,7,5,2]],ink);
      panel(24*s,54,821,844,4,2.4,1,brass,lamp);
    }
    loft(0,4,[[336,49,37,10],[351,55,45,14],[459,55,46,12],[487,51,41,10],
      [638,47,41,12],[674,43,37,9]],metal);
    loft(0,12,[[321,44,27,8],[350,55,42,15],[435,55,42,15],[459,51,38,11]],olive);
    panel(0,9,403,421,55.7,45.6,15.5,brass);
    panel(0,9,397,401,55.8,45.7,15.6,ink);
    panel(0,9,424,428,55.8,45.7,15.6,ink);
    panel(0,9,462,475,54,43,13,black,rubber);
    panel(0,10,482,633,51,38,12,olive);
    for(const s of [-1,1]){
      panel(s*51,2,477,631,4.3,22,3.8,ink);
      panel(s*55,4,495,613,1.7,15,1.2,black,rubber);
      panel(s*57,4,498,610,1.3,12,.9,metal,alloy);
      for(let j=0;j<6;j++){
        const z=518+j*14.5;
        rod([s*58,-4,z],[s*58,12,z+6],3.2,black,rubber,8);
      }
      for(const z of [492,615,642])stud([s*50,18,z],[s*57,18,z],3.6);
      for(const z of [365,439])stud([s*53,22,z],[s*57,22,z],4.5);
      panel(s*57.3,-3,356,439,3.7,9,2,black,rubber);
      panel(s*60.7,-2,363,428,1.4,5.8,1.2,0x929887);
      rod([s*57,-12,383],[s*62,-16,424],2.7,black);
      rod([s*62,-16,424],[s*54,-18,467],2.7,brass);
      panel(s*36,42,476,633,4,4,2,steel,alloy);
    }
    // Low raised top console with a recessed emissive strip.
    panel(0,49,331,670,27,7,4,black,rubber);
    for(let j=0;j<10;j++)panel(0,54,498+j*15,508+j*15,24,4,2,metal);
    panel(0,57,526,622,7,2,1,ink);
    panel(0,59,532,587,2.5,.9,.4,0x4bc2bc,lamp);
    loft(0,54,[[328,22,10,4],[335,29,15,6],[415,29,15,7],[449,22,2,2]],ink);
    panel(0,57,326,331,21,8,3,black,rubber);
    for(let j=0;j<8;j++)panel(-15.4+j*4.42,57,325,327,1.43,3.4,1,j<6?ice:0x315550,lamp);
    panel(0,68,343,393,18,2.8,1.6,olive);
    panel(0,71,351,382,13,1,.6,dark);
    for(let j=0;j<3;j++){
      const z=354+j*9;
      rod([-8,72,z],[0,72,z+5],1.45,brass);
      rod([0,72,z+5],[8,72,z],1.45,brass);
    }
    loft(0,1,[[167,35,22,8,-12],[250,49,33,11],[289,55,42,14],[321,54,42,14],[335,49,39,12]],dark);
    for(let j=0;j<3;j++)panel(0,0,287+j*13,295+j*13,56,44,14,ink,rubber);
    for(const s of [-1,1]){
      panel(42*s,14,280,329,12,22,9,metal);
      stud([s*30,43,310],[s*30,48,310],3.3);
    }
    // Recessed dock, contrasting guides and detachable striped energy pack.
    panel(-56,-7,346,486,7,52,5,black,rubber);
    panel(-62,-6,355,480,3,45,2,metal,alloy);
    for(const y of [-45,32])panel(-65,y,357,480,3,3,1,brass,alloy);
    panel(-65,-6,367,468,2,18,1,black);
    for(let i=0;i<5;i++)panel(-68,-6,384+i*13,390+i*13,2,9,1,brass,alloy);
    group=1;
    panel(-84,-5,358,477,19,47,8,dark,alloy);
    panel(-87,-4,367,468,20,42,9,olive);
    panel(-87,-4,358,369,21,46,8,brass,alloy);
    panel(-87,-4,461,475,21,46,8,metal,alloy);
    panel(-84,-5,355,359,15,36,4,black,rubber);
    panel(-108,0,377,453,2.2,32,1,black,rubber);
    for(let i=0;i<6;i++){
      const z=382+11*i;
      panel(-111,5,z,z+6,1.6,18,1,ice,5);
    }
    for(const x of [-93,-84,-75])panel(x,-3,353,356,2.5,20,1,ice,5);
    for(const y of [-39,31])panel(-108,y,380,451,2,2,1,steel,alloy);
    for(const z of [371,456])stud([-104,27,z],[-110,27,z],3);
    // Supporting glove and stitched fabric sleeve.
    group=2;
    const sleeve=0x495244,pad=0x373c37,leather=0x292e30;
    const a=[-176,-147,305],b=[-83,-52,534],w=t=>add(a,sub(b,a),t);
    tube(a,b,[[0,62],[.23,51],[.41,55],[.47,48],[.69,51],[.8,48],[.87,51],[.91,46],[1,40]],sleeve,cloth,26,1.12);
    tube(w(.72),w(.93),[[0,49],[.08,52],[.25,52],[.35,49],[.82,47],[1,45]],pad,cloth,26,1.1);
    tube(w(.915),w(1.055),[[0,46],[.12,48],[.28,48],[.36,45],[.93,42],[1,38]],black,rubber,26,1.06);
    tube(w(.96),w(.977),[[0,47],[1,47]],0x727965,cloth,24,1.04);
    tube([-88,-52,528],[-53,-41,634],[[0,33],[.15,40],[.55,41],[.86,36],[1,26]],leather,rubber,20,1.15);
    tube([-100,-32,520],[-83,-8,585],[[0,15],[.16,22],[.56,23],[.83,18],[1,13]],pad,cloth,18,1.15);
    tube([-92,-27,552],[-71,8,604],[[0,15],[.2,20],[.69,18],[1,15]],leather,rubber,20,1.16);
    tube([-76,5,598],[-58,19,662],[[0,17],[.19,18],[.32,17],[.42,18],[.77,17],[.9,14],[.97,10],[1,4]],leather,rubber,18,.86);
    tube([-73,20,615],[-61,30,653],[[0,4],[.22,10],[.78,9],[1,4]],pad,cloth,14,.48);
    for(let i=0;i<3;i++)rod([-89+i*2,10+i*2,604+i*6],[-73+i*2,20+i*2,601+i*6],1.1,ink,rubber);
    for(let i=0;i<4;i++){
      const z=594+i*21;
      tube([-58,-46,z],[-8,-65,z+8],[[0,9],[.4,13],[.88,12],[1,8]],leather,rubber,12,.94);
    }
    group=0;
    tube([105,-121,205],[53,-64,411],[[0,54],[.37,61],[.63,47],[.83,51],[1,42]],sleeve,cloth,20,1.1);
    tube([59,-79,377],[29,-34,485],[[0,39],[.3,45],[.6,43],[.94,36],[1,25]],leather,rubber,18);
    // All three emitters share the wrist rig and the animated energy dock.
    // Extra mesh ranges are only drawn for the equipped variant.
    const bodies = {standard:verts.length/11};
    function ringFace(x,y,z,radius,width,col,mat,segments=40){
      const point=(i,r)=>[x+r*Math.cos(i*2*Math.PI/segments),y+r*Math.sin(i*2*Math.PI/segments),z];
      for(let i=0;i<segments;i++){
        const a=point(i,radius),b=point(i+1,radius);
        const c=point(i+1,radius-width),d=point(i,radius-width);
        tri(a,b,c,col,mat);tri(a,c,d,col,mat);
      }
    }
    const ceramic=0xd9d6ca,amber=0xd58a24,gold=0xffc253,amethyst=0xbc76ff;
    // SQ-8: pearl visor housing, a recessed amber lens and segmented rim.
    panel(0,62,466,685,30,10,4,black,rubber);
    panel(0,75,483,669,19,12,6,steel,alloy);
    tube([0,104,425],[0,104,740],[[0,38],[.05,41],[.17,40],[.25,30],[.72,30],
      [.84,38],[.97,38],[1,34]],ink,alloy,40);
    for(const z of [478,600,676]){
      const r=z===600?32:42;
      rod([0,104,z],[0,104,z+22],r,ceramic,alloy,32);
      rod([0,104,z+7],[0,104,z+11],r+.8,amber,0,32);
    }
    rod([0,104,426],[0,104,437],41,black,rubber,40);
    rod([0,104,422],[0,104,426],32,0x162e4c,6,40);
    ringFace(0,104,421,30,2,gold,lamp);
    ringFace(0,104,420,34,3,steel,alloy);
    for(let j=0;j<20;j++){
      const t=j*Math.PI/10;
      const p=r=>[r*Math.cos(t),104+r*Math.sin(t),420];
      rod(p(35),p(39),.85,j%5===0?gold:steel,j%5===0?lamp:alloy,6);
    }
    for(const s of [-1,1]){
      rod([s*27,103,542],[s*42,103,542],14,black,rubber,16);
      rod([s*42,103,542],[s*47,103,542],12,amber,alloy,16);
      panel(s*44,25,635,874,10,25,6,ceramic,alloy);
      panel(s*50,27,665,857,5,3,1,amber);
    }
    rod([0,1,889],[0,1,1115],28,ink,alloy,20);
    for(const z of [931,980,1029,1078]){
      panel(0,1,z,z+24,31,31,11,ceramic,alloy);
      panel(0,1,z+25,z+30,30,30,11,amber,alloy);
    }
    bodies.range=verts.length/11;

    // AR-5: paired violet induction rails and an illuminated five-step crown.
    for(const s of [-1,1]){
      loft(s*56,39,[[461,11,12,5],[494,25,34,9],[590,25,37,9],[684,17,25,6],
        [927,17,25,6],[979,15,18,6],[1015,9,7,4]],0x483d62,alloy);
      panel(s*62,78,502,576,14,6,3,brass,alloy);
      panel(s*56,65,665,940,10,4,2,amethyst,7);
      for(let i=0;i<5;i++){
        const z=669+i*54;
        panel(s*56,38,z,z+10,20,31,6,dark,alloy);
        panel(s*56,38,z+11,z+15,20,31,6,amethyst,7);
      }
      rod([s*17,64,438],[s*42,63,508],6,0x8954b8,7);
      rod([s*61,38,908],[s*29,5,990],8,brass,alloy);
    }
    panel(0,71,426,577,36,16,7,0x302642,rubber);
    panel(0,77,422,438,33,18,6,brass,alloy);
    panel(0,77,419,424,30,15,5,ink,rubber);
    for(let i=0;i<5;i++){
      panel((i-2)*11,77,417,420,3.8,10,1.5,amethyst,8+i);
    }
    for(let i=0;i<7;i++){
      const z=530+i*34;
      rod([0,74,z],[0,74,z+19],16,i%2?0x79628b:amethyst,i%2?alloy:7,16);
      rod([0,74,z+18],[0,74,z+34],13,amethyst,7,16);
    }
    bodies.charge=verts.length/11;

    // Seated slide. Each leg runs from the near thigh to a raised boot toe.
    // Positions here are in camera space, independent of the hand animation.
    for(const s of [-1,1]){
      group=s<0?-1:-2;
      const lead=s<0;
      const thigh=[lead?-146:58,-358,362];
      const knee=[lead?-193:16,lead?-296:-302,lead?648:580];
      const ankle=[lead?-242:-10,lead?-300:-332,lead?1050:927];
      tube(thigh,knee,[[0,110],[.33,106],[.6,98],[.66,102],[.78,90],[.9,86],[1,82]],sleeve,cloth,24,1.04);
      const calf=t=>add(knee,sub(ankle,knee),t);
      tube(knee,ankle,[[0,83],[.12,80],[.2,69],[.27,73],[.39,77],[.53,73],[.63,64],
        [.67,71],[.74,65],[.79,60],[.91,62],[1,53]],0x586354,cloth,22,1.05);
      for(const t of [.18,.55,.62]){
        const r=t===.18?78:t===.55?75:70;
        tube(calf(t-.02),calf(t+.02),[[0,r],[.3,r+2],[1,r]],pad,cloth,22,1.04);
      }
      const [kx,ky,kz]=knee;
      loft(kx,ky+58,[[kz-93,48,11,7,-18],[kz-61,67,23,13],[kz,70,26,14,7],
        [kz+62,60,20,11,4],[kz+86,40,13,6,-5]],black,rubber);
      panel(kx,ky+86,kz-42,kz+52,46,8,6,0x3e4749,rubber);
      for(const z of [-30,-9,12,33])panel(kx,ky+95,kz+z,kz+z+7,37,2,1,0x22282b,rubber);
      tube(calf(.66),ankle,[[0,64],[.09,68],[.27,64],[.41,58],[.8,61],[1,57]],leather,rubber,22);
      tube(calf(.68),calf(.75),[[0,66],[.3,70],[.8,70],[1,66]],black,rubber,22);
      // The sole runs behind the upper. Laces and eyestays face the camera.
      function boot(x,y,z){
        const tilt=s*.16, cs=Math.cos(tilt),sn=Math.sin(tilt);
        return add(ankle,[cs*x-sn*y,sn*x+cs*y,z+.11*y]);
      }
      function shoe(z,profile,col,mat,ratio){
        const sections=profile.map(([t,w])=>[t,w*ratio]);
        tube(boot(0,-56,z),boot(0,201,z),sections,col,mat,22,1/ratio);
      }
      const outline=[[0,39],[.08,53],[.31,56],[.49,51],[.67,60],[.85,62],[.95,52],[1,36]];
      shoe(65,outline,black,rubber,.28);
      shoe(52,outline,0x837663,rubber,.2);
      shoe(12,[[0,40],[.15,56],[.33,55],[.6,54],[.8,59],[.95,48],[1,30]],leather,rubber,.97);
      tube(boot(0,133,12),boot(0,205,14),[[0,60],[.11,62],[.52,58],[.86,48],[1,30]],0x373a3b,rubber,22,.96);
      tube(boot(0,134,12),boot(0,140,12),[[0,61],[.5,63],[1,61]],black,rubber,22);
      for(const side of [-1,1]){
        rod(boot(side*32,3,-34),boot(side*30,124,-30),9,0x453f37,cloth);
        for(let j=0;j<5;j++){
          const y=19+j*21;
          rod(boot(side*31,y,-40),boot(side*31,y,-47),4.6,steel,alloy,8);
          rod(boot(side*31,y,-47),boot(-side*30,y+17,-48),3.3,0xc2ae8f,cloth,7);
        }
        for(let j=0;j<4;j++){
          const y=102+j*19;
          rod(boot(side*42,y,64),boot(side*61,y,64),7,ink,rubber,8);
        }
      }
      rod(boot(-23,131,-42),boot(23,131,-42),2.9,0xc69246,cloth);
    }
    bodies.legs=verts.length/11;
    return {vertices:new Float32Array(verts),bodies};
  }

  const vs=`#version 300 es
  layout(location=0) in vec3 p;
  layout(location=1) in vec3 normal;
  layout(location=2) in vec3 coat;
  layout(location=3) in float surface;
  layout(location=4) in float part;
  uniform vec4 packMotion;
  uniform float grip;
  uniform vec4 shift;
  uniform vec4 pose;
  uniform vec4 kit;
  out vec3 local, n, cam, color;
  flat out int mat;
  mat2 rotation(float t){float c=cos(t),s=sin(t);return mat2(c,s,-s,c);}
  void main(){
    vec3 q=p-vec3(0,0,395);
    n=normal;
    if(part<0.){
      float reach=kit.w;
      float side=part< -1.5?1.:-1.;
      float flex=1.-reach;
      float inertia=sin(reach*3.14159);
      q=p;
      q.z-=flex*(195.+side*30.);
      q.x+=flex*side*40.+inertia*18.;
      q.y-=flex*(510.+38.*side);
      q.y+=reach*(side*3.*sin(kit.z*9.)+inertia*32.);
    }else{
      if(part>0.5){
        if(part>1.5){
          q+=vec3(-31.,-43.,-156.)*grip;
        }
        mat2 turn=rotation(packMotion.w);
        vec2 center=vec2(-84.,-5.);
        q.xy=center+turn*(q.xy-center);
        n.xy=turn*n.xy;
        q+=packMotion.xyz;
      }
      q.xy=rotation(pose.x)*q.xy; n.xy=rotation(pose.x)*n.xy;
      q.xz=rotation(pose.y)*q.xz; n.xz=rotation(pose.y)*n.xz;
      q.yz=rotation(pose.z)*q.yz; n.yz=rotation(pose.z)*n.yz;
      q+=vec3(145,-157,395)+shift.xyz;
    }
    float fy=min(1.03,shift.w*.58);
    gl_Position=vec4(2.*fy*q.x/shift.w,2.*fy*q.y-(1.-fy/1.03)*q.z,
                     1.06*q.z-240.,q.z);
    color=coat; mat=int(surface); local=p; cam=q;
  }`;
  const fs=`#version 300 es
  precision highp float;
  precision highp int;
  in vec3 local,n,cam,color;
  flat in int mat;
  uniform vec4 pose;
  uniform vec4 kit;
  uniform float oldPack;
  out vec4 frag;
  float hash(vec3 p){
    p=fract(p*.1031);
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
  void main(){
    vec3 V=normalize(-cam), N=normalize(n);
    if(dot(N,V)<0.) N=-N;
    vec3 L=normalize(vec3(-.52,.82,.38)), H=normalize(L+V);
    float dust=hash(floor(local*2.)), chip=hash(floor(local*vec3(.6,.9,.184)));
    float wear=step(.976,chip)*step(.56,dust);
    vec3 albedo=color;
    bool rangeModel=kit.x==1.,chargeModel=kit.x==2.;
    vec3 accent=rangeModel?vec3(1.,.72,.19):chargeModel?vec3(.78,.43,1.):vec3(.44,1.,.93);
    if(mat==6){
      vec2 uv=(local.xy-vec2(0.,104.))/32.;
      float radial=length(uv);
      vec3 lens=mix(vec3(.09,.04,.025),vec3(.94,.43,.067),smoothstep(-.6,1.,uv.y-.37*uv.x));
      lens+=vec3(.8,.53,.26)*exp(-16.*pow(abs(uv.y-.24*uv.x-.5),2.));
      lens*=1.-.85*smoothstep(.62,1.,radial);
      lens+=vec3(.82,.7,.36)*(1.-smoothstep(.01,.055,radial));
      frag=vec4(lens,1.);return;
    }
    if(mat>=7&&mat<=12){
      float energy=kit.y;
      float wave=.5+.5*cos(local.z*.043-15.*kit.z);
      float intensity=mat==7?.29+energy*(.52+.4*wave):
        .12+.96*smoothstep(float(mat-8)*.2,float(mat-7)*.2,energy);
      vec3 electric=mix(accent,vec3(1.,.89,1.),pow(energy,3.)*(.48+.25*wave));
      frag=vec4(electric*intensity,1.);return;
    }
    if(mat==5){
      frag=vec4(mix(accent,rangeModel?vec3(.96,.15,.04):vec3(1.,.36,.04),oldPack),1.);
      return;
    }
    if(mat==1){
      vec3 led=(color.g>color.r&&kit.x>0.)?accent*color.g:color;
      frag=vec4(led*(.96+pose.w*.42),1);return;
    }
    if(mat==13){
      if(rangeModel)albedo=vec3(.82,.81,.74);
      if(chargeModel)albedo=vec3(.29,.23,.38);
    }
    float shininess=mat==4?58.:(mat==3?23.:34.);
    float metal=mat==4?.58:(mat==2?.035:(mat==3?.12:.24));
    float spec=metal*pow(max(0.,dot(N,H)),shininess);
    float rim=pow(1.-max(.0,dot(V,N)),3.)*metal;
    if(mat==2){
      float weave=sin(local.y*5.+local.z*2.)*sin(local.x*4.+local.z*5.);
      albedo*=.94+.06*weave+.11*(dust-.5);
    }else if(mat!=3){
      albedo=mix(albedo,vec3(.74,.71,.61),.39*wear);
    }
    float ao=.80+.2*smoothstep(-55.,20.,local.y);
    vec3 ambient=mix(vec3(.42,.39,.36),vec3(.69,.77,.86),.5+.5*N.y);
    vec3 lit=albedo*(ambient+max(0.,dot(N,L))*vec3(.58,.52,.42))*ao;
    lit+=vec3(.81,.9,1.)*(rim*.62+metal*.45*pow(max(.0,N.y),5.));
    lit+=vec3(1.,.97,.87)*spec;
    lit+=(dust-.5)*.038+(chip-.5)*.018;
    if(local.y> -80.){
      lit+=accent*.38*pose.w*smoothstep(450.,930.,local.z);
      if(chargeModel)lit+=accent*kit.y*(.23+.12*sin(kit.z*9.))*smoothstep(305.,640.,local.z);
    }
    frag=vec4(lit,1.);
  }`;
  globalThis.createViewmodel=function(canvas,food) {
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true});
    if(!gl) return {render(){},dispose(){}};
    const program=gl.createProgram();
    for(const [kind,code] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
      const s=gl.createShader(kind);
      gl.shaderSource(s,code);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program,s);gl.deleteShader(s);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    const {vertices,bodies}=createMesh(), buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
    [3,3,3,1,1].forEach((size,i)=>{
      gl.vertexAttribPointer(i,size,gl.FLOAT,false,44,[0,12,24,36,40][i]);gl.enableVertexAttribArray(i);
    });
    const meal=food?createSupplyView(gl,food):null;
    gl.enable(gl.DEPTH_TEST);gl.useProgram(program);
    const shift=gl.getUniformLocation(program,'shift'),pose=gl.getUniformLocation(program,'pose');
    const packMotion=gl.getUniformLocation(program,'packMotion'),grip=gl.getUniformLocation(program,'grip');
    const oldPack=gl.getUniformLocation(program,'oldPack');
    const kit=gl.getUniformLocation(program,'kit');
    let last=-1,run=0,fall=0,scale=0,phase=0,sx=0,sy=0,wasHidden=false;
    function render({time=0,speed=0,running=false,grounded=true,swayX=0,swayY=0,kick=0,reload=0,
      hidden=false,type='standard',slide=0,lower=0,power=0,scoped=false,held=null,progress=0,guard=0,swing=0,side=1}={}) {
      const dt=last<0?0:Math.min(.075,Math.max(0,time-last)); last=time;
      if(hidden) {
        if(!wasHidden)gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        wasHidden=true;return;
      }
      wasHidden=false;
      const w=canvas.clientWidth||innerWidth, h=canvas.clientHeight||innerHeight;
      const ratio=Math.min(devicePixelRatio||1,1.5,Math.sqrt(2350000/(w*h)));
      const W=Math.max(1,Math.round(w*ratio)),H=Math.max(1,Math.round(h*ratio));
      if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
      gl.viewport(0,0,W,H);
      const ease=1-Math.exp(-dt*10);
      run+=((running?1:0)-run)*ease;
      fall+=((grounded?0:1)-fall)*ease;
      // Keep normal walking sway at about 75% of full sprint.
      scale+=(Math.min(speed*.18,1)*(grounded?1:.25)-scale)*ease;
      sx+=(swayX-sx)*ease;sy+=(swayY-sy)*ease;
      phase+=dt*(4.7+run*4.4)*Math.min(1,speed);
      const oscillate=Math.sin(phase)*scale, lift=Math.sin(2*phase-.8)*scale;
      const a=exchange(reload), r=a.present, stride=run*(1-r)*(1-slide);
      const tuck=slide*(1-r);
      const variant=type==='range'?1:type==='charge'?2:0;
      gl.uniform4f(kit,variant,power,time,slide);
      gl.uniform4fv(packMotion,a.offset);
      gl.uniform1f(grip,a.grip);
      gl.uniform1f(oldPack,a.fresh?0:a.grip);
      const surge=variant===2?Math.sqrt(kick):0;
      const tx=-16*guard-10*stride+(3+5*stride)*oscillate-7*sx+3*r+7*a.snap+102*tuck+45*lower+68*surge;
      const ty=63*guard+Math.sin(time*1.95)*1.15-25*stride-12*fall+(2+4*stride)*lift+6*sy+kick*6+55*r-5*a.snap-29*tuck-375*lower-72*surge;
      const tz=95*guard-kick*19-42*r-42*lower;
      const roll=-.42*guard-.065+.012*oscillate+.30*stride-.036*sx-.44*r+.038*a.snap+.17*tuck+.34*lower;
      const yaw=1.04*guard+.038-.20*stride+.012*sx+.51*r;
      const pitch=-.145*guard-.012+.095*stride+.017*fall-(variant===2?.012:.07)*kick+.01*sy+.065*r+.29*lower;
      gl.uniform4f(shift,tx,ty,tz,W/H);
      gl.uniform4f(pose,roll,yaw,pitch,kick);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      if(slide>0){
        gl.drawArrays(gl.TRIANGLES,bodies.charge,bodies.legs-bodies.charge);
        gl.clear(gl.DEPTH_BUFFER_BIT);
      }
      const custom=held||(['dual','axe'].includes(type)?type:(!type && guard?'guard':null));
      if(custom && meal){
        meal.render(custom,progress,time,W/H,oscillate,lift,sx,sy,stride,fall,tuck,{guard,swing,side,kick,lower});
        gl.useProgram(program);
        return;
      }
      meal?.reset();
      if(!type || scoped || lower>=1)return;
      gl.drawArrays(gl.TRIANGLES,0,bodies.standard);
      if(variant===1)gl.drawArrays(gl.TRIANGLES,bodies.standard,bodies.range-bodies.standard);
      if(variant===2)gl.drawArrays(gl.TRIANGLES,bodies.range,bodies.charge-bodies.range);
      if(kick>.1){
        // Project the emitter with the same pose as the rendered model.
        const reach=variant===1?725:variant===2?620:529;
        const f=Math.min(1.03,W/H*.58), d=reach*Math.cos(yaw);
        const depth=d*Math.cos(pitch)+395+tz;
        return [(145+tx-reach*Math.sin(yaw))*f*h/depth,
          h*((1-f/1.03)*.5-(ty-157-d*Math.sin(pitch))*f/depth)];
      }
    }
    return {render,dispose(){meal?.dispose();gl.deleteBuffer(buffer);gl.deleteProgram(program);}};
  };
})();

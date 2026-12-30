// Depth-tested props. Interaction heights: drops .27 m, depots .76 m, story 1.05 m.
(() => {
  'use strict';
  const vertex = `#version 300 es
    layout(location=0) in vec3 p;
    layout(location=1) in vec3 color;
    layout(location=2) in float light;
    uniform vec3 eye,forward,right,up,origin;
    uniform vec2 basis;
    out vec3 local;
    out vec3 paint;
    flat out float glow;
    void main(){
      vec3 rotated=vec3(mat2(basis.x,-basis.y,basis.y,basis.x)*p.xy,p.z);
      vec3 v=origin-eye+rotated;
      float d=dot(v,forward);
      const float n=1.84*.085;
      gl_Position=vec4(dot(v,right),dot(v,up),((7800.+n)*d-15600.*n)/(7800.-n),d);
      local=rotated; paint=color; glow=light;
    }`;
  const fragment = `#version 300 es
    precision highp float;
    in vec3 local;
    in vec3 paint;
    flat in float glow;
    uniform sampler2D prints;
    uniform vec3 eye,origin,accent;
    uniform float focus;
    out vec4 pixel;
    void main(){
      vec3 normal=normalize(cross(dFdx(local),dFdy(local)));
      vec3 view=normalize(eye-origin-local);
      if(dot(normal,view)<0.)normal=-normal;
      vec3 sun=normalize(vec3(.81,-.67,.765));
      float key=max(0.,dot(normal,sun));
      float shine=pow(max(0.,dot(normal,normalize(sun+view))),28.);
      float edge=pow(1.-max(0.,dot(view,normal)),3.);
      // Printed faces store interpolated UVs in the colour slot. Keep their
      // matte ink legible even when the illuminated tray is highlighted.
      if(glow<0.){
        vec3 ink=texture(prints,paint.xy,-.45).rgb;
        pixel=vec4(ink*(.83+.18*key+.055*normal.z)+.035*shine,1.);
        return;
      }
      vec3 c=paint*(.65+.16*normal.z+.46*key)+.26*shine+.11*edge;
      c+=accent*(.12+.32*focus)*edge;
      if(local.z < -.19){
        // A soft pool of reflected light on the tray underneath the prop.
        c+=accent*(.26+.24*focus)*exp(-dot(local.xy,local.xy)*13.);
      }
      if(glow>0.)c=mix(accent,vec3(1.),min(.94,glow+focus*.25));
      pixel=vec4(c,1.);
    }`;

  const amber=[1,.66,.035];
  const storyColors={memo:amber,record:[.05,1,.93],fuse:[1,.31,.025],coil:[.03,.94,1],terminal:amber,shuttle:amber};
  const colors={signAhead:amber,signBearL:amber,signBearR:amber,signTurnL:amber,signTurnR:amber,
    ...storyColors,
    block:[1,.25,.04],wreck:[1,.23,.05],wall:[1,.62,.08],bags:[1,.72,.14],signal:[.05,1,.83],standard:[.06,1,.88],range:[1,.68,.07],charge:[.72,.27,1],
    dual:[.32,.78,1],axe:[1,.35,.09],lure:[.05,1,1],flame:[1,.42,.04],
    bun:[1,.39,.34],milk:[.13,.92,.99],noodles:[1,.68,.12],depot:[.46,1,.08]};
  const carbon=0x151c26, dark=0x29313e, steel=0x566270, silver=0xacb7be, ivory=0xede9d8;
  function mesh(type,inHand=false){
    const data=[];
    const enamel={standard:0x207372,range:0xbc7223,charge:0x6d459d}[type];
    function rgb(tint){
      return [(tint>>16)/255,((tint>>8)&255)/255,(tint&255)/255];
    }
    function solid(p,tint){
      return [...p,...rgb(tint),0];
    }
    function print(p,u,v){
      return [...p,u/1024,v/512,0,-1];
    }
    function quad(a,b,c,d){
      data.push(...a,...b,...c,...a,...c,...d);
    }
    function section(rings,tint,glow=0){
      const color=rgb(tint);
      const tri=(a,b,c)=>{for(const p of [a,b,c])data.push(...p,...color,glow);};
      for(const cap of [rings[0],rings[rings.length-1]]){
        for(let j=2;j<cap.length;j++)tri(cap[0],cap[j-1],cap[j]);
      }
      for(let i=1;i<rings.length;i++){
        const a=rings[i-1],b=rings[i];
        for(let j=0;j<a.length;j++){
          const k=(j+1)%a.length;
          tri(a[j],a[k],b[k]);tri(a[j],b[k],b[j]);
        }
      }
    }
    function slab(x,y,z,w,d,h,tint,glow=0,bevel=.013){
      const b=Math.min(w*.22,d*.22,bevel);
      const outline=[[b,0],[w-b,0],[w,b],[w,d-b],[w-b,d],[b,d],[0,d-b],[0,b]];
      section([-1,1].map(s=>outline.map(([i,j])=>[x+i-w/2,y+j-d/2,z+s*h/2])),tint,glow);
    }
    // Octagonal shells, ceramic end caps and luminous loops share an X axis.
    function shell(y,z,profile,tint,glow=0,facets=8){
      section(profile.map(([x,r,h=r])=>Array.from({length:facets},(_,j)=>{
        const a=(j+.5)*Math.PI*2/facets;
        return [x,y+r*Math.cos(a),z+h*Math.sin(a)];
      })),tint,glow);
    }
    function band(x,width,r,z,tint,glow=0,h=r){
      shell(0,z,[[x-width/2,r,h],[x+width/2,r,h]],tint,glow);
    }
    // Each row describes one horizontal cross-section: z, radii, centre.
    function lathe(profile,tint,glow=0,n=16){
      section(profile.map(([z,rx,ry=rx,x=0,y=0])=>Array.from({length:n},(_,i)=>{
        const angle=i*2*Math.PI/n;
        return [x+rx*Math.cos(angle),y+ry*Math.sin(angle),z];
      })),tint,glow);
    }
    if(Object.hasOwn(storyColors,type)){
      // All five share a weighted foot and a yellow collar with a white light.
      // The interaction point sits at the centre of the object, not its base.
      const yellow=type==='record'?0x13e0c6:0xffba22,post=type==='shuttle'||type==='terminal';
      lathe([[-1.05,.36],[-.97,.36],[-.92,.27]],carbon,0,12);
      lathe([[-.92,.27],[-.88,.25],[-.83,.14],[-.35,.12]],steel,0,12);
      lathe([[-.54,.143],[-.38,.143]],yellow,0,12);
      lathe([[-.49,.149],[-.452,.149]],ivory,.93,12);
      if(!post){
        slab(0,0,-.32,.82,.56,.09,dark,0,.08);
        slab(0,0,-.264,.8,.54,.032,yellow,0,.08);
        slab(0,0,-.238,.78,.52,.025,ivory,.86,.08);
      }
      if(type==='record'){
        slab(0,0,-.003,.6,.31,.455,carbon,0,.05);
        slab(0,0,.24,.52,.27,.035,0x44fff3,.92);
        for(const side of [-1,1]){
          slab(0,.16*side,0,.52,.028,.34,0x043a40);
          for(let i=-3;i<=3;i++)slab(i*.061,.18*side,0,.029,.02,.07+.18*Math.cos(i*2)**2,0x59fff6,.9);
        }
      }else if(type==='memo'){
        // A broken receiver with an insulated handle, speaker grille and
        // folded paper clipped over the controls. Repeat on both faces.
        slab(0,0,-.005,.675,.32,.445,0x31545b,0,.05);
        slab(0,0,.225,.69,.336,.052,carbon,0,.05);
        slab(0,0,.354,.39,.065,.048,dark);
        lathe([[.248,.028,.028,-.285],[.56,.015,.015,-.342]],steel,0,8);
        lathe([[.55,.026,.026,-.342],[.6,.026,.026,-.35]],0xd64a27,0,8);
        for(const s of [-1,1]){
          slab(s*.17,0,.297,.05,.065,.105,dark);
          slab(-.153,s*.165,.114,.225,.028,.07,carbon);
          slab(-.22,s*.183,.114,.049,.014,.033,0xff3519);
          for(let j=0;j<5;j++)slab(-.152,s*.168,.022-j*.038,.228,.024,.019,carbon);
          section([.164,.177].map(y=>[[.01,s*y,.17],[.288,s*y,.17],
            [.288,s*y,-.082],[.214,s*y,-.155],[.01,s*y,-.155]]),0xffefac);
          section([.178,.182].map(y=>[[.214,s*y,-.155],[.288,s*y,-.082],[.214,s*y,-.082]]),yellow);
          slab(.145,s*.19,.162,.117,.032,.048,0xf99722,.24);
          for(let j=0;j<4;j++)slab(.134,s*.18,.087-j*.044,j===3?.112:.188,.007,.012,0x79522b);
        }
      }else if(type==='fuse'){
        // A warm faceted power cell with three visible contacts.
        lathe([[-.225,.203],[-.156,.203],[-.123,.174],[.31,.174],[.35,.202],[.41,.202]],dark,0,10);
        lathe([[-.118,.179],[.302,.179]],0xff691c,.08,10);
        for(const z of [-.135,.285])lathe([[z,.213],[z+.04,.213]],yellow,0,10);
        for(const s of [-1,1])slab(s*.179,0,.097,.063,.119,.5,steel);
        for(let i=-1;i<=1;i++){
          slab(i*.107,0,.456,.057,.088,.108,0xeaa351);
          slab(0,0,.09+i*.088,.111,.364,.032,ivory,.74);
        }
      }else if(type==='coil'){
        // Open loops keep the silhouette hollow, including at a distance.
        slab(0,0,-.167,.34,.29,.115,carbon);
        for(let i=-1;i<=1;i++){
          const rim=(a,b)=>{
            const r=.265+.032*Math.cos(b);
            return [r*Math.cos(a),i*.082+.032*Math.sin(b),.152+r*Math.sin(a)];
          };
          section(Array.from({length:25},(_,j)=>Array.from({length:6},(_,k)=>
            rim(j*Math.PI/12,k*Math.PI/3))),0x23dbe6,i===0?.62:.095);
        }
        for(const s of [-1,1])slab(s*.265,0,.152,.089,.265,.116,steel);
        slab(0,0,.417,.153,.257,.09,dark);
        slab(0,0,.417,.052,.265,.097,ivory,.73);
      }else if(type==='terminal'){
        slab(0,0,.007,.764,.444,.755,dark,0,.065);
        slab(0,0,.385,.85,.52,.08,steel,0,.07);
        slab(0,0,.44,.814,.476,.037,ivory,.17,.07);
        lathe([[.45,.079],[1.49,.043]],steel,0,10);
        for(let j=0;j<3;j++)slab(0,0,.85+j*.23,1.06-j*.22,.06,.06,ivory);
        lathe([[1.45,.069],[1.585,.069]],ivory,.79,10);
        for(const s of [-1,1]){
          slab(0,s*.226,.118,.625,.042,.36,0x0c252c);
          for(let i=-2;i<=2;i++)slab(i*.107,s*.252,.11,.062,.022,.286-.11*Math.abs(i),ivory,.37);
          slab(0,s*.246,-.164,.632,.207,.089,steel);
          for(let i=-2;i<=2;i++)slab(i*.101,s*.295,-.113,.074,.064,.025,ivory,i===2?.85:0);
        }
      }else{
        // Backlit shuttle pictogram, ticket reader and route lights below.
        lathe([[-.36,.111],[.52,.111]],dark,0,10);
        slab(0,0,.02,.377,.306,.397,yellow,0,.04);
        slab(0,0,.72,.834,.174,.795,carbon,0,.048);
        slab(0,0,1.14,.894,.25,.056,ivory,.69,.055);
        for(const s of [-1,1]){
          slab(0,s*.163,.02,.308,.036,.268,dark);
          slab(0,s*.189,.02,.2,.022,.043,ivory,.8);
          slab(0,s*.092,.75,.506,.022,.455,ivory,.32);
          slab(0,s*.108,.784,.419,.02,.187,0x182e3a);
          slab(0,s*.12,.926,.205,.017,.038,ivory,.92);
          for(const t of [-1,1]){
            slab(t*.163,s*.094,.49,.094,.023,.079,ivory,.8);
            slab(t*.163,s*.116,.602,.069,.018,.052,ivory,.94);
          }
        }
      }
      return data;
    }
    // The route has its own world props. z=0 is the foot of each model.
    if(type==='signAhead'||type.startsWith('signTurn')||type.startsWith('signBear')){
      // Local -Y faces approaching players. The plain metal back prevents
      // the arrow from appearing mirrored when returning for supplies.
      slab(0,0,.085,.76,.76,.21,0x595d57,0,.11);
      slab(0,0,.235,.54,.54,.15,steel,0,.05);
      slab(0,0,1.775,.153,.158,3.05,steel);
      for(const z of [.42,.71,1])slab(0,0,z,.166,.17,.113,ivory,.16);
      for(const z of [1.92,3.14])slab(0,0,z,1.91,.13,.1,silver);
      const plate=(w,h,y,color,light=0)=>{
        const b=.15;
        const rim=[[-w+b,-h],[w-b,-h],[w,-h+b],[w,h-b],[w-b,h],[-w+b,h],[-w,h-b],[-w,-h+b]];
        section([y,y-.036].map(v=>rim.map(([x,z])=>[x,v,2.53+z])),color,light);
      };
      plate(1.175,1.12,-.084,steel);
      plate(1.15,1.095,-.125,carbon);
      plate(1.103,1.048,-.17,ivory,.055);
      plate(1.032,.977,-.21,0x0b1b1e);
      const side=type.endsWith('L')?-1:1;
      const angle=type.startsWith('signBear')?side*Math.PI/4:0;
      const cs=Math.cos(angle),sn=Math.sin(angle);
      function arrow(points){
        section([-.255,-.284].map(y=>points.map(([x,z])=>
          [cs*x+sn*z,y,2.53+cs*z-sn*x])),ivory,.49);
      }
      if(type.startsWith('signTurn')){
        arrow([[-.62*side,-.78],[-.27*side,-.78],[-.27*side,.38],[-.62*side,.38]]);
        arrow([[-.27*side,.03],[.255*side,.03],[.255*side,.38],[-.27*side,.38]]);
        arrow([[.25*side,-.34],[.9*side,.205],[.25*side,.76]]);
      }else{
        arrow([[-.185,-.79],[.185,-.79],[.185,.155],[-.185,.155]]);
        arrow([[-.635,.15],[0,.86],[.635,.15]]);
      }
      for(const x of [-.94,.94])for(const z of [1.68,3.38])slab(x,-.26,z,.057,.03,.057,silver);
      return data;
    }
    if(type==='block'){
      // Cast concrete foot, tapered shoulders and a striped reflector rail.
      section([[0,.41],[.2,.41],[.55,.18],[.94,.16]].map(([z,d])=>
        [[-1.96,-d,z],[1.96,-d,z],[1.96,d,z],[-1.96,d,z]]),0x8e9087);
      for(const x of [-1.6,1.6]){
        slab(x,0,1.1,.105,.115,.94,steel);
        slab(x,0,1.65,.15,.16,.14,ivory,.32);
      }
      slab(0,0,1.32,3.92,.14,.35,0xc5bda9);
      for(let i=-4;i<=4;i++){
        const x=i*.412;
        section([-.076,.076].map(y=>[[x-.19,y,1.15],[x+.01,y,1.15],
          [x+.19,y,1.49],[x-.01,y,1.49]]),0xb33720);
      }
      for(const x of [-1.45,-.48,.48,1.45])slab(x,0,.75,.37,.377,.135,0xbf3622);
      return data;
    }
    if(type==='signal'){
      const h=3.95;
      slab(0,0,.1,1.5,1.5,.28,carbon);
      slab(0,0,.26,1.28,1.28,.12,steel);
      lathe([[.25,.121],[h,.083]],dark);
      for(const a of [h-.68,h-.48,h-.28])lathe([[a,.126],[a+.095,.126]],ivory,.14);
      lathe([[h-.12,.146],[h+.07,.146],[h+.18,.09]],ivory,.67);
      {
        slab(0,0,.81,1.11,.99,1.08,dark);
        slab(0,0,1.43,1.19,1.05,.18,silver);
        for(const s of [-1,1]){
          slab(.47*s,0,1.94,.077,.087,.98,steel);
          slab(.47*s,0,2.48,.08,.09,.22,0,.36);
          slab(0,s*.51,.91,.88,.05,.57,carbon);
          for(let j=0;j<5;j++)slab((j-2)*.127,s*.545,.83+j*.035,.08,.02,.08+j*.07,0,.28);
          slab(.56*s,0,.87,.025,.66,.12,0,.38);
        }
        for(let j=0;j<3;j++)slab(0,0,2.68+j*.22,1.43-.32*j,.085,.069,ivory);
      }
      return data;
    }
    if(type==='wreck'){
      const rust=0x873f28,soot=0x27292b;
      slab(0,0,.49,4.53,1.88,.38,soot,0,.25);
      slab(.05,0,.79,4.64,1.95,.42,rust,0,.19);
      slab(.09,0,1.02,4.42,1.9,.095,soot);
      section([[-1.58,.86,1.01],[-.95,.74,1.68],[.74,.68,1.57],[1.55,.85,1.04]].map(
        ([x,y,h])=>[[x,-y,1],[x,-y,h],[x,y,h],[x,y,1]]),0x172329);
      slab(-.08,0,1.64,1.86,1.57,.12,0x413635);
      for(const s of [-1,1]){
        slab(0,s*.76,1.31,.125,.09,.67,rust);
        slab(.22,s*.982,.71,.05,.022,.55,soot);
        slab(0,s*.99,.53,3.32,.03,.13,carbon);
        slab(2.25*s,0,.46,.27,2.02,.18,steel);
        slab(2.31,.65*s,.85,.09,.39,.145,0,.09);
        slab(-2.3,.65*s,.84,.09,.44,.22,0x7d1e13);
        for(const x of [-1.45,1.54]){
          const wheel=(r,half,tint)=>section([.82,half].map(y=>Array.from({length:14},(_,k)=>{
            const a=k*Math.PI/7;return [x+r*Math.sin(a),s*y,.412+r*Math.cos(a)];
          })),tint);
          wheel(.43,1.036,0x171719);wheel(.262,1.053,steel);wheel(.154,1.068,soot);
        }
      }
      slab(2.33,0,.738,.045,.82,.23,carbon);
      for(let j=0;j<5;j++)slab(1.42+j*.135,0,1.1,.074,1.26,.07,steel);
      return data;
    }
    if(type==='wall'){
      slab(0,0,.17,4.18,1.01,.42,0x555859);
      for(let j=0;j<7;j++){
        const x=(j-3)*.58,h=[1.25,1.33,.85,1.14,1.63,1.97,1.83][j];
        slab(x,0,h/2,.575,.68,h,j%2?0x918d81:0x878778);
        if(j===2||j===4||j===6)slab(x,0,h+.17,.044,.043,.55,0x5b3624);
        slab(x,0,.69,.573,.713,.22,j%2?carbon:0xefab36);
        slab(x,j%2?.39:-.39,.22,.41,.42,.44,steel);
      }
      return data;
    }
    if(type==='bags'){
      for(let j=0;j<5;j++)for(let i=0;i<5-j%2;i++){
        const x=(i-2+j%2*.5)*.812,y=Math.sin(i*31+j)*.042,z=j*.255;
        section([[0,.84],[.082,1],[.196,.96],[.264,.72]].map(([h,r])=>
          [[-.39,-.18],[-.29,-.35],[.32,-.33],[.41,-.185],[.39,.26],[.28,.34],[-.33,.32],[-.406,.17]].map(
            ([a,b])=>[x+a*r,y+b*r,z+h])),[0x857755,0x797555,0x94805a][(i+j)%3]);
      }
      return data;
    }
    // These meshes share their silhouette and colour between rack and hands.
    if(['dual','axe','lure','flame'].includes(type)){
      const tool=type==='dual'||type==='axe';
      if(!inHand){
        const width=tool?1.1:.64;
        slab(0,0,-.239,width,.49,.046,carbon,0,.06);
        slab(0,0,-.212,width-.03,.46,.018,0,.32,.055);
        slab(0,0,-.191,width-.06,.42,.03,dark,0,.05);
      }
      const start=data.length;
      if(type==='dual'){
        // One compact blue prop in each hand. Both appear together on the rack.
        for(const x of inHand?[0]:[-.245,.245]){
          slab(x,0,-.038,.113,.134,.26,carbon);
          slab(x,0,-.16,.135,.16,.04,steel);
          slab(x,.14,.101,.146,.49,.126,dark);
          slab(x,.11,.165,.142,.415,.042,0x356ba1);
          slab(x,.342,.13,.155,.11,.114,silver);
          slab(x,.39,.103,.12,.028,.088,carbon);
          slab(x,.045,.19,.047,.253,.014,0x85f6ff,.38);
          for(const s of [-1,1]){
            slab(x+s*.073,.09,.116,.008,.31,.025,0x7aeaff,.2);
            slab(x+s*.045,-.084,.193,.024,.03,.043,0x8cffff,.45);
            for(let j=0;j<4;j++)slab(x+s*.073,-.067+j*.029,.136,.011,.013,.075,steel);
          }
        }
        if(!inHand)for(let i=start;i<data.length;i+=7)data[i+1]-=.14;
      }else if(type==='axe'){
        lathe([[-.64,.046],[-.59,.057],[.69,.045],[.74,.056]],0x91452c,0,10);
        for(let j=0;j<12;j++){
          const z=-.56+j*.062;
          lathe([[z,.058],[z+.046,.056]],j%4===0?0xf87737:carbon,0,10);
        }
        lathe([[.47,.054],[.54,.073],[.77,.072],[.81,.055]],steel);
        const blade=(outline,width,color,glow=0)=>section([-width,width].map(x=>outline.map(([y,z])=>[x,y,z])),color,glow);
        blade([[-.14,.56],[-.14,.76],[.13,.76],[.31,.83],[.34,.61],[.28,.397],[.124,.544]],.046,0xb53c22);
        blade([[.25,.804],[.31,.83],[.34,.61],[.28,.397],[.215,.46],[.266,.618]],.049,ivory);
        blade([[.302,.826],[.31,.83],[.34,.61],[.28,.397],[.273,.407],[.33,.61]],.051,0xffb460,.26);
        slab(0,0,.655,.145,.153,.233,carbon);
        slab(0,0,.65,.149,.062,.168,0xff873c,.23);
        if(!inHand)for(let i=start;i<data.length;i+=7){
          const x=data[i],y=data[i+1],z=data[i+2];
          data[i]=.705*(z-.09);data[i+1]=x;data[i+2]=.705*(y-.091);
        }
      }else if(type==='lure'){
        lathe([[-.17,.067],[-.125,.145],[-.035,.182],[.036,.182],[.13,.145],[.17,.073]],dark,0,12);
        for(const z of [-.085,.004,.092])lathe([[z-.018,.185-Math.abs(z)*.22],[z+.018,.185-Math.abs(z)*.22]],0x46f9ff,.31,12);
        lathe([[.16,.081],[.19,.075],[.218,.04]],0x96ffff,.68,12);
        for(let j=0;j<6;j++){
          const a=j*Math.PI/3;
          slab(.159*Math.cos(a),.159*Math.sin(a),0,.044,.044,.155,steel);
        }
      }else{
        lathe([[-.18,.11],[-.15,.137],[.095,.137],[.14,.122],[.201,.053],[.311,.051]],0xa53517);
        lathe([[-.134,.139],[-.04,.139]],0xff8b14,.22);
        lathe([[-.038,.14],[.074,.14]],0x442124);
        lathe([[.246,.064],[.309,.064]],steel);
        lathe([[.307,.055],[.335,.048],[.41,.025,.022,.037],[.441,.009,.01,.031]],0xffbd4c,.47,8);
        for(let j=0;j<8;j++){
          const a=j*Math.PI/4;
          slab(.139*Math.cos(a),.139*Math.sin(a),.02,.035,.035,.071,0xffd781,.4);
        }
        if(!inHand)for(let i=start;i<data.length;i+=7)data[i+2]=data[i+2]*.71-.04;
      }
      return data;
    }
    if(type==='depot'){
      // Four identical panels keep the luminous energy mark readable from any side.
      const trim=0x95c742;
      slab(0,0,-.70,.80,.80,.12,carbon,0,.11);
      slab(0,0,-.62,.76,.76,.04,0,.12,.09);
      slab(0,0,-.45,.69,.69,.30,steel,0,.08);
      slab(0,0,-.10,.68,.68,.74,dark,0,.07);
      slab(0,0,.26,.76,.76,.105,trim,0,.08);
      slab(0,0,.34,.77,.77,.06,carbon,0,.085);
      for(const sign of [-1,1]){
        for(const t of [-1,1]){
          slab(.29*sign,.29*t,-.14,.14,.14,.75,ivory,0,.03);
          slab(.32*sign,.32*t,.487,.078,.078,.325,dark);
        }
        for(const axis of [0,1]){
          function panel(x,z,w,h,y,tint,light=0){
            if(axis)slab(y*sign,x,z,.022,w,h,tint,light);
            else slab(x,y*sign,z,w,.022,h,tint,light);
          }
          panel(0,-.06,.425,.486,.342,carbon);
          panel(0,.163,.386,.022,.356,0,.24);
          for(let i=-1;i<=1;i++)panel(i*.12,-.416,.084,.097,.35,0,.08);
          const mark=(u,z)=>[...(axis?[sign*.359,u]:[u,sign*.359]),z,0,0,0,.46];
          quad(mark(.015,.114),mark(.14,.114),mark(.03,-.078),mark(-.13,-.078));
          data.push(...mark(.13,-.02),...mark(-.019,-.02),...mark(-.123,-.238));
        }
      }
      // Faceted power core and illuminated roof of the kiosk.
      lathe([[.37,.232],[.43,.26],[.557,.26],[.619,.22]],0,.34,8);
      lathe([[.472,.268],[.501,.268]],0,.9,8);
      slab(0,0,.64,.75,.75,.077,carbon,0,.08);
      slab(0,0,.69,.756,.756,.03,0,.12,.08);
      slab(0,0,.73,.725,.725,.05,steel,0,.08);
      return data;
    }
    if(type==='bun'||type==='milk'||type==='noodles'){
      if(!inHand){
        lathe([[-.265,.216],[-.251,.246],[-.215,.246],[-.205,.22]],carbon);
        lathe([[-.246,.248],[-.224,.248]],0,.18);
        lathe([[-.205,.184],[-.199,.176]],steel);
      }
      const foodStart=data.length;
      if(type==='bun'){
        // A shallow, round bun resting on its edge. Tilt the iced face up
        // towards standing players, keeping the crust visible from the side.
        const tilt=inHand?.24:.59, sin=Math.sin(tilt),cos=Math.cos(tilt),n=32;
        function ring(r,depth,iced=false){
          return Array.from({length:n},(_,j)=>{
            const a=j*2*Math.PI/n,x=r*Math.cos(a),y=r*Math.sin(a);
            const p=[.278*x,.256*y*sin-depth*cos,.03+.256*y*cos+depth*sin];
            return iced?print(p,256+232*x,224-213*y):p;
          });
        }
        section([ring(.64,-.088),ring(.86,-.073),ring(.96,-.047)],0xc77c37);
        section([ring(.96,-.047),ring(1,-.014),ring(.995,.016)],0xe9a344);
        section([ring(.995,.016),ring(.965,.045)],0xf3bb60);
        let prev=ring(.965,.045,true);
        for(const [r,depth] of [[.88,.069],[.72,.087],[.45,.098]]){
          const next=ring(r,depth,true);
          for(let j=0;j<n;j++){
            const k=(j+1)%n;
            quad(prev[j],prev[k],next[k],next[j]);
          }
          prev=next;
        }
        const center=print([0,-.103*cos,.03+.103*sin],256,224);
        for(let j=0;j<n;j++)data.push(...prev[j],...prev[(j+1)%n],...center);
      }else if(type==='milk'){
        // Folded paper carton. Wrap the two broad faces around a raised seam
        // and crease the ends inwards, leaving the side panels on the box.
        const w=.21,d=.148,base=-.199,shoulder=.116,ridge=.242,top=.296;
        const seam=.0065,front=d+.0005;
        const paper=0xfffbe5, red=0xd72b21;
        slab(0,0,base+.014,w*2,d*2,.028,red,0,.003);
        const bottom=base+.028;
        slab(0,0,(bottom+shoulder)/2,w*2,d*2,shoulder-bottom,paper,0,.003);
        slab(0,0,-.166,w*2+.001,d*2,.004,red,0,.003);
        slab(0,0,(top+ridge)/2,w*2,.012,top-ridge,paper,0,.002);
        for(const s of [-1,1]){
          // Read left to right on both sides of the carton.
          const strip=(y,z,v)=>[print([s*w,s*y,z],568,v),print([-s*w,s*y,z],968,v)];
          const rows=[strip(seam,top,18),strip(seam,ridge,70),
            strip(front,shoulder,194),strip(front,base,494)];
          for(let i=1;i<rows.length;i++){
            const [a,b]=rows[i-1],[c,e]=rows[i];
            quad(a,b,e,c);
          }
          const left=[s*w,-front,shoulder],right=[s*w,front,shoulder];
          const lo=[s*w,-seam,ridge],hi=[s*w,seam,ridge],fold=[s*(w-.064),0,shoulder+.041];
          for(const [a,b,color] of [[left,right,0xede6cf],[left,lo,0xc8b99e],
            [lo,hi,0xa39076],[hi,right,0xe2d7bd]]){
            data.push(...solid(a,color),...solid(b,color),...solid(fold,color));
          }
          // Muted red rule and small side-panel printing.
          function rule(y,z,width,height,tint){
            const corner=(a,b)=>solid([s*(w+.001),y+a*width/2,z+b*height/2],tint);
            quad(corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1));
          }
          rule(0,.083,.219,.008,0x982436);
          for(let j=0;j<6;j++)rule(0,.062-j*.013,.217,.004,0xac9985);
          for(let j=0;j<17;j++)rule(.015+j*.006,-.099,j%3?.002:.004,.057,0x50433c);
        }
      }else{
        // Lacquered bowl with a cream lip, scallions and striped chopsticks.
        lathe([[-.2,.116],[-.17,.12]],ivory);
        lathe([[-.174,.122],[-.133,.171],[-.045,.218],[.066,.241]],0xd83226);
        lathe([[-.14,.166],[-.119,.181]],0xff983e);
        lathe([[.054,.24],[.065,.248],[.086,.248],[.092,.233]],0xfff3d5);
        lathe([[.092,.208],[.095,.209]],0xb73916);
        for(let i=-2;i<=2;i++){
          const y=i*.049, x=.163-.013*i*i;
          shell(y,.11,[[-x,.01],[-x*.75,.023],[-x*.28,.026,.044],[.022,.025,.024],
            [x*.55,.022,.041],[x,.014]],i%2?0xffbd35:0xffdf69,0,6);
        }
        for(const [x,y] of [[-.133,.01],[-.069,.084],[.031,.048],[.044,-.091],[-.098,-.065],[.122,-.047]]){
          slab(x,y,.152,.044,.032,.023,0x5bb23f);
          slab(x,y,.166,.023,.014,.006,0xc3ed67);
        }
        // The hand view moves the chopsticks separately.
        if(!inHand)for(const s of [-1,1]){
          const stick=(t,r)=>[.088+t*(.197+s*.025),r,r,.044+t*(.197-s*.033),.043+.084*t];
          lathe([stick(0,.009),stick(.77,.014)],0xffc97d,0,8);
          lathe([stick(.77,.015),stick(1,.016)],0x5c3024,0,8);
          lathe([stick(.85,.016),stick(.9,.016)],0xf6b74c,0,8);
        }
      }
      // Angle the printed fronts towards the south-gate arrival point.
      if(!inHand && (type==='bun'||type==='milk')){
        const angle=type==='bun'?.22:.38,c=Math.cos(angle),s=Math.sin(angle);
        for(let i=foodStart;i<data.length;i+=7){
          const x=data[i],y=data[i+1];
          data[i]=x*c+y*s;data[i+1]=y*c-x*s;
        }
      }
      return data;
    }
    // Two stepped luminous rims and recessed deck. No transparent pass needed.
    slab(0,0,-.232,1.12,.54,.032,carbon,0,.086);
    slab(0,0,-.211,1.10,.52,.013,0,.12,.078);
    slab(0,0,-.199,1.075,.466,.015,dark,0,.068);
    slab(0,0,-.188,1.014,.41,.01,carbon,0,.054);
    for(const s of [-1,1]){
      slab(s*.453,0,-.181,.022,.292,.008,0,.34);
      slab(s*.22,0,-.144,.079,.19,.086,steel);
      slab(s*.22,0,-.099,.089,.21,.019,carbon);
      for(let j=0;j<3;j++)slab(-.04+j*.04,s*.236,-.205,.022,.042,.018,ivory);
    }
    if(type==='standard'){
      // PX-36: layered teal induction stack with a segmented power strip.
      shell(0,0,[[-.51,.045,.067],[-.386,.078,.092],[-.32,.09,.11],
        [.09,.09,.11],[.22,.066,.074],[.46,.061,.07]],dark);
      band(-.274,.13,.11,0,enamel,0,.125);
      band(-.202,.019,.114,0,0,.18,.13);
      band(-.112,.144,.102,0,steel,0,.12);
      slab(-.056,0,.119,.31,.121,.038,carbon);
      for(let i=0;i<5;i++)slab(-.153+i*.044,0,.142,.028,.074,.012,0,.42);
      for(const s of [-1,1]){
        slab(-.052,s*.095,.005,.19,.017,.087,carbon);
        slab(-.052,s*.106,.005,.145,.008,.022,0,.34);
      }
      for(let j=0;j<5;j++){
        band(.139+j*.052,.036,.086,0,steel);
        band(.162+j*.052,.012,.078,0,0,.1);
      }
      band(.427,.086,.084,0,carbon);
      band(.473,.013,.077,0,0,.38);
      band(.493,.027,.066,0,steel);
    }else if(type==='range'){
      // SQ-8: split golden front forks and an elevated glass prism.
      shell(0,-.03,[[-.53,.096,.084],[-.45,.085,.09],[-.31,.044,.043],
        [-.23,.084,.085],[.108,.075,.08],[.18,.06,.07]],carbon);
      band(-.466,.048,.091,-.03,enamel,0,.095);
      band(-.411,.017,.081,-.03,0,.3);
      band(-.17,.104,.091,-.03,steel,0,.093);
      band(.104,.075,.089,-.03,ivory,0,.096);
      for(const s of [-1,1]){
        slab(.33,s*.057,-.015,.39,.042,.07,steel);
        slab(.317,s*.057,.03,.323,.03,.021,0,.12);
        slab(.44,s*.057,-.017,.099,.059,.084,enamel);
        slab(-.012,s*.076,-.033,.208,.022,.028,enamel);
      }
      slab(-.035,0,.069,.166,.085,.056,steel);
      shell(0,.137,[[-.247,.071],[-.217,.069],[-.165,.041],[.012,.041],
        [.076,.079],[.157,.079]],enamel,0,12);
      band(-.249,.011,.056,.137,0,.46);
      band(.094,.021,.085,.137,carbon);
      band(.162,.012,.071,.137,0,.55);
      band(-.075,.048,.056,.137,carbon);
    }else{
      // AR-5: open violet field cage with a faceted luminous core.
      shell(0,.01,[[-.51,.063],[-.42,.077],[-.27,.105],[-.16,.14]],dark);
      shell(0,.01,[[.16,.14],[.25,.124],[.34,.075],[.48,.072]],steel);
      shell(0,.01,[[-.16,.027],[-.103,.082],[0,.122],[.103,.082],[.16,.027]],0,.18,12);
      for(const s of [-1,1]){
        band(.205*s,.078,.151,.01,enamel);
        band(.154*s,.018,.154,.01,0,.56);
        band(.33*s,.025,.099,.01,carbon);
        for(const t of [-1,1]){
          slab(0,s*.108,.01+t*.093,.374,.044,.041,dark);
          slab(0,s*.109,.01+t*.117,.236,.021,.009,0,.26);
        }
      }
      for(let j=0;j<3;j++)band(.373+j*.042,.018,.087,.01,0,.15);
      band(.488,.057,.095,.01,carbon);
      band(.52,.012,.059,.01,0,.6);
    }
    return data;
  }

  globalThis.createDropView=async function(canvas){
    const artwork=new Image();
    artwork.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(supplyPrints);
    await artwork.decode();
    const gl=canvas.getContext('webgl2'), program=gl.createProgram();
    for(const [kind,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const s=gl.createShader(kind);
      gl.shaderSource(s,source); gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program,s);gl.deleteShader(s);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    // The campus renderer uses units 0–3. Upload the item artwork just once.
    const active=gl.getParameter(gl.ACTIVE_TEXTURE),current=gl.getParameter(gl.CURRENT_PROGRAM);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,artwork);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(active);
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program,'prints'),4);
    gl.useProgram(current);
    const loc={};
    for(const key of ['eye','forward','right','up','origin','accent','focus','basis'])loc[key]=gl.getUniformLocation(program,key);
    const oldBuffer=gl.getParameter(gl.ARRAY_BUFFER_BINDING),oldVAO=gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    const vao=gl.createVertexArray(),buffer=gl.createBuffer();
    const ranges={},vertices=[];
    for(const type of Object.keys(colors)){
      const model=mesh(type);
      ranges[type]=[vertices.length/7,model.length/7];
      vertices.push(...model);
      if(type==='lure'||type==='flame'){
        const fly=mesh(type,true);
        ranges[type+'Air']=[vertices.length/7,fly.length/7];
        vertices.push(...fly);
      }
    }
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
    for(const [i,size,start] of [[0,3,0],[1,3,12],[2,1,24]]){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,size,gl.FLOAT,false,28,start);
    }
    gl.bindVertexArray(oldVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER,oldBuffer);

    function draw(eye,dir,drops,focused,lens=21){
      let active=false, previous;
      for(const drop of drops){
        const {point,item:{type}}=drop;
        const dx=point[0]-eye[0],dy=point[1]-eye[1],dz=point[2]-eye[2];
        const road=drop.fork!==undefined||drop.junction!==undefined;
        const range=road||Object.hasOwn(storyColors,type)?85:45;
        if(dx*dx+dy*dy+dz*dz>range*range || dx*dir[0]+dy*dir[1]+dz*dir[2]<(road?-3:-.7))continue;
        if(!active){
          const aspect=canvas.clientWidth/canvas.clientHeight;
          const f=lens/18*Math.min(1,1.8/aspect)*Math.max(1,1.15/aspect);
          const side=unit(cross(dir,[0,0,1])),up=cross(side,dir);
          previous=gl.getParameter(gl.CURRENT_PROGRAM);
          gl.useProgram(program);gl.bindVertexArray(vao);
          gl.uniform3fv(loc.eye,eye);gl.uniform3fv(loc.forward,dir);
          gl.uniform3fv(loc.right,side.map(v=>v*f));gl.uniform3fv(loc.up,up.map(v=>v*f*aspect));
          active=true;
        }
        const angle=drop.angle||0;
        gl.uniform2f(loc.basis,Math.cos(angle),Math.sin(angle));
        gl.uniform3fv(loc.origin,point);
        gl.uniform3fv(loc.accent,colors[type]);
        gl.uniform1f(loc.focus,drop===focused?1:0);
        gl.drawArrays(gl.TRIANGLES,...ranges[drop.air?type+'Air':type]);
      }
      if(active){
        gl.bindVertexArray(oldVAO);gl.useProgram(previous);
      }
    }
    return {draw,artwork,heldMesh:type=>mesh(type,true)};
  };
})();

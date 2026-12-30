// Five wanderer costumes and three specialist silhouettes share one rig.
// All coordinates are in metres,
// with +Y forward. The scene owns the depth buffer and its instance array.
(() => {
  'use strict';
  const vertex = `#version 300 es
    layout(location=0) in vec3 p;
    layout(location=1) in vec3 color;
    layout(location=2) in float part;
    uniform vec3 eye,forward,right,up,origin;
    uniform vec4 motion,action,style,special;
    out vec3 world,ink;
    out vec2 shade;
    flat out int material;
    mat2 turn(float a){
      float s=sin(a),c=cos(a);
      return mat2(c,s,-s,c);
    }
    void main(){
      float yaw=motion.x, phase=motion.y, time=motion.z, stride=motion.w;
      float wind=action.x, flash=action.y, fall=action.z, strike=action.w;
      vec3 q=p;
      float s=sign(p.x),swing=sin(phase)*stride;
      float sway=sin(time*2.+style.y)*.023;
      float tilt=style.x+.048*cos(phase*2.)*stride+sway;
      // The wind-up pulls the shoulders back and raises both arms.
      tilt+=.19*strike-.22*wind-.16*flash;
      // Match hip height to the planted leg, including the bent knee, so
      // the supporting shoe stays on the path at the ends of the stride.
      float plant=.04-(cos(phase)<0.?-1.:1.)*swing*.43;
      float bob=.405*cos(plant)+.38*cos(plant-.09)-.781;
      float lean=style.y+sway+.047*swing;
      // Warn, commit and recover are driven by the encounter's action clock.
      float warn=special.y, rush=special.z, rest=special.w;
      float bend=0., raise=0.;
      bool heavy=special.x==7.;
      if(special.x==5.){
        tilt+=-.48*warn+.31*rest;
        raise=1.08*warn-.3*rest;
      }else if(special.x==6.){
        tilt+=.25*warn+.34*rush+.2*rest;
        bend=.61*warn+.24*rush+.47*rest;
        raise=-.7*warn+1.39*rush-.61*rest;
      }else if(heavy){
        tilt+=.23*warn+.36*rush+.39*rest;
        bend=.34*warn+.31*rest;
        raise=.87*warn+.62*rush-.35*rest;
      }
      if(bend>0.)bob=.405*cos(plant+bend)+.38*cos(plant-.09-bend)-.781;
      material=part<0.?2:part>=7.?1:0;
      shade=p.xy;
      if(part<0.){
        q.xy*=vec2(.45,.34)*(heavy?1.65:1.);
      }else{
        if(part>=4. && part<7.){
          float stepAngle=s*swing*.43+.04+bend;
          float lift=max(0.,cos(phase)*s)*stride;
          float knee=.09+lift*.61+2.*bend;
          if(part==6.)q.yz=turn(knee-stepAngle)*(q.yz-vec2(0.,.095))+vec2(0.,.095);
          if(part>=5.)q.yz=turn(-knee)*(q.yz-vec2(0.,.475))+vec2(0.,.475);
          q.yz=turn(stepAngle)*(q.yz-vec2(0.,.88))+vec2(0.,.88);
          q.z+=bob;
        }else{
          if(part==2. || part==3.){
            float reach=style.z+s*style.w-.33*s*swing+sway*1.8+raise;
            if(part==3.)q.yz=turn(.31+.3*wind-.07*s)*(q.yz-vec2(0.,1.074))+vec2(0.,1.074);
            q.yz=turn(reach+tilt+.64*wind+.9*strike)*(q.yz-vec2(0.,1.377))+vec2(0.,1.377);
            q.xz=turn(s*(.12+.19*wind))*(q.xz-vec2(.246*s,1.377))+vec2(.246*s,1.377);
          }else if(part==8. && special.x==5.){
            vec3 anchor=vec3(s*.18,.02,1.45);
            q=anchor+(q-anchor)*(1.+warn*(.28+.07*sin(time*27.)));
          }else if(part==1. || part==7.){
            q.xz=turn(lean*.95+sway)*(q.xz-vec2(0.,1.5))+vec2(0.,1.5);
            q.yz=turn(tilt*.55+sin(3.*time)*.04)*(q.yz-vec2(.04,1.5))+vec2(.04,1.5);
          }
          q.yz=turn(-tilt)*(q.yz-vec2(0.,.86))+vec2(0.,.86);
          q.xz=turn(lean)*(q.xz-vec2(0.,.86))+vec2(0.,.86);
          q.xy=turn(.12*swing)*q.xy;
          q.z+=bob;
        }
        if(heavy)q*=vec3(1.58,1.5,1.36);
        q.yz=turn(1.53*fall*fall)*q.yz;
        q.z-=.54*pow(fall,7.);
      }
      q.xy=turn(-yaw)*q.xy;
      world=q; ink=color;
      vec3 v=origin-eye+q;
      float d=dot(v,forward);
      const float n=1.84*.085;
      gl_Position=vec4(dot(v,right),dot(v,up),((7800.+n)*d-15600.*n)/(7800.-n),d);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    in vec3 world,ink;
    in vec2 shade;
    flat in int material;
    uniform vec3 origin,eye;
    uniform vec4 action,special;
    out vec4 pixel;
    void main(){
      if(material==2){
        pixel=vec4(.046,.053,.059,.48*(1.-smoothstep(.0,1.,length(shade)))*(1.-action.z));
        return;
      }
      vec3 n=normalize(cross(dFdx(world),dFdy(world)));
      vec3 v=normalize(eye-origin-world);
      if(dot(v,n)<0.)n=-n;
      float edge=pow(1.-max(0.,dot(n,v)),3.);
      float light=.65+.16*n.z+.44*max(0.,dot(n,normalize(vec3(.81,-.67,.765))));
      vec3 c=ink*light+edge*.1;
      c*=.76+.24*smoothstep(.0,.45,world.z);
      vec3 signalColor=special.x==6.?vec3(.02,.9,1.):special.x==7.?vec3(1.,.09,.03):vec3(.95,.27,.015);
      c+=action.x*signalColor*(.15+edge*.75);
      if(material==1)c=mix(ink,signalColor+vec3(.05,.01,.025),smoothstep(.0,.58,action.x));
      if(special.x>0.)c+=signalColor*special.y*(edge*.88+.12)+(material==1?vec3(.64*special.y):vec3(0.));
      pixel=vec4(mix(c,vec3(1.,.76,.58),.72*action.y),1.);
    }`;

  const dark=0x26222f,sole=0x1d1c29,skin=0x8fb5a0,bruise=0x506c68,cream=0xffefc6;
  // Jacket, sleeve, trousers, hair, trim.
  const fabrics=[
    [0x356b63,0x508a78,0x4b4847,0xd0d3c1,0x95ba90],
    [0xe5772c,0x3e4c60,0x374353,0x3f3132,0xffdd72],
    [0xa5375b,0x932f4c,0x493952,0x3a2b3d,0xffaa70],
    [0x3069bb,0x407cca,0x304051,0x332b30,0xb2ceff],
    [0x8654b7,0x7143a3,0x383554,0x402738,0xffbe3c],
    [0x613d32,0x984c22,0x412e36,0x51322a,0xffb12b],
    [0x174951,0x25858b,0x1b3541,0x163639,0x46fff1],
    [0x622631,0x813136,0x372831,0x362830,0xff4736]
  ];
  // Hunch, lateral tilt, arm extension and left/right asymmetry. Cosmetic only.
  const poses=[[.39,.04,.18,.13],[.23,-.08,.61,-.08],[.18,.12,.39,.26],
               [.28,-.05,.46,-.35],[.22,.035,.31,.21],
               [.17,.02,.36,.06],[.53,-.035,.43,-.12],[.19,0,.29,.09]];
  const silhouettes={caller:5,leaper:6,heavy:7};

  function build(data,look){
    let joint=0;
    function section(rings,tint){
      const rgb=[(tint>>16)/255,(tint>>8&255)/255,(tint&255)/255];
      function tri(a,b,c){for(const p of [a,b,c])data.push(...p,...rgb,joint);}
      for(const face of [rings[0],rings.at(-1)]){
        for(let i=2;i<face.length;i++)tri(face[0],face[i-1],face[i]);
      }
      for(let i=1;i<rings.length;i++){
        const a=rings[i-1],b=rings[i];
        for(let j=0;j<a.length;j++){
          const k=(j+1)%a.length;
          tri(a[j],a[k],b[k]);tri(a[j],b[k],b[j]);
        }
      }
    }
    function loft(x,y,rings,col,n=8){
      section(rings.map(([z,w,d,dx=0,dy=0])=>Array.from({length:n},(_,j)=>{
        const a=(j+.5)*Math.PI*2/n;
        return [x+dx+w*Math.cos(a),y+dy+d*Math.sin(a),z];
      })),col);
    }
    // Width, depth and height are full extents.
    function box(x,y,z,w,d,h,col,skew=0){
      section([-1,1].map(t=>[[-1,-1],[-1,1],[1,1],[1,-1]].map(([u,v])=>
        [x+u*w/2+t*skew/2,y+v*d/2,z+t*h/2])),col);
    }
    const [coat,sleeve,pants,hair,trim]=fabrics[look];
    const elder=look===0,work=look===1,scarf=look===2,hood=look===3,bag=look===4;
    const caller=look===5,leaper=look===6,heavy=look===7;
    const half=heavy?.295:work?.235:.206;
    loft(0,0,[[.8,.195,.147],[1.02,.184,.138],[1.35,half,.166],[1.433,.197,.123],[1.47,.102,.104]],coat);
    loft(0,.03,[[1.412,.084,.078],[1.58,.079,.081]],bruise);
    if(elder||scarf){
      loft(0,0,[[elder?.675:.749,.232,.162],[.95,.201,.149]],coat);
      box(0,.137,1.159,.104,.052,.48,elder?cream:dark);
      for(const s of [-1,1])box(s*.078,.154,1.265,.047,.02,.298,trim,s*.065);
      for(let i=0;i<3;i++)box(.043,.164,1.17-.09*i,.023,.011,.022,trim);
    }
    if(work){
      for(const s of [-1,1]){
        box(.124*s,.131,1.283,.044,.036,.325,trim,.02*s);
        box(.101*s,.132,.988,.14,.024,.111,0xbb511e);
        box(.101*s,.15,1.024,.144,.024,.03,coat);
      }
      box(0,.15,1.198,.037,.023,.488,dark);
      loft(0,0,[[1.09,.211,.154],[1.15,.219,.161]],trim);
    }
    if(scarf){
      loft(0,.029,[[1.371,.176,.155],[1.421,.202,.166],[1.498,.136,.104]],trim);
      box(-.12,.156,1.24,.087,.053,.35,trim,.102);
      box(-.165,.161,1.098,.097,.058,.045,cream,.012);
    }
    if(hood){
      box(0,-.192,1.2,.344,.21,.474,dark);
      box(0,-.309,1.146,.28,.067,.239,coat);
      loft(0,-.069,[[1.352,.185,.164],[1.464,.229,.199],[1.503,.152,.179]],sleeve);
      for(const s of [-1,1]){
        box(s*.157,.116,1.276,.052,.055,.365,dark,.036*s);
        box(s*.039,.162,1.344,.012,.014,.176,cream);
      }
      box(0,.14,1.024,.251,.049,.121,sleeve);
    }
    if(bag){
      box(0,.148,1.18,.133,.042,.49,cream);
      box(0,.181,1.223,.057,.031,.44,dark,.33);
      box(-.173,.136,.994,.265,.154,.19,trim);
      box(-.173,.212,1.035,.274,.044,.094,0xffdc70);
      box(-.173,.236,1.005,.036,.016,.05,dark);
    }
    if(caller){
      // Paired resonating sacs swell around the collar before a call.
      for(const s of [-1,1]){
        loft(s*.19,.006,[[1.25,.071,.08],[1.45,.154,.14],[1.58,.11,.104]],dark);
        joint=8;
        loft(s*.217,.024,[[1.314,.094,.127],[1.477,.16,.162],[1.593,.136,.123],
          [1.662,.064,.059]],trim);
        loft(s*.217,.024,[[1.466,.166,.169],[1.5,.162,.166]],0xffeb75);
        joint=0;
      }
      for(let i=0;i<3;i++)box(0,.159,1.338-i*.068,.19-i*.025,.055,.039,trim);
    }else if(leaper){
      // Swept fins stay visible from the back and the sides of a crouch.
      for(const s of [-1,1]){
        loft(s*.115,-.11,[[1.082,.053,.062],[1.31,.092,.115],[1.64,.008,.013,s*.136,-.25]],sleeve,5);
        joint=8;
        loft(s*.145,-.169,[[1.33,.065,.087],[1.69,.006,.009,s*.126,-.236]],trim,5);
        box(s*.109,.132,1.267,.048,.053,.35,trim,s*.119);
        joint=0;
      }
    }else if(heavy){
      // Overlapping, asymmetrical ridges give the brute a high slab shoulder.
      for(const s of [-1,1]){
        const h=s>0?1.61:1.544;
        loft(s*.235,-.013,[[1.193,.121,.153],[1.445,.179,.215],[h,.107,.16]],dark,6);
        loft(s*.235,-.013,[[1.416,.182,.219],[h+.01,.111,.164]],sleeve,6);
        joint=8;
        loft(s*.235,-.013,[[1.384,.177,.218],[1.423,.187,.222]],trim,6);
        box(s*.078,.164,1.228,.038,.043,.302,trim,s*.108);
        joint=0;
      }
      loft(0,0,[[.841,.218,.174],[1.026,.229,.18]],dark);
    }
    for(const s of [-1,1]){
      const x=s*.108;
      joint=4;
      loft(x,0,[[.422,.086,.082],[.673,.107,.12],[.919,.111,.116]],pants);
      joint=5;
      loft(x,0,[[.11,.067,.063],[.33,.086,.094],[.51,.084,.082]],pants);
      box(x,.074,.463,.114,.035,.088,work?dark:bruise);
      joint=6;
      const shoe=hood||bag?cream:dark;
      loft(x,.04,[[.018,.087,.16],[.054,.087,.16]],sole);
      loft(x,.04,[[.051,.087,.151],[.11,.082,.133],[.161,.078,.086,0,-.039]],shoe);
      box(x,.106,.109,.098,.044,.023,trim);
      joint=2;
      const arm=s*.246;
      loft(arm,0,[[1.046,.074,.079],[1.307,.091,.093],[1.38,.084,.091],[1.422,.054,.061]],sleeve);
      loft(arm,0,[[1.103,.081,.085],[1.143,.086,.088]],trim);
      joint=3;
      loft(arm,0,[[.799,.049,.046],[.956,.067,.064],[1.109,.071,.073]],work||hood?skin:sleeve);
      if(heavy)loft(arm,0,[[.731,.092,.098],[.913,.125,.123],[1.11,.083,.087]],dark,6);
      if(leaper)box(arm,.028,.675,.072,.06,.279,trim,-s*.068);
      loft(arm,0,[[.802,.054,.054],[.838,.059,.055]],bag||work?trim:bruise);
      box(arm,.007,.765,.096,.075,.11,skin);
      box(arm-.054*s,.023,.761,.038,.043,.076,bruise,s*.019);
      for(let j=-1;j<=1;j++)box(arm+j*.034,.022,.687,.027,.041,.076-Math.abs(j)*.015,skin,j*.01);
    }
    joint=1;
    loft(0,.046,[[1.502,.073,.081,0,.026],[1.562,.113,.12],[1.689,.136,.139],
      [1.768,.111,.117],[1.79,.07,.083]],skin);
    box(0,.16,1.554,.104,.022,.042,dark,.012);
    for(let j=-1;j<=1;j++)box(j*.027,.174,1.568,.017,.012,j?.012:.019,cream);
    box(0,.175,1.604,.029,.036,.043,bruise);
    for(const s of [-1,1]){
      box(s*.127,.036,1.618,.027,.047,.065,bruise);
      box(s*.057,.16,1.654,.089,.036,.065,dark,s*.014);
      box(s*.083,.15,1.609,.026,.023,.048,bruise,s*.018);
      joint=7;
      box(s*.055,.182,1.653,.056,.012,.029,look>4?trim:0x96fff2,s*.009);
      joint=1;
    }
    loft(0,.026,[[1.688,.144,.157],[1.767,.137,.145],[1.814,.087,.097]],hair);
    if(elder){
      for(const s of [-1,1]){
        box(s*.114,.039,1.685,.059,.116,.146,hair);
        box(s*.061,.181,1.698,.105,.026,.023,hair,.013*s);
      }
      loft(0,.127,[[1.452,.042,.043],[1.536,.099,.073]],hair);
    }else if(scarf){
      loft(0,-.049,[[1.457,.17,.121],[1.722,.157,.109]],hair);
      for(const s of [-1,1])box(.128*s,.056,1.611,.058,.125,.243,hair,-s*.023);
      box(-.066,.158,1.715,.09,.048,.095,hair,.068);
    }else if(hood){
      loft(0,.026,[[1.72,.154,.167],[1.814,.146,.146],[1.853,.071,.072]],dark);
      box(0,-.18,1.743,.234,.19,.037,trim);
      box(0,.193,1.747,.099,.016,.035,trim);
    }else if(bag){
      loft(0,-.144,[[1.504,.045,.05,.17,-.081],[1.698,.085,.079,.135,-.073],
        [1.846,.089,.084,.047],[1.871,.054,.063]],hair);
      box(0,-.086,1.823,.095,.079,.074,trim);
      box(.09,.147,1.718,.084,.061,.115,hair,-.048);
    }else{
      box(.014,.061,1.779,.221,.202,.067,hair,-.04);
      box(.053,.131,1.732,.114,.091,.081,hair,-.064);
    }
  }

  globalThis.createWalkerView=function(canvas){
    const gl=canvas.getContext('webgl2'),program=gl.createProgram();
    for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    const loc={};
    for(const name of ['eye','forward','right','up','origin','motion','action','style','special']){
      loc[name]=gl.getUniformLocation(program,name);
    }
    const savedBuffer=gl.getParameter(gl.ARRAY_BUFFER_BINDING),savedVAO=gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    const vao=gl.createVertexArray(), buffer=gl.createBuffer(),data=[];
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])data.push(x,y,.049,0,0,0,-1);
    const ranges=poses.map((_,look)=>{
      const start=data.length/7;
      build(data,look);
      return [start,data.length/7-start];
    });
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    for(const [i,size,start] of [[0,3,0],[1,3,12],[2,1,24]]){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,size,gl.FLOAT,false,28,start);
    }
    gl.bindVertexArray(savedVAO);gl.bindBuffer(gl.ARRAY_BUFFER,savedBuffer);

    function draw(eye,dir,actors,lens=21){
      const visible=actors.filter(a=>{
        const x=a.x-eye[0],y=a.y-eye[1],z=a.z+(a.kind==='heavy'?1.22:.9)+(a.lift||0)-eye[2];
        return a.fall!==1 && x*dir[0]+y*dir[1]+z*dir[2]>-1.3 && x*x+y*y+z*z<160*160;
      });
      if(!visible.length)return;
      const previous=gl.getParameter(gl.CURRENT_PROGRAM),oldVAO=gl.getParameter(gl.VERTEX_ARRAY_BINDING);
      const aspect=canvas.clientWidth/canvas.clientHeight;
      const f=lens/18*Math.min(1,1.8/aspect)*Math.max(1,1.15/aspect);
      const h=Math.hypot(dir[0],dir[1])||1,rx=dir[1]/h,ry=-dir[0]/h;
      gl.useProgram(program);gl.bindVertexArray(vao);
      gl.uniform3fv(loc.eye,eye);gl.uniform3fv(loc.forward,dir);
      gl.uniform3f(loc.right,rx*f,ry*f,0);
      gl.uniform3f(loc.up,ry*dir[2]*f*aspect,-rx*dir[2]*f*aspect,h*f*aspect);
      for(const shadow of [false,true]){
        if(shadow){
          gl.depthMask(false);gl.enable(gl.BLEND);
          gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        }
        for(const a of visible){
          const {x,y,z,yaw=0,phase=0,time=0,moving,wind=0,flash=0,fall=0}=a;
          const form=silhouettes[a.kind]||0,look=form||a.look||0;
          const t=Math.min(1,Math.max(0,a.action||0));
          const warn=a.state==='warn' && !fall ? .3+.7*t : 0;
          const rush=a.state==='rush' && !fall ? Math.min(1,.5+4*t,6*(1-t)) : 0;
          const rest=a.state==='recover' && !fall ? 1-t*t : 0;
          gl.uniform4f(loc.special,form,warn,rush,rest);
          gl.uniform3f(loc.origin,x,y,z+(shadow?0:(a.lift||0)*(1-fall)));
          gl.uniform4f(loc.motion,yaw,phase,time,Number(!!moving));
          gl.uniform4f(loc.action,wind,flash,fall,a.strike||0);
          gl.uniform4fv(loc.style,poses[look]);
          if(shadow)gl.drawArrays(gl.TRIANGLES,0,6);
          else gl.drawArrays(gl.TRIANGLES,...ranges[look]);
        }
      }
      gl.disable(gl.BLEND);gl.depthMask(true);
      gl.bindVertexArray(oldVAO);gl.useProgram(previous);
    }
    return {draw};
  };
})();

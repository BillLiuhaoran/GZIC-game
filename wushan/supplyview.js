// First-person food, gloves and utensils. Units and axes match the world
// supply meshes: X right, Y away from the eye, Z up. No tray in this view.
(() => {
  'use strict';
  const vert=`#version 300 es
    layout(location=0) in vec3 p;
    layout(location=1) in vec3 color;
    layout(location=2) in float material;
    uniform vec3 origin,angles;
    uniform vec2 lens;
    uniform float lengthScale;
    out vec3 pos,paint,local;
    flat out float kind;
    mat2 rotation(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
    void main(){
      vec3 q=p;
      q.z*=lengthScale;
      q.yz=rotation(angles.x)*q.yz;
      q.xz=rotation(angles.y)*q.xz;
      q.xy=rotation(angles.z)*q.xy;
      pos=q+origin;
      paint=color;kind=material;local=p;
      // Leave room below the food for the portrait touch controls.
      gl_Position=vec4(2.*lens.x*pos.x/lens.y,2.*lens.x*pos.z-.44*(1.-lens.x)*pos.y,
        pos.y-.08,pos.y);
    }`;
  const frag=`#version 300 es
    precision highp float;
    in vec3 pos,paint,local;
    flat in float kind;
    uniform sampler2D prints;
    out vec4 pixel;
    void main(){
      vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
      vec3 v=normalize(-pos);
      if(dot(n,v)<0.)n=-n;
      vec3 light=normalize(vec3(-.52,-.46,.88));
      float key=max(0.,dot(n,light));
      float rim=pow(max(0.,1.-dot(n,v)),3.);
      float gloss=pow(max(0.,dot(n,normalize(light+v))),24.);
      if(kind<0.){
        vec3 ink=texture(prints,paint.xy,-.25).rgb;
        pixel=vec4(ink*(.82+.21*key+.04*n.z)+.032*gloss,1.);
        return;
      }
      // Cloth, glove leather, and glazed ceramic have different highlights.
      vec3 color=paint*(.66+.44*key+.12*n.z);
      if(kind==2.){
        color*=.95+.06*sin(local.x*740.+local.y*335.)*sin(local.z*810.);
      }
      color+=vec3(.87,.93,1.)*(rim*.065+gloss*(kind==2.?.022:.105));
      pixel=vec4(color,1.);
    }`;

  const add=(a,b,k=1)=>a.map((n,i)=>n+b[i]*k);
  const unit=a=>{const length=Math.hypot(...a);return a.map(n=>n/length);};
  const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
  const smooth=(a,b,t)=>{
    const u=Math.min(1,Math.max(0,(t-a)/(b-a)));
    return u*u*(3-2*u);
  };

  // The palm and the gripped item move in the same coordinate frame.
  // The other hand has a separate pivot at the tips of its chopsticks.
  function build(food){
    const vertices=[],ranges={};
    const cloth=0x485343,pad=0x39403d,leather=0x303437,rubber=0x1e2325;
    const joint=[[0,.35],[.09,.79],[.25,1],[.74,.95],[.92,.73],[1,.25]];
    function tube(a,b,r,color,profile=joint,material=3,n=10){
      const d=add(b,a,-1),axis=unit(d);
      const u=unit(cross(axis,Math.abs(axis[2])<.85?[0,0,1]:[1,0,0])),v=cross(axis,u);
      const tint=[(color>>16)/255,(color>>8&255)/255,(color&255)/255,material];
      let prev;
      for(const [t,k] of profile){
        const center=add(a,d,t);
        const ring=Array.from({length:n},(_,i)=>{
          const angle=2*Math.PI*i/n;
          return [...add(add(center,u,r*k*Math.cos(angle)),v,r*k*Math.sin(angle)),...tint];
        });
        for(let j=0;j<n;j++){
          const l=(j+1)%n;
          if(prev)vertices.push(...prev[j],...prev[l],...ring[j],...ring[j],...prev[l],...ring[l]);
          if(j>1 && (t===0 || t===1))vertices.push(...ring[0],...ring[j-1],...ring[j]);
        }
        prev=ring;
      }
    }
    function sleeve(wrist,side){
      const elbow=add(wrist,[side*.34,-.39,-.52]),at=t=>add(elbow,add(wrist,elbow,-1),t);
      tube(elbow,wrist,.162,cloth,[[0,1.23],[.4,1.04],[.54,1.09],[.61,.93],
        [.75,1],[.79,.94],[.82,.99],[.94,.81],[1,.75]],2,16);
      tube(at(.75),at(.92),.166,pad,[[0,.94],[.07,1],[.33,.99],[.4,.94],[.97,.87],[1,.8]],2,16);
      tube(at(.89),at(1.035),.151,rubber,[[0,.96],[.11,1],[.31,1],[.41,.95],[.97,.87],[1,.8]],3,16);
      tube(at(.923),at(.94),.152,0x858975,[[0,1],[1,1]],2,16);
    }
    function finger(a,b,c,r){
      const d=unit(add(c,a,-1));
      tube(a,add(b,d,r*.75),r,leather);
      tube(add(b,d,-r*.74),c,r*.95,leather);
      tube(add(b,d,-r*.12),add(b,d,r*.1),r*.94,rubber,[[0,.94],[1,.94]]);
    }
    function grip(carton){
      const wrist=[.327,-.07,-.222];
      sleeve(wrist,1);
      tube(wrist,[.292,.031,.058],.124,leather,[[0,.89],[.28,1.03],[.68,.91],[.95,.74],[1,.57]],3,14);
      tube([.335,-.11,-.19],[.288,-.117,-.044],.074,pad,joint,2);
      for(let i=0;i<4;i++){
        const z=.065-i*.066;
        const y=carton?.165:.096+.21*z;
        finger([.319,.022,z-.048],[.267,y,z],[.122+i*.013,y+.012,z-.006],.038-i*.0017);
      }
      const front=carton?-.181:-.122;
      finger([.334,-.092,-.169],[.249,front,-.111],[.106,front,-.074],.054);
      tube([.232,front-.039,-.111],[.14,front-.04,-.082],.022,pad,joint,2);
    }
    function bowlHand(){
      const wrist=[-.32,-.071,-.245];
      sleeve(wrist,-1);
      tube(wrist,[-.203,-.018,-.078],.109,leather);
      for(let i=0;i<4;i++){
        const y=.112-i*.067;
        finger([-.244,y,-.115],[-.135,y,-.203],[.066-i*.014,y,-.221],.042);
      }
      finger([-.285,-.078,-.13],[-.242,-.144,.008],[-.147,-.179,.085],.046);
      tube([-.256,-.181,-.007],[-.193,-.209,.06],.019,pad,joint,2);
    }
    function straw(){
      const a=[-.111,-.067,.17],b=[-.111,-.067,.361],c=[-.19,-.193,.409];
      const stripe=[[0,1],[1,1]];
      for(const [p,q] of [[a,b],[b,c]]){
        tube(p,q,.016,0xfff9ec,stripe);
        const d=add(q,p,-1);
        for(const t of [.24,.65])tube(add(p,d,t),add(p,d,t+.10),.0164,0xc53731,stripe);
      }
      tube(add(c,unit(add(b,c,-1)),.001),add(c,unit(add(c,b,-1)),.001),.011,0x773431,stripe);
    }
    function chopsticks(){
      for(const s of [-1,1]){
        const at=t=>[.728*t,-.106*t+s*(.018+.021*t),t*(.219+s*.067)];
        tube(at(0),at(.77),.013,0xffd28a,[[0,.56],[1,1]],0,8);
        tube(at(.77),at(1),.014,0x7f2b1d,[[0,1],[1,1]],0,8);
        tube(at(.86),at(.9),.0145,0xfdbd56,[[0,1],[1,1]],0,8);
      }
      const wrist=[.782,-.21,-.093];
      sleeve(wrist,1);
      tube(wrist,[.639,-.087,.116],.108,leather);
      finger([.684,-.054,.098],[.557,.014,.196],[.464,-.088,.169],.046);
      finger([.683,-.022,.032],[.53,-.01,.062],[.458,-.082,.098],.041);
      finger([.651,-.063,-.016],[.546,-.115,.01],[.53,-.148,.072],.037);
      finger([.669,-.098,-.063],[.573,-.144,-.045],[.551,-.165,.015],.034);
      finger([.751,-.188,-.058],[.634,-.19,.075],[.523,-.125,.142],.053);
    }
    function noodles(){
      for(let j=-1;j<=1;j++){
        const point=t=>{
          const spread=smooth(0,.26,t);
          return [.006+spread*(j*.022+.012*Math.sin(12*t+2*j)),
            .012*j+.013*spread*Math.sin(6*t+j),.002-t*(.244+j*.018)];
        };
        for(let i=0;i<10;i++){
          tube(point(i/10),point((i+1)/10),.009,j?0xffcf52:0xffeb97,[[0,1],[1,1]],0,7);
        }
      }
    }
    function part(name,draw){
      const start=vertices.length/7;
      draw();
      ranges[name]=[start,vertices.length/7-start];
    }
    for(const type of ['bun','milk','noodles']){
      part(type,()=>{
        vertices.push(...food.heldMesh(type));
        if(type==='noodles')bowlHand();
        else grip(type==='milk');
        if(type==='milk')straw();
      });
    }
    for(const type of ['lure','flame','axe','dual'])part(type,()=>vertices.push(...food.heldMesh(type)));
    for(const s of [-1,1])part('fist'+s,()=>{
      const wrist=[s*.09,-.11,-.162];
      sleeve(wrist,s);
      tube(wrist,[s*.082,-.018,.027],.099,leather);
      for(let j=0;j<4;j++){
        const z=.028-.049*j;
        finger([s*.102,-.025,z],[s*.064,.082,z],[s*-.038,.066,z-.012],.029);
      }
      finger([s*.085,-.103,-.091],[0,-.095,-.032],[-s*.055,-.061,.015],.042);
    });
    part('throwHand',()=>grip(false));
    part('sticks',chopsticks);
    part('strands',noodles);
    return {vertices:new Float32Array(vertices),ranges};
  }

  globalThis.createSupplyView=function(gl,food){
    const program=gl.createProgram();
    for(const [kind,source] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
      const shader=gl.createShader(kind);
      gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    const uniforms={};
    for(const key of ['origin','angles','lengthScale','lens'])uniforms[key]=gl.getUniformLocation(program,key);
    const {vertices,ranges}=build(food);
    const vao=gl.createVertexArray(),buffer=gl.createBuffer(),texture=gl.createTexture();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
    for(const [i,n,start] of [[0,3,0],[1,3,12],[2,1,24]]){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,n,gl.FLOAT,false,28,start);
    }
    gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,food.artwork);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    function draw(part,position,angles,stretch=1){
      gl.uniform3fv(uniforms.origin,position);
      gl.uniform3fv(uniforms.angles,angles);
      gl.uniform1f(uniforms.lengthScale,stretch);
      gl.drawArrays(gl.TRIANGLES,...ranges[part]);
    }
    let previous=null,raisedAt=0;
    function render(type,t,time,aspect,step,lift,sx,sy,run,fall,slide,action){
      gl.useProgram(program);gl.bindVertexArray(vao);
      const scale=Math.min(1,aspect*.84);
      gl.uniform2f(uniforms.lens,scale,aspect);
      if(type!==previous){previous=type;raisedAt=time;}
      const raise=(1-smooth(0,.18,time-raisedAt))*(1-smooth(0,.2,t));
      const lower=smooth(.78,1,t);
      const carry=smooth(0,.42,t)*(1-smooth(.68,.96,t));
      const wobble=Math.sin(time*2)*.003;
      const offset=[step*.016-sx*.026,0,lift*.009+sy*.018+wobble-.05*run-.043*fall-.076*slide-(.48*raise+.69*lower)/scale];
      const right=Math.min(1,aspect*.78);
      if(type==='dual'||type==='axe'||type==='guard'){
        const {lower,kick,side,swing,guard}=action;
        const move=[step*.023-sx*.02,0,lift*.014+wobble-.065*run-.04*fall-.04*slide-lower*.92];
        if(type==='axe'){
          const wind=smooth(0,.18,swing),cut=smooth(.18,.54,swing),recover=smooth(.54,1,swing);
          const arc=wind-cut,follow=cut-recover;
          const pos=add(move,[(.46+.18*arc-.69*follow-.34*guard)*right,1.43+.18*follow,-.448+.24*arc+.21*guard]);
          const rot=[-.34+.48*arc-.69*follow,.16-.72*arc+1.04*follow+1.18*guard,.1];
          draw('axe',pos,rot);draw('fist1',pos,rot);
        }else for(const s of [-1,1]){
          const pulse=side===s?kick:0;
          const pos=add(move,[s*(.46-.18*guard)*right,1.21-.093*pulse,-.416+.18*guard+.036*pulse]);
          const rot=[.11+.27*pulse+.48*guard,s*(.07+.6*guard),s*(.29+.59*guard)];
          if(type==='dual')draw(type,pos,rot);
          draw('fist'+s,pos,rot);
        }
      }else if(type==='lure'||type==='flame'){
        const wind=smooth(0,.23,t),release=smooth(.23,.56,t);
        const pos=add(offset,[right*(.38+.23*wind-.61*release),1.57-.26*wind+.98*release,-.43+.22*wind+.08*release]);
        const rot=[-.09+.43*wind-.74*release,-.06+.32*release,-.25];
        if(t<.46)draw(type,pos,rot);
        draw('throwHand',pos,rot);
      }else if(type==='bun'){
        // Bring the top edge to the mouth, nibble twice, then lower the hand.
        const bite=Math.sin(Math.PI*smooth(.31,.52,t))+.58*Math.sin(Math.PI*smooth(.52,.70,t));
        draw(type,add(offset,[.388*right*(1-carry)+.022*carry,1.69-.65*carry-.086*bite,
          -.432+.219*carry-.068*bite]),[-.05+.22*carry,-.1+.23*carry-.09*bite,-.25+.18*carry]);
      }else if(type==='milk'){
        // A small drinking tilt pivots the straw towards the eye.
        const sip=smooth(.28,.50,t)*(1-smooth(.63,.82,t));
        const swallow=sip*Math.sin(t*44);
        draw(type,add(offset,[.397*right-.192*carry,1.78-.71*carry,-.441+.162*carry-.015*swallow]),
          [-.095+.68*sip+.028*swallow,-.09+.21*carry,-.39+.26*carry]);
      }else{
        const dip=Math.sin(Math.PI*smooth(0,.22,t));
        const pick=smooth(.14,.41,t)*(1-smooth(.72,.97,t));
        const eat=smooth(.40,.68,t)*(1-smooth(.73,.95,t));
        const bowl=add(offset,[-.202*right-.078*eat,1.62-.12*carry,-.456+.075*carry]);
        const tip=add(bowl,[.029+.206*eat,-.02-.735*eat,.163-.058*dip+.202*pick-.133*eat]);
        draw(type,bowl,[.119+.03*carry,0,.1]);
        draw('sticks',tip,[0,.02+.115*dip-.24*pick,.055+.28*eat]);
        const length=smooth(.15,.41,t)*(1-smooth(.51,.72,t));
        if(length>.02)draw('strands',tip,[.05,-.17*eat,0],length);
      }
      gl.bindVertexArray(null);
    }
    function reset(){previous=null;}
    function dispose(){
      gl.deleteBuffer(buffer);gl.deleteVertexArray(vao);gl.deleteTexture(texture);gl.deleteProgram(program);
    }
    return {render,reset,dispose};
  };
})();

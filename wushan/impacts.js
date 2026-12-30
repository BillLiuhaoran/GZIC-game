// Draw immediately after the campus pass, using its depth buffer for occlusion.
// All geometry here is transient. The original scene and its mesh are read-only.
(() => {
  'use strict';
  const vertex = `#version 300 es
    layout(location=0) in vec3 point;
    layout(location=1) in vec2 coord;
    layout(location=2) in vec4 tint;
    layout(location=3) in float style;
    uniform vec3 eye,forward,right,up;
    out vec2 uv;
    out vec4 col;
    flat out int shape;
    void main(){
      vec3 v=point-eye;
      float d=dot(v,forward);
      const float n=1.84*.085;
      gl_Position=vec4(dot(v,right),dot(v,up),
                       ((7800.+n)*d-15600.*n)/(7800.-n),d);
      // Ribbon texture coordinates must stay linear on screen even for a
      // distant endpoint. Undo perspective interpolation in the fragment.
      uv=style==6. ? coord*d : coord; col=tint; shape=int(style);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    in vec2 uv;
    in vec4 col;
    flat in int shape;
    out vec4 pixel;
    void main(){
      float r=length(uv), a=1.;
      vec3 c=col.rgb;
      if(shape==0){
        // Chipped rim, dark cavity, and a brief warm afterglow.
        float angle=atan(uv.y,uv.x+.00001);
        r*=1.+.09*sin(angle*7.)+.1*cos(angle*13.)+.06*sin(angle*19.);
        c=mix(vec3(.12,.105,.08),vec3(.88,.8,.63),smoothstep(.38,.57,r));
        c=mix(c,vec3(.22,.17,.13),smoothstep(.55,.71,r));
        c+=col.r*vec3(1.,.46,.06)*(1.-smoothstep(.25,.65,r));
        a=1.-smoothstep(.55,1.,r);
      }else if(shape==1){
        a=pow(max(0.,1.-r*r),3.);
      }else if(shape==2){
        a=(1.-smoothstep(.1,1.,abs(uv.y)))*(1.-smoothstep(.28,1.,abs(uv.x)));
      }else if(shape==3){
        float w=clamp(fwidth(r),.03,.16);
        a=1.-smoothstep(.045,.09+w,abs(r-.78));
      }else if(shape==4){
        a=1.-smoothstep(.76,1.,abs(uv.x)+abs(uv.y));
      }else if(shape==6){
        vec2 p=uv*gl_FragCoord.w;
        float w=abs(p.y);
        float edge=clamp(fwidth(w),.006,.055);
        float wave=sin(18.*p.x-42.*col.r);
        float band=.34+.015*wave;
        float halo=1.-smoothstep(.23,1.,w);
        c=mix(vec3(.72,.29,1.),vec3(.23,.035,.6),1.-smoothstep(band,band+.09,w));
        c=mix(c,vec3(.91,.67,1.),1.-smoothstep(band-.045-edge,band-.045+edge,w));
        c=mix(c,vec3(.54,.11,1.),1.-smoothstep(.225-edge,.225+edge,w));
        c=mix(c,vec3(.89,1.,1.),1.-smoothstep(.12,.18+.01*wave,w));
        a=max(halo*halo*.72,1.-smoothstep(band-edge,band+edge,w));
        a*=1.-smoothstep(.94,1.,p.x);
      }else{
        float spoke=pow(abs(cos(atan(uv.y,uv.x+.00001)*4.)),14.);
        a=(1.-smoothstep(.02,.29+.66*spoke,r))*(1.-r);
      }
      pixel=vec4(c,col.a*max(0.,a));
    }`;
  const add=(a,b,s=1)=>[a[0]+s*b[0],a[1]+s*b[1],a[2]+s*b[2]];
  const scaled=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
  const random=(lo,hi)=>lo+Math.random()*(hi-lo);
  const Z=[0,0,1];
  const corners=[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]];
  const lifetime=.68;

  globalThis.createImpacts = function(canvas) {
    const gl=canvas.getContext('webgl2');
    const prog=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,src);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(prog,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
    const loc={};
    for(const name of ['eye','forward','right','up'])loc[name]=gl.getUniformLocation(prog,name);
    // The campus renderer keeps its instance buffer bound between frames.
    const campusBuffer=gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    const vao=gl.createVertexArray(),buffer=gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    const data=new Float32Array(960*6*10);
    gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
    [3,2,4,1].forEach((size,i)=>{
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,size,gl.FLOAT,false,40,[0,12,20,36][i]);
    });
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER,campusBuffer);

    const bursts=[];
    const beamTime=.225;
    let ribbon=null;
    let used=0;
    function quad(o,u,v,style,color,alpha){
      if(alpha<=0 || used+60>data.length)return;
      for(const [x,y] of corners){
        for(let i=0;i<3;i++)data[used++]=o[i]+x*u[i]+y*v[i];
        data[used++]=x;data[used++]=y;
        data[used++]=color[0];data[used++]=color[1];data[used++]=color[2];
        data[used++]=alpha;data[used++]=style;
      }
    }

    function hit({point,normal,kind,distance,burstScale=1}) {
      const o=add(point,normal,.005+Math.min(.025,distance*.00018));
      const u=unit(cross(normal,Math.abs(normal[2])<.95?Z:[1,0,0])),v=cross(normal,u);
      const scale=Math.min(4,1+distance*.042)*burstScale, bits=[];
      const water=kind==='water', solid=kind==='solid',walker=kind==='walker';
      for(let i=0;i<(walker?11:water?24:18);i++){
        const a=random(0,2*Math.PI),s=random(.55,water?2.35:3.6);
        const direction=add(scaled(u,Math.cos(a)*s),v,Math.sin(a)*s);
        const vel=add(direction,normal,random(.6,water?4.3:2.55));
        const color=walker?(i%3?[.1,1,.94]:[.94,1,1]):solid?(i%3?[1,.65,.16]:[1,1,.78]):
          water?(i%3?[.92,1,1]:[.35,.8,.93]):(i%2?[.92,.94,.34]:[.33,.68,.12]);
        const size=solid||walker?random(.01,.022):random(.017,.04);
        bits.push({vel,color,life:random(.17,walker?.28:solid?.39:.6),size});
      }
      bursts.push({o,u,v,scale,kind,bits,age:.018});
      if(bursts.length>6)bursts.shift();
    }

    // A release leaves a single short-lived ribbon, never a synthetic hit.
    // The far end remains in world space while the near end follows the
    // projected first-person model through its release animation.
    function beam(eye,dir,hit){
      ribbon={end:hit?.point || add(eye,dir,180),age:0,offset:null};
    }
    function drawBeam(eye,dir,right,up,f,offset){
      const {end,age}=ribbon;
      if(offset)ribbon.offset=offset;
      const h=canvas.clientHeight, pixels=f*canvas.clientWidth/2;
      const [x,y]=ribbon.offset || [.12*h,.11*h];
      const delta=add(end,eye,-1);
      const dot=v=>v[0]*delta[0]+v[1]*delta[1]+v[2]*delta[2];
      const depth=dot(dir);
      if(depth<.16)return;
      const dx=pixels*dot(right)/depth-x,dy=pixels*dot(up)/depth+y;
      const len=Math.hypot(dx,dy);
      if(len<1)return;
      const side=add(scaled(right,-dy/len),up,dx/len);
      const near=Math.min(.55,depth*.8);
      const origin=add(add(add(eye,dir,near),right,x*near/pixels),up,-y*near/pixels);
      const t=age/beamTime, radius=Math.max(28,Math.min(canvas.clientWidth,h)*.077)*(1-.48*t*t);
      const opacity=Math.min(1,(1-t)*1.65);
      for(const [u,v] of corners){
        const start=u<0,point=start?origin:end;
        const width=radius*(start?near:.54*depth)/pixels;
        for(let i=0;i<3;i++)data[used++]=point[i]+v*side[i]*width;
        data[used++]=start?0:1;data[used++]=v;
        data[used++]=age;data[used++]=0;data[used++]=0;
        data[used++]=opacity;data[used++]=6;
      }
    }

    function draw(eye,dir,dt,lens=21,offset,zones=[],marker=null){
      if(!bursts.length&&!ribbon&&!zones.length&&!marker)return;
      const right=unit(cross(dir,Z)),up=cross(right,dir);
      const aspect=canvas.clientWidth/canvas.clientHeight;
      const f=lens/18*Math.min(1,1.8/aspect)*Math.max(1,1.15/aspect);
      used=0;
      if(marker){
        const color=marker.type==='lure'?[.18,1,1]:[1,.57,.13];
        const p=marker.point,r=Math.min(1.25,.38+.026*Math.hypot(...add(p,eye,-1)));
        quad(p,[r,0,0],[0,r,0],3,color,.96);
        quad(add(p,Z,.24*r),scaled(right,.18*r),scaled(up,.34*r),4,color,1);
      }
      if(ribbon){
        if(ribbon.age>=beamTime)ribbon=null;
        else{
          drawBeam(eye,dir,right,up,f,offset);
          ribbon.age+=dt;
        }
      }
      for(let i=bursts.length-1;i>=0;i--){
        const b=bursts[i],{o,u,v,scale,age:t,kind}=b;
        if(t>=lifetime){bursts.splice(i,1);continue;}
        const water=kind==='water',solid=kind==='solid',walker=kind==='walker';
        const puff=walker?[.32,.9,.85]:water?[.8,.96,1]:solid?[.82,.75,.62]:[.55,.69,.31];
        const radius=(.14+.49*t)*scale;
        const fade=1-t/lifetime;
        if(solid){
          quad(o,scaled(u,.083),scaled(v,.083),0,[Math.max(0,1-3*t),0,0],Math.min(.9,fade*3));
        }
        quad(add(o,Z,t*.26),scaled(right,radius),scaled(up,radius*.84),1,puff,fade*(walker?.22:.68));
        if(water){
          const rise=Math.min(.5,3*t)*scale;
          quad(add(o,Z,rise*.44),scaled(right,radius*.8),scaled(up,rise),1,[.93,1,1],fade*.92);
          for(const d of [0,.09]){
            if(t<d)continue;
            const r=(.19+2.5*(t-d))*scale;
            quad(o,scaled(u,r*1.1),scaled(v,r*1.1),3,[.06,.36,.42],fade*.68);
            quad(o,scaled(u,r),scaled(v,r),3,[.91,1,1],fade);
          }
        }
        if(t<.14){
          const r=(.38-t*1.6)*scale;
          quad(o,scaled(right,r),scaled(up,r),1,solid?[1,.58,.05]:[.3,1,.95],.9*(1-t/.14));
          quad(o,scaled(right,r*1.25),scaled(up,r*1.25),5,[1,1,.9],1-t/.14);
        }
        for(const {vel,color,life,size} of b.bits){
          if(t>=life)continue;
          const p=add(add(o,vel,scale*t),Z,-4.9*t*t*scale);
          const tail=add(vel,Z,-9.8*t);
          const side=cross(dir,tail);
          const width=scaled(side,scale*size/(Math.hypot(...side)||1));
          quad(p,scaled(tail,scale*(solid?.032:.024)),width,solid||walker?2:4,color,1-(t/life)**2);
        }
        b.age+=dt;
      }
      for(const {type,point:o,radius,age:t,life} of zones){
        const ring=(r,col,alpha)=>quad(o,[r/.78,0,0],[0,r/.78,0],3,col,alpha);
        if(type==='lure'){
          const phase=(t*(1.2+.24*t))%1;
          ring(.2+phase*2.3,[.12,.96,1],1-phase);
          const glow=.42+.25*Math.sin(19*t);
          quad(o,scaled(right,glow),scaled(up,glow),1,[.48,1,1],.89);
        }else if(type==='flame'){
          const fade=Math.min(1,life*2);
          ring(radius,[1,.39,.08],fade*.69);
          for(let j=0;j<42;j++){
            const r=radius*Math.sqrt(j/42),angle=j*2.4;
            const h=.69+.21*Math.sin(j*9+t*12)+.16*Math.cos(j-t*7);
            const p=add(o,[r*Math.cos(angle),r*Math.sin(angle),h*.33-.12]);
            quad(p,scaled(right,.86),scaled(up,h),1,[1,.21,.025],.8*fade);
            quad(p,scaled(right,.4),add(scaled(up,h),right,.14*Math.sin(t*7+j)),4,[1,.78,.08],.94*fade);
          }
        }else{
          const fade=life/.42,r=radius*(1-fade**3);
          const color=type==='pop'?[.17,.98,1]:[.77,.43,1];
          ring(r,color,fade);
          quad(o,scaled(right,r),scaled(up,r),1,color,.88*fade);
          quad(o,scaled(right,r*.76),scaled(up,r*.76),5,[1,1,1],fade);
        }
      }
      if(!used)return;
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,used);
      gl.uniform3fv(loc.eye,eye);gl.uniform3fv(loc.forward,dir);
      gl.uniform3fv(loc.right,scaled(right,f));gl.uniform3fv(loc.up,scaled(up,f*aspect));
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.TRIANGLES,0,used/10);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER,campusBuffer);
    }
    return {hit,beam,draw,get active(){return bursts.length>0 || !!ribbon;},
      clear(){bursts.length=0;ribbon=null;}};
  };
})();

// Lighting adapter for the bundled Wushan scene. Geometry and depth stay intact.
(() => {
  'use strict';
  const horizon='vec3(.65,.684,.704)';

  function lighting(src){
    // Apply the veil after tone mapping so that sky and distant objects meet
    // at the same display-space colour. Keep near silhouettes high contrast.
    const edits=[
      ['vec3(.135,.114,.092),vec3(.34,.435,.558)','vec3(.165,.162,.16),vec3(.36,.404,.452)'],
      ['vec3(1.54,1.228,.845)','vec3(.28,.295,.31)'],
      ['vec3(.69,.62,.11)','vec3(.095,.105,.091)'],
      ['amb*(.80+.20*s)*occ+key*nd*s','amb*(.88+.12*s)*occ+key*nd*(.35+.65*s)'],
      ['vec3(.49,.68,.8)','vec3(.33,.386,.423)'],
      ['(.16+.79*bounce)','(.08+.22*bounce)'],
      ['vec3(.67,.79,.87)',horizon],
      ['vec3(.19,.34,.39)','vec3(.145,.221,.252)'],
      ['float haze=1.-exp(-.00076*d*max(.69,1.-.0017*p.z)/(1.+abs(eye.z)*.0145));',
        'float haze=1.-exp(-.0031*max(0.,d-8.));'],
      ['c=mix(c,vec3(.61,.751,.86)+vec3(.43,.266,.12)*pow(max(0.,dot(sun,v)),3.),haze);',''],
      ['color=vec4(mix(tone(c-vec3(.024,.029,.03)*high),reflected,reflection),1.);',
        `vec3 rgb=mix(tone(c-vec3(.024,.029,.03)*high),reflected*.8,reflection);
         float grey=dot(rgb,vec3(.2126,.7152,.0722));
         vec3 cool=mix(vec3(grey),rgb,.59)*vec3(.81,.852,.89)+vec3(.012,.019,.029);
         color=vec4(mix(cool,${horizon},haze),1.);`]
    ];
    for(const [original,cloudy] of edits){
      if(!src.includes(original))throw Error('场景光照版本不匹配');
      src=src.replace(original,cloudy);
    }
    return src;
  }

  // A far-plane triangle uses the scene's repeatable grain on texture unit 2.
  // View rays, rather than screen UVs, keep clouds still when turning or zooming.
  function createSky(gl){
    const vertex=`#version 300 es
      out vec2 screen;
      void main(){
        screen=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
        gl_Position=vec4(screen,1.,1.);
      }`;
    const fragment=`#version 300 es
      precision highp float;
      in vec2 screen;
      uniform vec3 front,right,up;
      uniform sampler2D grain;
      out vec4 pixel;
      float cloud(vec2 p){
        float value=0., weight=.53;
        for(int i=0;i<5;i++){
          value+=textureLod(grain,p/256.,0.).r*weight;
          p=mat2(1.61,1.21,-1.21,1.61)*p+vec2(23.7,57.2);
          weight*=.51;
        }
        return value;
      }
      void main(){
        vec3 ray=normalize(front+right*screen.x+up*screen.y);
        float height=max(0.,ray.z);
        vec2 p=ray.xy*vec2(1.9,2.4)/(.24+height);
        float density=cloud(p+vec2(6.7,14.4));
        float detail=cloud(2.3*p+vec2(1.7,-1.1)*density);
        float light=smoothstep(.21,.79,.68*density+.32*detail);
        vec3 layer=mix(vec3(.232,.271,.32),vec3(.675,.708,.728),light);
        layer*=1.-.21*smoothstep(.13,.93,height);
        pixel=vec4(mix(${horizon},layer,smoothstep(.0,.305,height)),1.);
      }`;
    const sky=gl.createProgram(),vao=gl.createVertexArray();
    for(const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,code);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(sky,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(sky);
    if(!gl.getProgramParameter(sky,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(sky));
    const loc=name=>gl.getUniformLocation(sky,name);
    const frontLoc=loc('front'),rightLoc=loc('right'),upLoc=loc('up');
    gl.useProgram(sky);gl.uniform1i(loc('grain'),2);
    function draw(eye,target,lens,ratio){
      const front=unit(sub(target,eye)),right=unit(cross(front,[0,0,1])),up=cross(right,front);
      const f=lens/18*Math.min(1,1.8/ratio)*Math.max(1,1.15/ratio);
      gl.useProgram(sky);gl.bindVertexArray(vao);
      gl.uniform3fv(frontLoc,front);
      gl.uniform3fv(rightLoc,right.map(n=>n/f));
      gl.uniform3fv(upLoc,up.map(n=>n/(ratio*f)));
      gl.depthMask(false);gl.depthFunc(gl.LEQUAL);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.depthFunc(gl.LESS);gl.depthMask(true);gl.bindVertexArray(null);
    }
    draw.release=()=>{gl.deleteVertexArray(vao);gl.deleteProgram(sky);};
    return draw;
  }

  globalThis.createOvercastRenderer=async function(canvas,raw,meta){
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:!mobile,preserveDrawingBuffer:false});
    if(!gl)throw Error('WebGL 2');
    // Scope the shader substitution to the campus pass on this one context.
    const source=gl.shaderSource,own=Object.hasOwn(gl,'shaderSource');
    gl.shaderSource=function(shader,code){
      if(code.includes('uniform int waterPass;'))code=lighting(code);
      source.call(gl,shader,code);
    };
    let scene;
    try{scene=await renderer(canvas,raw,meta);}
    finally{
      if(own)gl.shaderSource=source;
      else delete gl.shaderSource;
    }
    const sky=createSky(gl);
    function draw(eye,target,lens,moving){
      if(!canvas.clientWidth||!canvas.clientHeight)return;
      scene(eye,target,lens,moving);
      sky(eye,target,lens,canvas.clientWidth/canvas.clientHeight);
    }
    draw.release=()=>{sky.release();scene.release();};
    return draw;
  };
})();

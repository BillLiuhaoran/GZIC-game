shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_schlick_ggx;
varying vec3 pos;
varying vec3 pigment;
varying flat float mat_id;
float hash(vec2 p) {
    vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
}
float noise2(vec2 uv) {
    vec2 ip=floor(uv), f=fract(uv);
    f=f*f*(3.0-2.0*f);
    return mix(mix(hash(ip),hash(ip+vec2(1.,0.)),f.x),mix(hash(ip+vec2(0.,1.)),hash(ip+1.),f.x),f.y);
}
void vertex() {
    pos=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
    pigment=vec3(UV,UV2.x);
    mat_id=UV2.y;
}
void fragment() {
    vec3 n=normalize(NORMAL);
    if(dot(n,VIEW)<0.){n=-n;}
    NORMAL=n;
    vec3 wn = (INV_VIEW_MATRIX*vec4(n,0.)).xyz;
    vec3 base=pigment;
    vec3 glow=vec3(0.);
    float rough=.87;
    float sheen=.21;
    float fade=1.-smoothstep(12.,65.,-VERTEX.z);
    float grain=hash(floor(pos.xz*192.+pos.y*173.))-.5;
    float facing = clamp(dot(n,VIEW),0.,1.);
    if(mat_id==1.) {
        vec3 refl=(INV_VIEW_MATRIX*vec4(reflect(-VIEW,n),0.)).xyz;
        float light=smoothstep(-.12,.42,refl.y);
        base=mix(base*vec3(.65,.83,.87),vec3(.31,.55,.69),light*.49);
        glow=vec3(.085,.15,.2)*light+vec3(.025,.055,.07);
        rough=.19; sheen=.65;
    } else if(mat_id==2.) {
        float w=noise2(pos.xz*vec2(.6,3.4)+TIME*vec2(.23,.45));
        float w2=noise2(pos.xz*vec2(1.7,6.)+TIME*vec2(.32,-.7));
        float r=(w+w2-1.);
        NORMAL=normalize(n+(VIEW_MATRIX*vec4(.05*r,0.,.15*r,0.)).xyz);
        base=mix(vec3(.016,.172,.184),vec3(.24,.55,.62),clamp(.55*pow(1.-facing,4.)+.32*r,0.,1.));
        glow=vec3(.34,.58,.67)*(.34*pow(1.-facing,6.)+smoothstep(.51,.82,r)*.43);
        rough=.26; sheen=.53;
    } else if(mat_id==3.) {
        base*=vec3(.85,1.,.89)*(.83+.27*noise2(pos.xz*.72)+.21*grain*fade);
    } else if(mat_id==4. || mat_id==5. || mat_id==8.) {
        bool brick=mat_id==5.;
        vec2 plane=abs(wn.y)>.60?pos.xz:vec2(abs(wn.x)>abs(wn.z)?pos.z:pos.x,pos.y);
        vec2 uv=plane*(brick?vec2(2.65,8.):(mat_id==8.?vec2(4.,.35):vec2(1.,1.45)));
        if(brick){uv.x+=.5*mod(floor(uv.y),2.);}
        vec2 grad=max(fwidth(uv),vec2(.004));
        vec2 edge=abs(fract(uv+.5)-.5)/grad;
        float lines=1.-smoothstep(0.,.82,min(edge.x,edge.y));
        base*=1.+(.07*grain+.065*(hash(floor(uv))-.5)-lines*.21)*fade;
    } else if(mat_id==6.) {
        glow=base*.13;
        base*=vec3(.93,1.,.99);
    } else if(mat_id==7.) {
        base*=1.+grain*.18*fade;
    } else if(mat_id==9.) {
        glow=base*.12;
    }
    ALBEDO=base;
    EMISSION=glow;
    ROUGHNESS=rough;
    SPECULAR=sheen;
}

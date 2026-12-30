shader_type sky;
render_mode use_quarter_res_pass;
float noise2(vec2 q) {
    vec2 u = fract(q);
    u = u*u*(3.0 - 2.0*u);
    vec2 p = floor(q);
    vec4 dots = vec4(0.,1.,137.,138.) + p.x + p.y*137.;
    vec4 v = fract(sin(dots)*13583.15);
    return mix(mix(v.x,v.y,u.x),mix(v.z,v.w,u.x),u.y);
}
void sky() {
    vec3 d = EYEDIR;
    float h = max(0.0,d.y);
    float flare = max(0.0,dot(d,normalize(vec3(0.43,0.8,0.58))));
    vec3 air = mix(vec3(0.83,0.92,1.03),vec3(0.098,0.375,0.78),pow(min(1.,h*1.8),0.58));
    if (AT_QUARTER_RES_PASS || AT_CUBEMAP_PASS) {
        vec2 uv=d.xz/max(h+0.07,0.05)*2.0;
        uv.y*=1.7;
        float f=0.0;
        float amp=0.52;
        mat2 rot=mat2(vec2(1.66,1.22),vec2(-1.22,1.66));
        for(int i=0;i<6;i++) {
            f+=amp*noise2(uv);
            uv = rot*uv+vec2(44.,12.);
            amp*=.52;
        }
        float cloud=smoothstep(.51,.76,f)*smoothstep(.015,.25,h);
        COLOR=mix(air,mix(vec3(.76,.84,.94),vec3(1.35,1.33,1.26),f),cloud*.92);
    } else {
        COLOR=QUARTER_RES_COLOR.rgb;
    }
    COLOR+=vec3(1.0,.87,.61)*(.38*pow(flare,12.)+1.2*pow(flare,280.)+2.8*smoothstep(.99975,.99994,flare));
    if(d.y<0.){ COLOR=mix(vec3(.82,.89,.92),vec3(.22,.26,.24),smoothstep(0.,.18,-d.y)); }
}

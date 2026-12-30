// Adapted from Geezer565 / scut-campus-walk v1.0.7 docs/walk.js (GPL-3.0-only).
const landmarks=[["gate", "南门", -5, -49, 0, 0.018], ["wstone", "南门题字", 0, -39.6, -0.013, -0.064], ["inscribed", "南门碑记", 0, -28.4, 3.141592653589793, -0.173], ["avenue", "林荫道", 6.6, 35, 0.075, 0.04], ["bike", "树下单车", 10.5, 50.5, 0.385, -0.198], ["roadplate", "林荫路牌", 8.62, 65.46, 0.084, 0.253], ["zhongshan", "中山像", 2.8, 180.3, -0.152, 0.162], ["hall", "一号楼", 10, 237, -0.145, 0.14], ["hallmark", "一号楼校训", -16.5, 260.32, 0, -0.025], ["court", "红楼庭院", 4, 368, 0, 0.1], ["steps", "百步梯", -107.68, 245.99, -1.4925, 0.267], ["hilltop", "梯顶广场", -212, 256, -1.971, 0.083], ["twelve", "十二号楼", -221.6, 254.2, 0, 0.16], ["lake", "东湖", 0, 493, 0.02, 0.09], ["mottoname", "校训石", 2.5, 577.08, 0, -0.022], ["tower", "励吾楼", 5, 609, 0, 0.205], ["island", "湖中亭", -430, 513, 1.66, 0.125], ["arch", "金银岛桥", -426.7, 484.21, 1.647, 0.09], ["field", "运动场", -719, 210, -0.55, 0.04], ["north", "北湖", -484, 1653, 0.18, 0.035]];
function hillside(x,y){
 if(x<=-385||x>=-116||y<=139||y>=386)return 0;
 const a=Math.atan2(6.59,84),c=Math.cos(a),s=Math.sin(a),t=-(x+117.39)*c+(y-245.592)*s;
 if(t<=0)return 0;
 const v=(x+117.39)*s+(y-245.592)*c,w=Math.abs(v);
 const sat=u=>clamp(u,0,1),ease=u=>{u=sat(u);return u*u*(3-2*u)};
 let north=16.7*ease((t+1)/37);
 if(v<0)north=Math.max(north,16.7*ease(t/16.5)*ease((y-151)/46));
 let q=north;
 if(w<19){
   const base=3.8*sat(t/6.5)+4.3*(sat((t-9.6)/7.5)+sat((t-20.2)/7.5)+sat((t-30.8)/7.5));
   const top=Math.max(base,north,Math.min(16.7,base+4.82*Math.sin(Math.PI*sat(t/38.3))**.7));
   q=base+(top-base)*sat((w-2.83)/6.75);
   if(w>11)q+=(north-q)*ease((w-11)/8);
 }
 return q*ease((x+385)/90)*ease((y-148)/51)*ease((385-y)/68)
}
function floorZ(x,y){
   if(Math.abs(x)<25.5 && y>174.75 && y<230.55)return 1.84+.26*Math.min(1,(y-174.75)/.5,(230.55-y)/.55);
   const dx=x+221.1,dy=y-243.39,r=Math.hypot(dx,dy);
   const u=x+416.14;
   if(u>=-12 && u<=8.14 && Math.abs(y-483.66+.076*u+.0062*Math.max(-u-4.3,0)**2)<1.18)
     return 1.84+.879*clamp((u+12)/3.14,0,1)+1.326*Math.max(0,1-(u/4.81)**2)**2;
   if(x>=-412 && x<-372 && y>457 && y<489.3)return 1.84+.81;
   const ground=1.84+hillside(x,y);
   if(r<10.5) return ground+.142*clamp((10.5-r)/.86,0,1)+.883*clamp((7.34-r)/1.86,0,1)+.878*clamp((4.84-r)/1.86,0,1);
   if(x>=-420 && x<=-407.3 && Math.abs(y-511.35)<(x< -412.6?1.04:2.6)){
     return 1.84+.54*clamp((x+420)/1.54,0,1)+1.03*clamp((x+418.46)/5.84,0,1)
   }
   return ground;
 }
function free(x,y){
if(x< -1020||x>414||y< -211||y>2190)return false;
 const n=Math.round((x+1100)*2)+3200*Math.round((y+250)*2);
 return !blocked||!(blocked[n>>3]&(128>>(n&7)))
}

// Every shader in one place. Sky, water and portal first, then the spheres.
export const skyVS = `#version 300 es
precision highp float; precision highp sampler2D;
// H: horizon height and sun x in pixels, z = cloud scale, w = 1 on tall screens
uniform vec2 R; uniform vec4 H; uniform float t; uniform sampler2D wav;
const float SUN=.085;
float sq(float x){return x*x;}
vec3 paleAt(float x){ return mix(vec3(.80,.905,.985),vec3(1.,.985,.965),exp(-x*x*3.)); }
uniform sampler2D nearT, midT; flat out float seen;
float cover(sampler2D s,float w,float asp,float base,float speed,float ph){vec2 uv=vec2(ph-t*speed,.90-(SUN-base)/(w*asp)); return uv.y>.998?0.:smoothstep(.2,.9,textureLod(s,uv,4.).g);}
void main(){ // clouds crossing the sun dim it: worked out once per frame
  seen=1.-.50*cover(midT,1.75*H.z,.3125,.105,.0052,.80)-.25*cover(nearT,2.45*H.z,.5,.215*mix(1.,H.z,.55),.0076,H.w>.5?.93:.16);
  gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1); }`;

export const skyFS = `#version 300 es
precision highp float; precision highp sampler2D;
// H: horizon height and sun x in pixels, z = cloud scale, w = 1 on tall screens
uniform vec2 R; uniform vec4 H; uniform float t; uniform sampler2D wav;
const float SUN=.085;
float sq(float x){return x*x;}
vec3 paleAt(float x){ return mix(vec3(.80,.905,.985),vec3(1.,.985,.965),exp(-x*x*3.)); }
uniform sampler2D nearT, midT, farT, high;
flat in float seen; out vec4 o;
vec2 p; vec3 pale; float dist, drift; vec4 acc;             // acc: colour so far, and how much sky is already covered
void bank(sampler2D s,float w,float asp,float base,float speed,float ph,float boil,float haze){
  float h=w*asp, vy=.90-(p.y-base)/h; if(vy<-.03||vy>1.03||acc.a>.99) return;
  vec2 uv=vec2(p.x/w+ph-t*speed,vy), n=texture(wav,uv*vec2(w,h)*.7+vec2(t*.003,t*.014)).rg-.5;
  uv+=n*boil*1.15*vec2(1./w,1./h); if(uv.y<.004||uv.y>.998) return;
  vec3 b=textureLod(s,uv,max(0.,log2(2048./(w*H.x))-.35)).bgr;   // sky light, cover, sunlight
  float a=smoothstep(.02,.97,b.g*smoothstep(-.03,.10,.93-uv.y+n.x*.06)); if(a<.002) return;
  float light=clamp(b.b*(1.02+drift),0.,1.);
  vec3 k=mix(vec3(.42,.54,.89),vec3(.75,.83,.99),smoothstep(.12,.80,b.r));
  k=mix(k,vec3(.80,.745,.955),.30*smoothstep(.05,.3,light)*smoothstep(.6,.25,light));
  k=mix(k,vec3(1.,.998,.992),pow(clamp((light-.13)/.76,0.,1.),.9));
  k+=(1.-k)*(1.-smoothstep(.2,.95,b.g))*exp(-dist*2.2)*.45;
  k+=(1.-k)*exp(-dist*5.)*.34;
  k=mix(k,pale,clamp(haze+.38*exp(-p.y*17.),0.,1.));
  a*=1.-acc.a; acc+=vec4(k*a,a);
}
void main(){
  p=vec2(gl_FragCoord.x-H.y,gl_FragCoord.y)/H.x; float y=p.y, d=length((p-vec2(0,SUN))*vec2(.8,1.));
  pale=paleAt(p.x); dist=length(p-vec2(0,SUN)); drift=.22*(texture(wav,p*.16+vec2(t*.011,.3)).b-.5); acc=vec4(0);
  vec2 P=vec2(p.x+.25,.95)/(y+.40); P=mat2(.50,.866,-.866,.50)*P; vec2 fw=fwidth(P); float ld=log2(max(fw.x,fw.y)*1024.*.3)-.4;
  // nearest first: whatever a cloud hides is never computed
  bank(nearT,2.45*H.z,.5,.215*mix(1.,H.z,.55),.0076,H.w>.5?.93:.16,.016,.03);
  bank(midT,1.75*H.z,.3125,.105,.0052,.80,.009,.17);
  bank(farT,1.25,.15625,.052,.0042,.31,.005,.24);
  bank(farT,.62,.15625,.026,.0036,.57,.002,.36);
  bank(farT,.30,.15625,.012,.0034,.13,.001,.42);
  vec3 c=vec3(0);
  if(acc.a<.99){
    c=mix(vec3(.62,.865,.985),vec3(.33,.68,.94),smoothstep(.08,.42,y)); c=mix(c,vec3(.13,.46,.85),smoothstep(.34,.76,y)); c=mix(c,vec3(.06,.30,.73),smoothstep(.7,1.15,y));
    if(y>.10){ vec2 dr=vec2(t*.0062,t*.0034);
      float env=textureLod(high,P*vec2(.10,.17)+dr*.9+.37,ld-1.).b, fib=textureLod(high,P*vec2(.21,.30)+dr*1.6,ld).r, fib2=textureLod(high,P*vec2(.43,.71)+dr*2.6+.2,ld+1.1).r;
      float ci=smoothstep(.46,1.05,fib*.70+fib2*.34+min(env-.5,.12)*1.05-.02)*smoothstep(.10,.40,y);
      c=mix(c,mix(vec3(.86,.93,1.),vec3(1.),ci),ci*.80); }
    c=mix(c,pale,exp(-y*6.4)*.93);
    c+=(1.-c)*(exp(-d*d*900.)+.60*exp(-d*9.)+.28*exp(-d*3.));
  }
  c=acc.rgb+c*(1.-acc.a);
  c+=(1.-c)*(.42*exp(-d*8.)+.10*exp(-d*2.8))*seen;
  o=vec4(mix(c,pale,exp(-y*y*2600.)*.75+.25*exp(-y*45.)),1);
}`;

export const waterFS = `#version 300 es
precision highp float; precision highp sampler2D;
// H: horizon height and sun x in pixels, z = cloud scale, w = 1 on tall screens
uniform vec2 R; uniform vec4 H; uniform float t; uniform sampler2D wav;
const float SUN=.085;
float sq(float x){return x*x;}
vec3 paleAt(float x){ return mix(vec3(.80,.905,.985),vec3(1.,.985,.965),exp(-x*x*3.)); }
uniform float dpr; uniform sampler2D sky, mirror; uniform vec4 rip[8]; uniform int nr;
flat in float seen; out vec4 o;
float h1(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
// thin flat dashes of sunlight. Each one flickers; near the sun's column they are lit most of the time
float dashes(float x,float dy,float k,float seed,float wide){
  float l=log(dy)*k-t*.55, row=floor(l), fy=fract(l)-.5, h=dy/k, W=h*7.5, sh=h1(vec2(row,seed))*W*9.;
  float u=(x+sh)/W, col=floor(u), fx=fract(u)-.5; vec2 id=vec2(col+seed*7.,row);
  float a=h1(id+1.7), b=h1(id+5.1), c=h1(id+9.3), xc=(col+.5)*W-sh;
  float near=exp(-sq(xc/wide)), p=.94*near+.20*exp(-sq(xc/(wide*2.6)))+.006;
  float on=smoothstep(1.-p,1.-p+.22,.5+.5*sin(t*(1.3+2.6*b)+a*6.283));
  float len=.16+.32*c*c, e=1.-sq((fx-(a-.5)*.3)/len); if(e<=0.) return 0.;
  float th=(.05+.15*c)*e, aa=max(.07,.9/h);
  return on*smoothstep(aa,-aa*.3,abs(fy-(b-.5)*.3+.05*sin(fx*14.+t*1.6+a*6.))-th)*smoothstep(.9,2.6,h/dpr);
}
void main(){
  float up=gl_FragCoord.y-(R.y-H.x); vec2 q=vec2(gl_FragCoord.x-H.y,up); vec3 c;
  if(up>=0.) { ivec2 k=ivec2(gl_FragCoord.x,up), m=ivec2(R.x,H.x)-1; c=texelFetch(sky,k,0).rgb;  // crisp: undo the softness of the painted layers
    vec3 b=texelFetch(sky,min(k+ivec2(1,0),m),0).rgb+texelFetch(sky,max(k-ivec2(1,0),ivec2(0)),0).rgb+texelFetch(sky,min(k+ivec2(0,1),m),0).rgb+texelFetch(sky,max(k-ivec2(0,1),ivec2(0)),0).rgb;
    c=clamp(c+(c-b*.25)*.85,0.,1.); }
  else{
    float dy=-q.y+.5, z=dy/(R.y-H.x); vec2 P=vec2(q.x,R.y*.9)/dy;
    vec2 g=(texture(wav,P*.21+vec2(t*.012,-t*.026)).rg-.5)*.9+(texture(wav,P*.53+vec2(-t*.024,-t*.019)).rg-.5)*.55+(texture(wav,P*1.37+vec2(t*.036,t*.031)).rg-.5)*.30;
    vec2 rg=vec2(0); float crest=0.;
    for(int i=0;i<nr;i++){ vec4 k=rip[i]; float age=t-k.z; 
      vec2 d=P-k.xy; float D=length(d)+1e-4, x=D-age*.34, env=exp(-x*x*(26./(1.+age)))*exp(-age*.62)*k.w*smoothstep(0.,.05,D);
      rg+=d/D*sin(x*46.)*env; crest+=max(0.,cos(x*46.+.9))*env; }
    float gust=smoothstep(.35,.75,texture(wav,P*.07+vec2(-t*.009,t*.006)).b);
    vec2 n=g*(.055+.10*gust)*(.45+.55*smoothstep(0.,.16,z))+rg*.30*min(1.,z*5.);
    vec2 off=n*vec2(.075,.15)*R.y*(.25+.75*smoothstep(0.,.5,z));
    vec3 s=texture(mirror,vec2(gl_FragCoord.x+off.x,abs(dy*1.02+off.y))/vec2(R.x,H.x)).rgb;   // the sky is already drawn, so just reflect it
    c=mix(s*mix(vec3(1.),vec3(.895,.93,.985),smoothstep(0.,.30,z)),mix(vec3(.66,.74,.95),vec3(.22,.45,.82),z),(.09+.19*z)*smoothstep(0.,.25,z));
    c+=vec3(.72,.62,.95)*.05*smoothstep(.5,.1,abs(z-.3));
    c+=(max(0.,n.y*.6+n.x*.3)*1.6+min(0.,n.y)*.4)*vec3(.6,.8,1.);
    // sunlight breaking on the ripples: short flat dashes that share the sun's column and the waves' movement
    float col=q.x+n.x*R.y*.10, wide=min(R.y*.135,R.x*.17)*(.22+z), path=exp(-sq(col/wide)), halo=exp(-sq(col/(wide*2.8)));
    float g1=0.; if(halo>.015){ float X=q.x+(n.x*.8+g.x*.06)*R.y*.12;
      g1=max(dashes(X,dy,36.,1.,wide),max(dashes(X,dy,60.,4.,wide),dashes(X,dy,25.,8.,wide*.8)*.85)); }
    float swell=.65+.7*texture(wav,vec2(P.x*.5,log(dy)*.8-t*.05)).b;
    c+=(1.-c)*(path*(.26+.60*exp(-z*5.))+halo*.16)*swell*seen;     // soft glow the dashes sit in
    c=mix(c,vec3(1.,.997,.98),g1*(.50+.50*path)*(.35+.65*seen)*(1.-.22*z));
    c+=vec3(.9,.97,1.)*crest*.20*min(1.,z*6.);
    c=mix(paleAt(q.x/H.x),c,smoothstep(-.01,.085,z));         // and so does the far water
  }
  c=mix(vec3(dot(c,vec3(.25,.6,.15))),c,1.09); c=c+c*(1.-c)*.05;          // clear, bright grade
  c+=(fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5)/255.; // no colour banding
  o=vec4(c,1);
}`;

export const coverVS = `#version 300 es
out vec2 uv; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); uv=p*.5+.5; gl_Position=vec4(p,0,1); }`;

export const portalFS = `#version 300 es
precision highp float; precision highp sampler2D;
uniform vec2 R; uniform vec4 H; uniform float t, dpr; uniform sampler2D wav, scene, cam, live, matte;
uniform vec4 cr;        // where the camera picture sits on screen: x, y, w, h
uniform vec4 me;        // how visible you are, waterline, how far the first hole has closed behind your hands, 1 = fade the picture's sides
uniform vec2 quad[4];   // the frame between your fingers
uniform vec4 win;       // growth (-1 = whole screen), corner rounding, how hard space bends, how far the bend reaches
uniform vec4 view;      // where the small view of the domain sits: x, y, scale, how settled it is
out vec4 o;
float sd(vec2 p){ float d=dot(p-quad[0],p-quad[0]), s=1.; for(int i=0,j=3;i<4;j=i,i++){ vec2 e=quad[j]-quad[i], w=p-quad[i], b=w-e*clamp(dot(w,e)/max(dot(e,e),1e-3),0.,1.); d=min(d,dot(b,b));
  bvec3 c=bvec3(p.y>=quad[i].y,p.y<quad[j].y,e.x*w.y>e.y*w.x); if(all(c)||all(not(c))) s*=-1.; } return s*sqrt(d)-win.x-win.y; }
vec2 pic(vec2 p){ vec2 u=(p-cr.xy)/cr.zw; u.x=1.-u.x; return u; }
vec3 shot(vec2 u,float k){ vec2 s=k/vec2(textureSize(cam,0)); if(k<.6) return textureLod(cam,u,0.).rgb;   // k: camera pixels per screen pixel / 4
  return (textureLod(cam,u+s*vec2(1,.4),0.).rgb+textureLod(cam,u+s*vec2(-.4,1),0.).rgb+textureLod(cam,u+s*vec2(-1,-.4),0.).rgb+textureLod(cam,u+s*vec2(.4,-1),0.).rgb)*.25; }
bool inside(vec2 u){ return u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.; }
void main(){
  vec2 f=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y), n=vec2(0), bend=vec2(0), lens=vec2(0); float cover=1., d=-1e5;
  if(win.x>=0.){
    d=sd(f); if(d>win.w*5.){ o=vec4(0); return; }
    vec2 e=vec2(1.5*dpr,0); n=vec2(sd(f+e.xy)-d,sd(f+e.yx)-d); n/=max(length(n),1e-4);
    bend=lens=-n*win.z*exp(-abs(d)/win.w);
    if(me.x>.003) bend*=1.-me.x*max(textureLod(matte,pic(f),0.).r,max(textureLod(matte,pic(f+lens*.5),0.).r,textureLod(matte,pic(f+lens),0.).r));   // space bends around you, never you
    cover=smoothstep(dpr,-dpr,d);
  }
  vec3 c=vec3(0);
  if(cover>0.){
    vec2 s=abs((f-lens*.8-view.xy)/view.z); s=clamp(R-abs(R-s),vec2(1),R-1.);              // the whole domain, seen small through the opening
    c=textureLod(scene,vec2(s.x,R.y-s.y)/R,view.z<.98?max(0.,-log2(view.z)-.3):0.).rgb;
    c*=1.-.20*exp(d/(7.*dpr))*(1.-view.w);                                // a touch of depth on the inner edge
    if(me.x>.003){
      float q=clamp(cr.w/R.y,.2,1.), lod=float(textureSize(cam,0).x)/cr.z*.28; vec2 at=f+bend; float wl=me.y, k=at.y-wl, wet=view.w; vec2 u=pic(at);
      vec3 a=vec3(0); float m=0.;
      if(k<=0.||wet<1.){ if(inside(u)){ m=textureLod(matte,u,0.).r; m*=mix(1.,smoothstep(0.,.10,u.x)*smoothstep(1.,.90,u.x),me.w); a=shot(u,lod);
          vec2 sun=normalize(vec2(H.y,H.x)-f+vec2(.01)); float back=textureLod(matte,u+vec2(-sun.x,sun.y)*.009,0.).r;
          a=mix(a,a*vec3(.90,.98,1.10)+vec3(.015,.035,.075),.75*wet); a+=(1.-a)*(clamp(m-back,0.,1.)*.20+m*(1.-m)*.9)*vec3(.88,.96,1.)*wet; } }
      float you=me.x*(win.x>=0.?smoothstep(-7.*dpr,7.*dpr,d+win.x+me.z):1.);   // the world changes behind you: you stay solid, except inside the hole you made
      vec3 dry=mix(c,a,m*you);
      if(k>0.&&wet>0.){                                                 // below the waterline: your reflection
        vec2 P=vec2(f.x-H.y,R.y*.9)/max(f.y-H.x,1.), w=(textureLod(wav,P*.53+vec2(-t*.024,-t*.019),0.).rg-.5)*.8+(textureLod(wav,P*1.37+vec2(t*.036,t*.031),0.).rg-.5)*.45;
        vec2 v=pic(vec2(at.x,wl-k)+w*vec2(.018,.030)*R.y*q*min(1.,k/(R.y*.04*q))); vec3 r=c;
        if(inside(v)) r=mix(c,shot(v,lod*1.5)*vec3(.60,.76,.98)+vec3(.06,.12,.24),textureLod(matte,v,0.).r*me.x*.66*exp(-k/(R.y*.20*q)));
        c=mix(dry,r,wet);
      } else c=dry;
      vec2 v=vec2(u.x,clamp((wl-cr.y)/cr.w-.012,0.,1.));
      if(v.x>0.&&v.x<1.) c=mix(c,vec3(1.),textureLod(matte,v,0.).r*me.x*wet*exp(-abs(k+sin(f.x/dpr*.11+t*2.)*1.5*dpr)/(1.7*dpr))*.55);
    }
  }
  float far=0.; vec3 room=vec3(0);
  if(cover<1.){                                                         // the room, pushed aside by the opening
    vec2 at=f+bend, u=pic(at); far=1.-smoothstep(2.2,4.6,d/win.w); if(!inside(u)) far=0.;
    vec2 ch=bend*.07/cr.zw*vec2(-1,1);
    room=vec3(textureLod(live,u+ch,0.).r,textureLod(live,u,0.).g,textureLod(live,u-ch,0.).b)*(1.-.22*exp(-d/(win.w*.45)));
  }
  o=mix(vec4(room*far,far),vec4(c,1),cover);
}`;

export const matteFS = `#version 300 es
precision highp float;
uniform sampler2D cam, mask, prev; uniform vec4 k; out vec4 o; in vec2 uv;    // k: mask texel, camera follow, 0
void main(){ // lets the cut-out follow real edges in the picture instead of the model's blurry ones
  vec3 c=textureLod(cam,uv,0.).rgb; float s=0.,w=0.;
  for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ vec2 u=uv+vec2(x,y)*k.xy*.8; vec3 d=textureLod(cam,u,0.).rgb-c; float g=exp(-dot(d,d)*70.)*exp(-float(x*x+y*y)*.22); s+=textureLod(mask,u,0.).a*g; w+=g; }
  float m=smoothstep(.30,.78,s/w); o=vec4(mix(textureLod(prev,uv,0.).r,m,k.z),0,0,1);
}`;

export const fxVS = `#version 300 es
uniform vec4 box;uniform vec2 R;uniform float flipY;out vec2 vUv; // box in canvas pixels, y down
void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);vUv=vec2(c.x,mix(1.-c.y,c.y,flipY));vec2 p=(box.xy+c*box.zw)/R;gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0,1);}`;

export const orbFS = `#version 300 es
precision highp float;
in vec2 vUv;out vec4 o_;
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.0,a=0.5;for(int i=0;i<5;i++){v+=a*vn(p);p=p*2.03+vec2(1.7,9.2);a*=0.5;}return v;}
uniform float uMir,uT,uSeed,uType,uPow,uCh,uFade,uGhost;
float f4(vec2 p){float v=0.0,a=0.5;for(int i=0;i<4;i++){v+=a*vn(p);p=p*2.03+vec2(1.7,9.2);a*=0.5;}return v;}
float warp(vec2 p){vec2 q=vec2(f4(p),f4(p+vec2(5.2,1.3)));return f4(p+2.2*q);}
float bolt(vec2 p,float a0,float span,float rad,float amp,float seed){float r=length(p),a=atan(p.y,p.x);
  float da=mod(a-a0+3.1416,6.2832)-3.1416;if(da<0.0||da>span)return 1e3;
  float j=(fbm(vec2(da*5.0,seed))-0.5)*amp;float sn=sin(da/span*3.1416);return abs(r-(rad+j*sn))/max(sn,0.04);}
void main(){vec2 p=(vUv-0.5)*6.0;if(uMir>0.0)p.x+=(sin(p.y*7.0+uT*3.0)*.10+sin(p.y*17.0-uT*4.0)*.05)*(1.0+p.y*.2);float r=length(p);if(r>2.6)discard;
  vec3 lite,dark,hi,rimc,glo;float spin;
  if(uType<0.5){lite=vec3(.55,.92,.95);dark=vec3(.16,.52,.66);hi=vec3(.85,1.,1.);rimc=vec3(.4,.9,1.);glo=vec3(.25,.7,1.);spin=.25;}
  else if(uType<1.5){lite=vec3(1.,.5,.66);dark=vec3(.7,.1,.3);hi=vec3(1.,.85,.9);rimc=vec3(1.,.35,.6);glo=vec3(1.,.2,.5);spin=-.4;}
  else{lite=vec3(.72,.42,1.);dark=vec3(.3,.08,.55);hi=vec3(.95,.8,1.);rimc=vec3(.75,.4,1.);glo=vec3(.7,.3,1.);spin=.6;}
  float ins=smoothstep(1.0,0.97,r);vec3 col=vec3(0.0);
  if(r<1.0){float z=sqrt(max(0.0,1.0-r*r));
    float ra=uT*spin*.9+(1.0-r)*(1.0-r)*1.3*sign(spin);vec2 s=mat2(cos(ra),-sin(ra),sin(ra),cos(ra))*p;
    vec2 sp=vec2(s.x/(z+.25)*.8+uT*spin*1.5+uSeed,s.y*1.1);
    float b=warp(vec2(sp.x*1.3,sp.y*5.0)+vec2(uT*.35,uT*.12));float b2=fbm(vec2(sp.x*3.0,sp.y*14.0)+b*2.0+vec2(0.0,uT*.4));
    col=mix(dark,lite,smoothstep(.3,.75,b));col=mix(col,hi,smoothstep(.62,.85,b2)*.7);
    if(uType>1.5){vec2 q1=vec2(f4(s*1.6+vec2(uT*.5,-uT*.2)),f4(s*1.6+vec2(-uT*.3,uT*.4)+4.0));float ch=f4(s*vec2(1.5,4.0)+q1*2.2);
      col=mix(col,col*vec3(.55,.45,.8),smoothstep(.45,.75,ch)*.6);col+=vec3(.35,.5,1.)*smoothstep(.6,.8,q1.x)*.18+vec3(1.,.35,.6)*smoothstep(.6,.8,q1.y)*.18;}
    else if(uType>0.5){col+=vec3(1.,.6,.75)*pow(fbm(vec2(s.x*2.0+uT*1.5,s.y*40.0)),3.0)*.7;}
    col*=(.55+.45*z)*(1.0+.07*sin(uT*5.0+uSeed));col+=rimc*pow(1.0-z,2.5)*(1.6+.4*sin(uT*3.3));
    col+=hi*pow(max(0.0,dot(normalize(vec3(s,z)),normalize(vec3(-.4,.5,.8)))),18.0)*.4;
    col=1.0-exp(-col*1.15);}
  float d=max(r-1.0,0.0);
  vec3 g=(glo*exp(-d*4.2)*.55+mix(glo,vec3(1.0),.6)*exp(-d*18.0)*.5)*(1.0-ins);
  if(uType>1.5&&r>.97&&r<1.85){vec2 pr=p*.27;float Rr=.27;float tq=floor(uT*12.0);
    for(int i=0;i<5;i++){float fi=float(i);float a0=h1(vec2(fi,1.0)+uSeed)*6.2832+uT*(.3+h1(vec2(fi,4.0)));float sp2=.5+h1(vec2(fi,2.0))*1.2;
      float dd=bolt(pr,a0,sp2,Rr*1.05+h1(vec2(fi,3.0))*.04,.09,fi*7.0+tq);
      float fl=.45+.55*fbm(vec2(length(pr)*30.0+fi,uT*3.0));
      g+=(vec3(.95,.82,1.)*exp(-pow(abs(dd/.0055),2.0))*.9+vec3(.72,.38,1.)*exp(-dd*38.0)*.55)*fl*(1.0-ins);}
    for(int i=0;i<5;i++){float fi=float(i);float ang=h1(vec2(fi,9.0)+uSeed)*6.2832+uT*.2;vec2 dir=vec2(cos(ang),sin(ang)),nn=vec2(-dir.y,dir.x);
      float x=dot(pr,dir)-Rr;if(x<0.0||x>.19||abs(dot(pr,nn))>.2)continue;float y=dot(pr,nn)+(fbm(vec2(x*9.0,fi*3.0+tq))-.5)*.36*x+(vn(vec2(x*60.0,fi+tq))-.5)*.012;
      float L=.08+.1*h1(vec2(fi,8.0));float on=step(0.0,x)*smoothstep(L,L*.3,x);
      g+=(vec3(.95,.82,1.)*exp(-pow(abs(y/.005),2.0))*.8+vec3(.72,.38,1.)*exp(-abs(y)*45.0)*.45)*on;}}
  g=1.0-exp(-g);
  vec3 o=(col*ins+g*(1.0+uCh))*uPow;
  if(uGhost>0.5){o_=vec4((glo*exp(-r*r*2.6)*.22+mix(glo,vec3(1.0),.5)*exp(-r*r*7.0)*.22)*uFade,0.0);}else o_=vec4(o*uFade,ins*uFade);if(uMir>0.0)o_*=uMir;}`;

export const auraFS = `#version 300 es
precision highp float;
in vec2 vUv;out vec4 o_;
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.0,a=0.5;for(int i=0;i<5;i++){v+=a*vn(p);p=p*2.03+vec2(1.7,9.2);a*=0.5;}return v;}
uniform vec4 uSeg[24];uniform float uR[24];uniform vec2 uMin,uMax,uC;uniform float uT,uI,uS,uSeed,uA;uniform vec3 uC1,uC2;
  float cap(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;float k=clamp(dot(pa,ba)/max(dot(ba,ba),1e-3),0.0,1.0);return length(pa-ba*k);}
  void main(){vec2 P=vec2(mix(uMin.x,uMax.x,vUv.x),mix(uMax.y,uMin.y,vUv.y));
    float d=1e5;for(int i=0;i<24;i++){d=min(d,cap(P,uSeg[i].xy,uSeg[i].zw)-uR[i]);}
    vec2 q=P/uS;float dn=d/uS;
    float up=clamp((uC.y-P.y)/uS+.3,0.0,1.6);float most=(.06+.3*uI)*1.75*(.35+up*.9)+.16;if(dn<-.03||dn>most){vec3 g0=uC2*exp(-max(dn,0.0)*3.5)*.12*uI*smoothstep(0.0,.12,vUv.x)*smoothstep(1.0,.88,vUv.x)*smoothstep(0.0,.12,vUv.y)*smoothstep(1.0,.88,vUv.y);o_=vec4(clamp(g0,0.0,1.0),0.0)*uA;return;}
    float f1=fbm(vec2(q.x*3.2+uSeed,q.y*.9+uT*2.2));float f2=fbm(vec2(q.x*7.0-uSeed,q.y*1.8+uT*3.4));
    float reach=(.06+.3*uI)*(f1*1.3+f2*.6)*(.35+up*.9);
    float e=dn-reach;
    float body=smoothstep(.06,-.05,e)*step(-.02,dn);
    float edge=exp(-pow(abs(e/.05),2.0));
    float inner=smoothstep(.0,-.25,e);
    vec3 col=mix(uC1*.35,uC1,smoothstep(.35,.75,f2));
    col=mix(col,vec3(.01,.01,.04),inner*.65);
    col+=uC2*edge*(.6+.8*uI);
    col+=uC2*pow(f2,3.0)*body*.6;
    float handIn=smoothstep(.02,-.04,dn);
    float fade=smoothstep(0.0,.12,vUv.x)*smoothstep(1.0,.88,vUv.x)*smoothstep(0.0,.12,vUv.y)*smoothstep(1.0,.88,vUv.y);
    float a=clamp(body*(.5+.35*uI),0.0,1.0)*(1.0-handIn*.8)*fade;
    vec3 glow=uC2*exp(-max(dn,0.0)*3.5)*.12*uI;
    vec3 o=(col*a+glow*(1.0-a))*fade;
    o=clamp(o,0.0,1.0);
    o_=vec4(o,a)*uA;}`;

export const blastFS = `#version 300 es
precision highp float;
in vec2 vUv;out vec4 o_;
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.0,a=0.5;for(int i=0;i<5;i++){v+=a*vn(p);p=p*2.03+vec2(1.7,9.2);a*=0.5;}return v;}
uniform float uP,uT,uSeed,uType;
void pal(out vec3 hot,out vec3 mid,out vec3 dark){
  if(uType<0.5){hot=vec3(.85,.97,1.);mid=vec3(.25,.7,1.);dark=vec3(.02,.1,.3);}
  else if(uType<1.5){hot=vec3(1.,.9,.9);mid=vec3(1.,.28,.45);dark=vec3(.3,.02,.1);}
  else{hot=vec3(.97,.9,1.);mid=vec3(.7,.35,1.);dark=vec3(.16,.03,.32);}}
void main(){vec2 p=(vUv-0.5)*2.0;float r=length(p),a=atan(p.y,p.x),P=uP;if(r>1.06)discard;
  vec3 hot,mid,dark;pal(hot,mid,dark);
  vec3 add=vec3(0.0),base=vec3(0.0);float alpha=0.0;
  // flash core
  add+=hot*exp(-P*12.0)*exp(-r*r*14.0)*3.0;
  // fireball
  float grow=1.0-pow(1.0-min(P*2.4,1.0),3.0);float R=max(.62*grow,.02);
  float n1=.5,n2=.5;if(P<.96&&r<R*1.5+.02||r<.8*grow+P*.15+.2&&P>.15){n1=fbm(p*2.6/(.35+R)+uSeed+vec2(0.0,-P*1.2));if(r<R*1.5+.02)n2=fbm(p*6.5-uSeed+vec2(P*1.7,P*.6));}
  float edge=r+(n1-.5)*R*.95;
  float dens=smoothstep(R*1.02,R*.25,edge);
  float erode=smoothstep(P*1.15-.12,P*1.15+.18,n2*.55+n1*.55+(1.0-r/R)*.35);
  float fb=dens*mix(1.0,erode,smoothstep(.18,.6,P))*(1.0-smoothstep(.45,.95,P));
  float heat=clamp((1.0-r/R)*1.3+(n1-.5)*.9-P*1.4,0.0,1.0);
  vec3 fc=mix(dark,mid,smoothstep(0.0,.45,heat));fc=mix(fc,hot,smoothstep(.55,.92,heat));
  add+=fc*fb*(1.5-P);alpha=max(alpha,fb*.8*(1.0-P*.5));
  // smoke
  float sR=.75*grow+P*.15;float sd=P>.15&&r<sR+.2?smoothstep(sR,sR*.3,r+(fbm(p*2.2+uSeed*1.3+vec2(0.0,-P*.8))-.5)*.4):0.0;
  float smoke=sd*smoothstep(.15,.45,P)*(1.0-smoothstep(.55,1.0,P))*.6*smoothstep(.3,.7,n1);
  base+=mix(dark,vec3(.06,.05,.08),.6)*smoke*.6;alpha=max(alpha,smoke);
  // shockwave ring
  float RR=.98*(1.0-pow(1.0-min(P*1.5,1.0),2.5));float rw=.018+.05*P;
  float ring=exp(-pow(abs((r-RR)/rw),2.0))*(1.0-smoothstep(.25,.7,P));if(ring>.004)ring*=.5+.7*fbm(vec2(a*5.0,P*3.0)+uSeed);
  add+=mix(mid,hot,.55)*ring*1.8;
  add+=mid*exp(-pow(abs((r-RR*.82)/(rw*3.0)),2.0))*(1.0-smoothstep(.2,.6,P))*.35;
  // sparks
  float N=80.0;float id=floor((a/6.2832+.5)*N);float rn=h1(vec2(id,uSeed));
  float rn2=h1(vec2(id,uSeed+3.0));float sr=(.2+rn2*1.0)*(1.0-pow(1.0-min(P*(1.2+rn*1.2),1.0),2.0));float ang=(id+.5)/N*6.2832-3.1416;
  float da=abs(mod(a-ang+3.1416,6.2832)-3.1416)*r;
  float streak=step(.72,rn)*exp(-da*da*20000.0)*smoothstep(sr-.05-.12*rn2,sr,r)*smoothstep(sr+.008,sr-.004,r)*(1.0-smoothstep(.3,.7,P));
  add+=hot*streak*2.2;
  // electric aftermath
  float el=smoothstep(.18,.32,P)*(1.0-smoothstep(.78,1.0,P));
  if(el>0.0){float tq=floor(uT*14.0);
    for(int i=0;i<7;i++){float fi=float(i);float th=h1(vec2(fi,uSeed+tq))*6.2832;vec2 dir=vec2(cos(th),sin(th)),nn=vec2(-dir.y,dir.x);
      float L=.3+.45*h1(vec2(fi+3.0,uSeed+tq));float x=dot(p,dir);if(x<.03||x>L||abs(dot(p,nn))>.09+.13*x)continue;
      float y=dot(p,nn)+(fbm(vec2(x*7.0,fi*4.0+tq))-.5)*.22*x+(vn(vec2(x*40.0,fi+tq))-.5)*.02;
      float on=smoothstep(.04,.1,x)*smoothstep(L,L*.6,x);float d=abs(y);
      add+=(hot*exp(-pow(abs(d/.0045),2.0))*1.3+mid*exp(-d*55.0)*.6)*on*el*(.6+.4*h1(vec2(fi,tq+9.0)));}}
  // lingering glow
  add+=mid*exp(-r*r*5.0)*.4*smoothstep(.25,.45,P)*(1.0-P);
  vec3 o=base+1.0-exp(-add*1.1);
  o_=vec4(o,clamp(alpha,0.0,1.0));}`;

export const picFS = `#version 300 es
precision highp float;in vec2 vUv;out vec4 o_;uniform sampler2D pic;uniform float uMir,uT,uBody; // a finished explosion, or its reflection
void main(){vec2 u=vUv;if(uMir>0.0)u.x+=sin(u.y*42.0+uT*3.0)*.006+sin(u.y*90.0-uT*4.0)*.003;vec4 c=textureLod(pic,u,0.);c.a=max(c.a,max(c.r,max(c.g,c.b))*uBody);o_=c*(uMir>0.0?uMir:1.0);} // uBody: against a bright sky, light has to cover instead of only add`;

export const polyVS = `#version 300 es
uniform vec2 poly[4];uniform vec2 R;void main(){vec2 p=poly[gl_VertexID]/R;gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0,1);}`;

export const polyFS = `#version 300 es
precision highp float;uniform sampler2D scene;uniform vec2 R;uniform vec4 box;out vec4 o_; // the sky inside a panel
void main(){vec2 f=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y);vec2 u=(f-box.xy)/box.zw;o_=vec4(texture(scene,vec2(u.x,1.-u.y)).rgb,1);}`;


// The welded wall, lit by one low lamp, by the arc while it burns, and by its own heat.
uniform vec3 uS;            // stage width, height (css px), device px per css px
uniform vec4 uL;            // lamp x, y, z, gain
uniform vec4 uA;            // light of the arc on the wall: x, y, z, power
uniform vec3 uC;            // the arc itself: x, y, power
uniform vec4 uK;            // bead half width, clock, ambient, frame seed
uniform vec4 uT[8];         // boxes of copy: centre, half size
uniform int uN;
uniform sampler2D uH;       // height of the metal
uniform sampler2D uF;       // time welded, closeness for glow, closeness for tint, closeness to any metal
uniform sampler2D uM;       // the plate's own relief (slope x, y), streaks, mottle
uniform sampler2D uG;       // blurred light of the hot metal
out vec4 o;

const float RISE=.56, PI=3.14159265;
float sq(float x){return x*x;}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float height(vec2 w){return textureLod(uH,w/uS.xy,0.).r*uK.x*RISE;}

// Slope of the plating. Every panel is held at its frames and dished between them.
vec2 plating(vec2 w){
  vec2 P=vec2(36.,58.)*uK.x, q=w/P+vec2(.31,.30), i=floor(q), u=q-i;
  float a=uK.x*(.45+.40*hash(i+7.));
  vec2 v=4.*u*(1.-u), f=v*(.55+.45*v), g=4.*(1.-2.*u)*(.55+.9*v)*smoothstep(0.,.42,v);
  vec2 k=w/uK.x*vec2(.045,.06);
  return a*vec2(g.x*f.y,f.x*g.y)/P+vec2(cos(k.x*1.7+sin(k.y*1.3)*1.4),cos(k.y*2.1+sin(k.x*1.1+2.)*1.6))*.010;
}

// March from P toward a light of radius size, striding over bare plate.
float shadow(vec3 P,vec3 Q,float size,float j){
  vec2 d=Q.xy-P.xy;float D=max(length(d),.001);d/=D;
  float up=(Q.z-P.z)/D, far=min((uK.x*RISE*1.25-P.z)/up,D), s=1.+2.4*j, occ=0.;
  for(int i=0;i<40&&s<far&&occ<1.;i++){
    vec2 q=P.xy+d*s;
    float gap=(1.-textureLod(uF,q/uS.xy,0.).a)*FREE*uK.x;
    if(gap>1.5){s+=gap;continue;}
    occ=max(occ,(height(q)-P.z-up*s-.12)*D/((s+1.)*size));
    s+=max(1.6,uK.x*.22);
  }
  return 1.-smoothstep(0.,1.,occ);
}

struct Mat{vec3 f0;float ax,ay,base;};
vec3 shade(vec3 n,vec3 v,vec3 l,Mat m){
  float nl=dot(n,l);if(nl<=0.)return vec3(0.);
  float nv=max(dot(n,v),.05);
  vec3 h=normalize(l+v), t=normalize(vec3(1.,0.,0.)-n*n.x), b=cross(n,t);
  float hn=dot(h,n), k=sq(dot(h,t)/m.ax)+sq(dot(h,b)/m.ay)+hn*hn;
  float d=1./(PI*m.ax*m.ay*k*k), a=.5*(m.ax+m.ay), g=.5/mix(2.*nl*nv,nl+nv,a);
  // a second, broad lobe: real steel is never one roughness
  float a2=.38, d2=a2/(PI*sq(hn*hn*(a2-1.)+1.));
  return m.f0*nl*(d*g*.6+d2*.5/mix(2.*nl*nv,nl+nv,.6)*.4+m.base);
}

// Oxide colours by distance from the bead, hottest first: grey, blue, purple, bronze, straw.
vec3 temper(float d){
  vec3 c=mix(vec3(.70,.73,.76),vec3(.40,.55,.84),smoothstep(1.,1.22,d));
  c=mix(c,vec3(.60,.43,.68),smoothstep(1.28,1.46,d));
  c=mix(c,vec3(.90,.62,.38),smoothstep(1.46,1.66,d));
  c=mix(c,vec3(1.10,.93,.60),smoothstep(1.66,1.90,d));
  return mix(c,vec3(1.),smoothstep(1.95,2.7,d));
}

vec3 film(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}

void main(){
  vec2 w=vec2(gl_FragCoord.x,uS.y*uS.z-gl_FragCoord.y)/uS.z;
  float U=uK.x, j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec4 f=textureLod(uF,w/uS.xy,0.);

  // surface
  vec2 g=vec2(0.);float z=0.;
  if(f.a>.9){
    const vec2 e=vec2(.8,0.);
    z=height(w);
    g=vec2(height(w+e)-height(w-e),height(w+e.yx)-height(w-e.yx))/(2.*e.x);
  }
  float bead=smoothstep(.005,.10,z/(U*RISE)), d=REACH*(1.-f.b), crisp=length(g);
  float grain=clamp(U/10.6,.62,1.5);
  vec4 m=texture(uM,w/(1024.*grain)), m2=texture(uM,w.yx/(vec2(870.,1310.)*grain)+.37);
  g+=plating(w)+(m.rg-.5)*mix(.48,.26,bead);
  vec3 n=normalize(vec3(-g,1.));

  // bare steel: streaks and mottle change how much light it returns, heat stains it
  float tone=1.+.30*(m.b-.5)+.55*(m.a-.5)+.35*(m2.a-.5);
  vec3 tint=temper(1.+(d-1.)*mix(.75,2.1,m2.a)+.35*(m.a-.5));
  Mat M;
  M.f0=mix(vec3(.300,.306,.316)*tone*tint,vec3(.86,.855,.85)*mix(.72,1.12,m.a),bead);
  M.ax=mix(.16,.155,bead);M.ay=mix(.44,.155,bead);M.base=mix(.06,.012,bead);
  float ao=mix(1.,.62,(1.-bead)*(1.-smoothstep(.95,1.22,d)));

  vec3 P=vec3(w,z), V=normalize(vec3(uS.x*.5,uS.y*.5,uS.x*1.5)-P), c=vec3(0.);

  // a trace of light from above, so the lettering reads away from the lamp
  float sky=max(dot(n,normalize(vec3(-.34,-.72,.60))),0.);
  c+=uK.z*M.f0*ao*(mix(.018,.012,bead)+.05*pow(sky,4.)+.24*bead*pow(sky,18.))*vec3(.92,.97,1.06);

  // the lamp
  if(uL.w>.001){
    vec3 l=uL.xyz-P;
    float fall=1./(1.+pow(length(l.xy)/(max(uS.x,uS.y)*.50),1.7));
    vec3 s=shade(n,V,normalize(l),M);
    if(s.g*fall>1e-4)s*=shadow(P,uL.xyz,U*1.7,j);
    c+=s*fall*uL.w*vec3(1.05,1.,.93)*2.6;
  }

  // The arc: a wide light that glides along the wall and is held down, so it never strobes,
  // and a small fierce one that stays with the torch. The fierce part stops growing on big screens.
  float ad=length(w-uC.xy), Q=min(U,11.5);
  if(uA.w>.001){
    vec3 l=uA.xyz-P, k=vec3(uC.xy,uA.z)-P, tone=vec3(.74,.87,1.12);
    vec3 s=shade(n,V,normalize(l),M)/(1.+dot(l,l)/sq(U*13.))*14.;
    if(s.g>1e-3)s*=mix(.10,1.,shadow(P,uA.xyz,U*.7,j));
    s/=1.+s.g/mix(.22,.7,bead);
    c+=(s+shade(n,V,normalize(k),M)/(1.+sq(dot(k,k)/sq(Q*4.4)))*9.)*tone*uA.w;
  }

  // incandescence: a skin of oxide forms first on the ripple edges, the crevices stay hot longest
  float age=uK.y-f.r;
  if(f.g>0.&&age<12.){
    float q=REACH*(1.-f.g), cool=cooling(age), skin=texture(uM,w/150.).a-.5;
    float th=heat(q,cool);
    th*=1.+bead*(.42*skin-.18*smoothstep(.15,.9,crisp)*(1.-.5*q))*smoothstep(1.,1.9,cool);
    c+=blackbody(th);
  }
  c+=texture(uG,w/uS.xy).rgb*(M.f0*.36+.005)*ao;

  // the arc itself, and its light in the fume that rises off it
  if(uC.z>.001){
    vec2 k=(w-uC.xy)/U;
    float fume=texture(uM,k/92.+vec2(.1*sin(k.y*.09+uK.y),uK.y*.22)).a*1.4+texture(uM,k/41.+vec2(uK.y*.05,uK.y*.37)).a*.6-.75;
    float a=atan(k.y,k.x), ball=length(k)*(1.+.13*sin(a*3.+uK.y*53.)+.09*sin(a*5.-uK.y*71.));
    c+=uC.z*vec3(.86,.94,1.1)*(26.*exp(-ball*ball*2.6)+2.2*exp(-ball*1.25*U/Q)+.5/(1.+sq(ad/(Q*2.)))+.12*max(fume,0.)*exp(-length(k*vec2(1.,k.y<0.?.62:1.25))/8.));
  }

  // Hold back light behind the copy, so it is always readable. Done before the film curve: dimmed
  // metal goes orange, not grey. A ceiling of .1 here prints at a luminance of .125.
  vec2 q=w/uS.xy-.5;c*=1.-.55*dot(q,q);
  float hush=0.;
  for(int i=0;i<uN;i++){vec2 k=abs(w-uT[i].xy)-uT[i].zw;hush=max(hush,1.-smoothstep(3.,U*6.,length(max(k,0.))));}
  float Y=dot(c,vec3(.2126,.7152,.0722)), top=.1/max(hush*hush,.005)-.045;
  if(Y>.045)c*=(.045+top*(1.-exp(-(Y-.045)/top)))/Y;

  c=film(c);
  c=mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
  float r1=hash(gl_FragCoord.xy+uK.w),r2=hash(gl_FragCoord.yx+uK.w+91.7);
  c+=(r1+r2-1.)*(1.6/255.);
  o=vec4(c,1.);
}

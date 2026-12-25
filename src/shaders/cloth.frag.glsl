// Bunting: the pattern of each flag, bent and shaded by its folds. INVARIANT: G matches NX and NY in signals.js.
precision highp float;precision highp int;
in vec2 q;flat in vec4 r,a;flat in int id;flat in float live;out vec4 o;
uniform vec3 P[5];uniform float S,px,N,M;uniform highp sampler2D T;
const ivec2 G=ivec2(60,52);
float fold(vec2 p){ // travelling folds: none at the hoist, most at the fly. Crests wander and lean, each with a steep side and a flat one
  float s=float(id)*2.4,e=p.x*(.3+.7*p.x);vec2 k=p*N;
  k.x+=.07*sin(3.9*k.y+2.6*k.x+s*1.7)+.035*sin(7.7*k.y-3.*k.x-s-a.z*.25);
  float c=6.2832*(1.2*k.x+.34*sin(s*1.3)*k.y)-a.z+s,d=6.2832*(2.3*k.x-.45*cos(s)*k.y)-a.z*1.35+s*3.1;
  float t=atan(k.y+.06,k.x+.02)*(4.6+sin(s))+s*1.9-a.z*.35;       // and a little pull from the upper hoist corner
  return mix(a.x,a.y,p.x)*(e*(.60*sin(c+.75*sin(c))+.22*sin(d+.6*sin(d)))+.17*p.x*(1.-.45*p.x)*sin(t+.5*sin(t)));}
vec4 bs(float f){vec4 n=vec4(1,2,3,4)-f,s=n*n*n;float x=s.x,y=s.y-4.*s.x,z=s.z-4.*s.y+6.*s.x;return vec4(x,y,z,6.-x-y-z)/6.;}
vec4 bd(float f){float g=1.-f;return vec4(-g*g,3.*f*f-4.*f,-3.*f*f+2.*f+1.,f*f)*.5;}
vec3 wave(vec2 p){ // cubic B-spline over the simulated membrane: height and slope
  vec2 t=p*vec2(G)-.5,f=fract(t);ivec2 b=ivec2(floor(t));vec4 wx=bs(f.x),wy=bs(f.y),dx=bd(f.x),dy=bd(f.y);vec3 s=vec3(0);
  for(int j=0;j<4;j++){float u=0.,v=0.;for(int k=0;k<4;k++){float h=texelFetch(T,clamp(b+ivec2(k-1,j-1),ivec2(0),G-1)+ivec2(0,id*G.y),0).r;u+=wx[k]*h;v+=dx[k]*h;}
  s+=vec3(u*wy[j],v*wy[j],u*dy[j]);}return s*vec3(1,G);}
float s(float d){return clamp(d+.5,0.,1.);}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float thread(float x){float i=floor(x),f=x-i;return mix(hash(vec2(i,7.)),hash(vec2(i+1.,7.)),f*f*(3.-2.*f));}
void main(){
  if(r.z<1.||r.w<1.)discard;
  vec2 e=clamp(min(q,r.zw-q)+.5,0.,1.);float cov=e.x*e.y;
  float reach=a.w+max(0.,a.w*(1.-a.w))*.3*sin(q.y/r.w*5.+float(id)*2.),ww=r.z*max(reach,.004),L=sqrt(r.z*r.w);
  vec2 m=vec2(q.x/ww,q.y/r.w);if(m.x>1.3)discard;      // past the free edge of a flag still unfurling
  vec2 z=vec2(ww,r.w);float h=fold(m);vec2 g=vec2(dFdx(h),-dFdy(h))*z;
  if(live>.5){vec3 w=wave(clamp(m,0.,1.));h+=w.x;g+=w.yz;}
  h*=.12;g*=.12*L/z;                                   // depth and slope against the size of the flag
  // seen a little from below and ahead, so folds bend the seams between colours. INVARIANT: such a seam travels less than
  // the margin (M) the words keep from it, so no gust can slide a second colour under a word: the whole swing is scaled to
  // fit, tanh is only the backstop. A sway shared by a full-height seam is mostly taken out. Cut edges swing freely.
  float seam=id==4?S:.5,sway=id!=0&&id!=5&&id!=7&&abs(m.x-seam)*ww<4.*M?.09*fold(vec2(m.x,.5)):0.;
  vec2 D=vec2(h-sway,h)*vec2(.56,.64)*L,f=m-h*L*vec2(.42,.64)/z;
  float w=.066*L/M*mix(a.x,a.y,m.x)*m.x*(.35+.65*m.x);D/=sqrt(1.+w*w);m-=M*tanh(D/M)/z;
  float X=s((m.x-.5)*ww),Y=s((m.y-.5)*r.w),Z=X+Y-2.*X*Y;vec3 c;
  if(id==0)c=P[0];
  else if(id==1)c=mix(P[0],P[1],Z);
  else if(id==2)c=mix(P[2],P[4],Z);
  else if(id==3)c=mix(P[2],P[3],X);
  else if(id==4)c=mix(P[1],P[0],s((m.x-S)*ww));
  else if(id==5)c=mix(P[3],P[0],Y);
  else if(id==6)c=mix(P[1],P[3],X);
  else c=mix(P[2],P[3],s((.25-abs(m.y-.5))*r.w));
  if(id==0||id==6){float k=.48*ww/r.w;cov*=s((1.-.24*(1.-abs(2.*f.y-1.))-f.x)*ww/sqrt(1.+k*k));}
  if(a.w<.999)cov*=s((1.+.1*smoothstep(.9,1.,a.w)-f.x)*ww);
  // matte bunting: broad lit and shaded sides, deeper colour in the shade, no highlight
  float n=dot(g,vec2(.62,.72)),hi=1.-exp(-3.*max(n,0.)),lo=1.-exp(-1.9*max(-n,0.)-1.2*max(-h,0.));
  c=pow(c,vec3(1.+.5*lo))*(1.-.5*lo)*(1.+.10*hi)+.012*hi;
  vec2 y=m*z/px;                            // the weave: uneven threads both ways, carried by the cloth
  c*=1.+.02*(thread(y.x)+thread(y.y+91.)-1.);
  c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));
  o=vec4(c+(hash(q)-.5)/255.,1)*cov;}

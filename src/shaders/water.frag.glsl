// One rule paints the whole poster: water inverts whatever it covers. INVARIANT: 14 and 199 match MOST and M - 1 in water.js.
precision highp float;precision highp int;
uniform sampler2D surf,type;uniform vec3 size,drop[14];uniform float wall;uniform int drops;
out vec4 ink;
vec4 col(int i){return texelFetch(surf,ivec2(clamp(i,0,199),0),0);}
// Surface over x: height, slope, slope near, slope deep. Both ends of the tank are mirrors.
vec4 look(float x){
  float m=1.;x=abs(x);if(x>wall){x=max(0.,2.*wall-x);m=-1.;}
  float f=x/wall*199.;int i=int(f);f-=float(i);
  vec4 a=col(i-1),b=col(i),c=col(i+1),d=col(i+2);
  return vec4(1,m,m,m)*(b+.5*f*(c-a+f*(2.*a-5.*b+4.*c-d+f*(3.*(b-c)+d-a))));
}
float word(vec2 p){return texture(type,p/size.xy).r;}
void main(){
  vec2 p=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y),q=p;
  vec4 s=look(p.x);
  float z=p.y-s.x,d=-z/sqrt(1.+s.y*s.y);
  for(int i=0;i<drops;i++){float e=length(p-drop[i].xy)-drop[i].z,k=drop[i].z*1.2,h=max(k-abs(d-e),0.)/k;d=min(d,e)-h*h*k*.25;}
  float wet=clamp(.5-d,0.,1.)*step(p.x,wall);
  if(z>0.){ // refraction: the slope of the water above, times the depth
    vec2 v=look(p.x+z*.5).zw+look(p.x-z*.5).zw;
    float g=mix(v.x,v.y,smoothstep(0.,.08*size.z,z));g/=1.+abs(g);
    q+=g*z*vec2(.32/(1.+z/(.23*size.z)),.16/(1.+z/(.1*size.z)));
  }
  float t=word(q);t=clamp((t-.5)/clamp(fwidth(t),.02,1.)+.5,0.,1.); // bent letters keep a cut edge
  ink=vec4(mix(vec3(.0392),vec3(1),mix(1.-word(p),t,wet)),1);
}

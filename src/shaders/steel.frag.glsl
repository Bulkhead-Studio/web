// One tile of bare steel, 1024 px square: brushing, tooth, pits and stray scratches as slopes (rg), then two tones (ba).
out vec4 o;const float N=1024.;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float v(vec2 p,vec2 c){p*=c/N;vec2 i=floor(p),f=p-i,j=mod(i+1.,c);i=mod(i,c);f=f*f*(3.-2.*f);return mix(mix(h(i+c),h(vec2(j.x,i.y)+c),f.x),mix(h(vec2(i.x,j.y)+c),h(j+c),f.x),f.y);}
float relief(vec2 p){
float z=(.05+.13*v(p,vec2(5.,37.)))*v(p,vec2(6.,1024.))+.09*v(p,vec2(17.,1024.))+.10*v(p,vec2(9.,410.))+.10*v(p,vec2(420.,1024.));
z+=.16*v(p,vec2(330.))+.34*v(p,vec2(140.))+.7*v(p,vec2(52.));
for(int k=0;k<9;k++){vec2 g=vec2(k%3,k/3)-1.,c=floor(p/64.)+g,m=mod(c,16.);if(h(m+3.)<.55){vec2 d=p-(c+vec2(h(m+11.),h(m+23.)))*64.;float r=1.+3.2*h(m+31.)*h(m+37.);z-=r*.34*exp(-dot(d,d)/(r*r));}}
for(int k=0;k<9;k++){vec2 g=vec2(k%3,k/3)-1.,c=floor(p/256.)+g,m=mod(c,4.);float a=(h(m+51.)-.5)*2.2;vec2 q=p-(c+vec2(h(m+61.),h(m+71.)))*256.,t=vec2(cos(a),sin(a));float l=20.+150.*h(m+81.),u=clamp(dot(q,t),-l,l);z-=.42*exp(-dot(q-t*u,q-t*u)*1.6)*(1.-abs(u)/l);}
return z;}
void main(){vec2 p=gl_FragCoord.xy,e=vec2(.7,0.);
vec2 g=vec2(relief(p+e)-relief(p-e),relief(p+e.yx)-relief(p-e.yx))/1.4;
g.x+=(v(p,vec2(4.,1024.))-.5)*.10+(v(p,vec2(7.,512.))-.5)*.05;
o=vec4(g*.9+.5,.6*v(p,vec2(3.,256.))+.4*v(p,vec2(5.,900.)),.5*v(p,vec2(7.))+.3*v(p,vec2(19.))+.2*v(p,vec2(47.)));}

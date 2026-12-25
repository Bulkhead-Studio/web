// The light the hot metal throws around itself: its own colour at a seventh of the resolution, blurred next.
uniform sampler2D uF;uniform vec3 uC;out vec4 o;
void main(){vec2 q=gl_FragCoord.xy/uC.xy;vec3 s=vec3(0.);
for(int i=0;i<9;i++){vec2 u=q+(vec2(i%3,i/3)-1.)/3./uC.xy;vec4 f=textureLod(uF,u,0.);
if(f.g>0.){vec3 c=blackbody(heat(REACH*(1.-f.g),cooling(uC.z-f.r)));s+=c*min(1.,9./max(c.r,.1));}}o=vec4(s/9.,1.);}

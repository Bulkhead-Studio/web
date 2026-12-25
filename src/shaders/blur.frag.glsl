// One direction of the blur that spreads the glow.
uniform sampler2D uG;uniform vec2 uD;out vec4 o;
void main(){vec2 r=vec2(textureSize(uG,0));vec3 s=vec3(0.);float a=0.;for(int i=-12;i<=12;i++){float x=float(i),w=exp(-x*x/60.)+.12*exp(-abs(x)/7.);s+=w*texture(uG,(gl_FragCoord.xy+uD*x)/r).rgb;a+=w;}o=vec4(s/a,1.);}

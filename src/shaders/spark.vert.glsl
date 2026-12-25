// A spark is a teardrop from where it was a thirtieth of a second ago to where it is.
uniform vec3 uS;layout(location=0) in vec4 a;layout(location=1) in vec2 b;out vec3 c;out vec2 q;
void main(){vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1);q=k*2.-1.;vec2 d=a.zw-a.xy;float L=length(d)+1e-3;d/=L;vec2 n=vec2(-d.y,d.x);
vec2 p=mix(a.xy,a.zw+d*b.x,k.x)+n*q.y*b.x*mix(.35,1.,k.x);gl_Position=vec4(p.x/uS.x*2.-1.,1.-p.y/uS.y*2.,0.,1.);
float h=b.y;c=vec3(1.,.25+.75*h*h,.04+.9*h*h*h*h)*min(1.,h*2.2);}

// Hottest at its head.
in vec3 c;in vec2 q;out vec4 o;
void main(){float a=(1.-q.y*q.y)*smoothstep(-1.,.8,q.x);a*=1.-smoothstep(.55,1.,length(vec2(max(q.x-.72,0.)/.28,q.y)));o=vec4(c*a*1.25,1.);}

// Eight quads, one for each compartment, a pixel larger all round so their edges can be softened.
uniform vec2 V;uniform vec4 R[8],A[8];uniform float L[8];
out vec2 q;flat out vec4 r,a;flat out int id;flat out float live;
void main(){id=gl_InstanceID;r=R[id];a=A[id];live=L[id];
q=vec2(gl_VertexID&1,gl_VertexID>>1)*(r.zw+2.)-1.;vec2 p=(r.xy+q)/V*2.-1.;gl_Position=vec4(p.x,-p.y,0,1);}

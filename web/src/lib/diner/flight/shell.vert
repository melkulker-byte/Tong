#version 300 es
// Sweep one elliptical cross-section along the spine between adjacent samples.
precision highp float;
layout(location=0) in vec4 here;
layout(location=1) in vec4 longHere;
layout(location=2) in vec4 shortHere;
layout(location=3) in vec4 there;
layout(location=4) in vec4 longThere;
layout(location=5) in vec4 shortThere;
out vec3 position;
out vec3 normal;
out float u;
out float across;
uniform float sides;
void main(){
  bool next = (gl_VertexID & 1) == 1;
  vec4 p = next ? there : here;
  vec4 major = next ? longThere : longHere;
  vec4 minor = next ? shortThere : shortHere;
  float angle = 6.28318530718*float(gl_VertexID/2)/sides;
  across = cos(angle);
  vec3 a = major.xyz*across;
  vec3 b = minor.xyz*sin(angle);
  position = p.xyz + p.w*(a+b*minor.w);
  normal = a*minor.w+b;
  u=major.w;
  gl_Position = vec4(position.xy*vec2(.16666667,-.2), -position.z*.10,1.);
}

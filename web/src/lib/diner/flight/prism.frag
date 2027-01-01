#version 300 es
precision highp float;
uniform sampler2D frame;
uniform float time;
in vec2 uv;
in vec4 ribbon;  // length, width, phase, opacity
in vec4 light;   // tangent, depth, material
out vec4 color;

float bell(float x, float w) {
  x/=w;
  return 1./(1.+x*x);
}
vec2 wrap(vec2 p) {
  return 1.-abs(mod(p,2.)-1.);
}
void main() {
  float u=ribbon.x;
  float v=ribbon.y;
  float seed=ribbon.z;
  float alpha=ribbon.w;
  float white=smoothstep(.65,.90,time)*(1.-smoothstep(1.06,1.47,time));
  float rim=abs(v);
  float pixel=clamp(fwidth(v)*.95,.001,.87);
  alpha*=1.-smoothstep(1.-pixel,1.,rim);
  vec3 milk=vec3(1.,.972,.934);
  vec3 warm=vec3(1.,.582,.275);
  vec3 onyx=vec3(.058,.047,.049);
  if (light.w>0.) {
    // Interrupted traces, specular threads and tiny registration marks.
    vec3 ink=mix(milk,mix(onyx,warm,.18),white*.85);
    if (light.w>1.5) {
      if (light.w<2.5) {
        float dash=u*(56.+abs(seed)*2.)-.8*time;
        float edge=clamp(fwidth(dash)*.55,.012,.23);
        alpha*=1.-smoothstep(.108-edge,.108+edge,abs(fract(dash)-.5));
      } else if (light.w<3.5) {
        float box=max(abs(u*2.-1.),rim);
        alpha*=smoothstep(.6,.82,box);
      } else {
        float x=abs(2.*u-1.);
        float bloom=bell(rim,.035)*bell(x,.35)+bell(x,.029)*bell(rim,.36);
        alpha*=min(1.,bloom+bell(length(vec2(x,v)),.14)*.56);
        ink=mix(milk,warm,.34);
      }
    }
    color=vec4(ink*alpha,alpha);
    return;
  }

  // Bright and dark bands run along the bevel of each clear foil. A
  // displaced sample of the diner breaks up the broad studio reflections.
  vec2 normal=normalize(vec2(-light.y,light.x));
  float z=light.z;
  float bend=sin(seed+u*6.1-2.07*time);
  float face=dot(normal,vec2(-.58,.814))+.46*bend+.31*z;
  float l=face+v*(.29+.16*bend)+.39*v*v*v+.097*sin(36.*u+seed+time*4.6);
  vec2 q=uv+normal*(.12*l+.033*v)+light.xy*(.11*z);
  vec3 reflection=texture(frame,wrap(q)).rgb;
  vec3 silver=mix(onyx,vec3(.99,.954,.915),.47+.47*sin(l*6.87-.18));
  silver+=milk*(.55*bell(l-.42,.067)+.86*bell(l+.82,.09)+.53*bell(l+.041,.012));
  silver+=warm*(.68*bell(l+.46,.076)+.2*bell(l-1.18,.045));
  silver*=1.-.69*bell(l-.018,.033);
  vec3 pearl=vec3(.83,.732,.716)+.19*cos(10.3*l+vec3(.3,2.47,4.76)+time);
  silver=mix(silver,pearl,.11+.25*white);
  silver=mix(silver,reflection,.33-.23*white);
  float lip=bell(rim-.93,.054);
  float cut=bell(v+.8,.038);
  float line=bell(v-.68,.012)+bell(v-.72,.007);
  line*=1.-smoothstep(.032,.31,pixel);
  float shine=bell(l-.38,.074)+bell(l+.87,.071);
  vec3 shade=silver*(1.-.52*cut)+milk*(lip*.68+.6*line+.57*shine);
  shade+=vec3(.7,.38,.24)*bell(l+.64,.014);
  // Slivers of the enamel sign break into narrow panes inside a fold.
  float pane=fract(32.*u+seed+.061*v);
  float seam=1.-smoothstep(0.,.042,min(pane,1.-pane));
  seam*=1.-smoothstep(.12,.69,fwidth(32.*u));
  float etch=smoothstep(-.83,-.55,v)*(1.-smoothstep(-.08,.08,v));
  float ticks=etch*(.17*seam+.22*bell(v+.45,.025));
  shade+=ticks*milk + pearl*.23*bell(l-.38,.042);
  shade*=1.-.44*bell(v-.56,.023);
  alpha*=clamp(.57+.35*rim*rim+.26*shine+.42*lip+cut+.47*line,.0,1.);
  color=vec4(min(shade,vec3(1.))*alpha,alpha);
}

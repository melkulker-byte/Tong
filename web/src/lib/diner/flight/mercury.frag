#version 300 es
precision highp float;

uniform sampler2D frame;
uniform vec2 scale;      // screen dimensions measured in viewport diagonals
uniform vec2 heart;
uniform vec2 portrait;
uniform vec2 iris;       // portrait radius in viewport diagonals, aperture
uniform float side;
uniform float hold;
uniform float shutter;
uniform float flood;
uniform float release;
in vec2 uv;
out vec4 color;

float bell(float x, float width) {
  float a = x / width;
  return 1. / (1. + a*a);
}
vec2 mirror(vec2 p) {
  return 1. - abs(mod(p,2.) - 1.);
}

// Compress the background on recognition, then integrate along the bank.
vec3 expose(vec2 at) {
  vec2 d = (at-heart) * scale;
  float dist = length(d);
  vec2 v = vec2(d.y, -d.x) * side;
  vec2 warp = (v*.088-d*.127)*hold*bell(dist-.14,.118);
  vec2 coord = at + warp/scale;
  vec2 motion = (d*.05+vec2(-.012*side,.002)+v*.031)
    * shutter * smoothstep(.034,.43,dist)/scale;
  if (shutter < .01) return texture(frame,mirror(coord)).rgb;
  // Shift the sample positions slightly between neighbouring pixels.
  float offset=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  vec3 sum=vec3(0.);
  const int samples=9;
  for(int i=0; i<samples; i++){
    float t = (float(i)+offset)/float(samples) - .5;
    sum += texture(frame,mirror(coord+motion*t)).rgb;
  }
  return sum/float(samples);
}

// Treat the diner as an image seen through a thin convex lens. The seat
// number stretches under the meniscus and stays sharp beyond its edge.
vec3 throughGlass(vec2 p, float r, float t) {
  float wave = .006+.72*pow(t,2.38);
  float d = r-wave;
  float arc = bell(d,.009+.088*wave);
  float inGlass = 1.-smoothstep(-.09,.06,d);
  vec2 dir = p/max(r,.0001);
  vec2 tangent = vec2(-dir.y,dir.x);
  vec2 bend = (.29*inGlass*p-.066*arc*dir+.073*arc*tangent*side)
    * smoothstep(0.,.38,t);
  vec2 view=uv-bend/scale;
  vec2 shift=dir*.003*arc*smoothstep(.02,.4,t)/scale;
  vec3 room=vec3(texture(frame,mirror(view+shift)).r,
                 texture(frame,mirror(view)).g,
                 texture(frame,mirror(view-shift)).b);
  room*=1.-.63*smoothstep(.08,.74,t);
  return room + vec3(1.,.74,.47)*(.16*arc+.54*bell(d,.001))*smoothstep(.02,.36,t);
}

void main(){
  if (flood<=0.) {
    color=vec4(expose(uv),1.);
    return;
  }

  float t=flood+release;
  vec2 p=(uv-heart)*scale;
  float r=length(p);
  vec2 axis=vec2(.96, -.28*side);
  float along=dot(axis,p);
  float across=dot(vec2(-axis.y,axis.x),p);

  // A shaft of tungsten light passes through the room. Broader reflected
  // light takes over before switching the DOM beneath the opaque frame.
  float rise=smoothstep(.08,.66,flood);
  float high=smoothstep(.59,.93,flood)*(1.-smoothstep(.05,.46,release));
  float flash=bell(t-.82,.085);
  float glass=smoothstep(.4,.94,flood);
  vec3 room=vec3(0.);
  if (glass<1.) room=throughGlass(p,r,t);

  float k=.78*across-.26*along+.073*sin(9.*along+5.*t);
  vec3 ink=vec3(.037,.029,.028);
  vec3 honey=vec3(.86,.38,.13);
  vec3 peach=vec3(1.,.677,.527);
  vec3 milk=vec3(1.,.989,.977);
  vec3 wash=mix(peach,vec3(.761,.79,.8),.54+.43*cos(8.*k-.6));
  wash=mix(wash,milk,.46+.45*bell(r,.183));
  wash=mix(ink+vec3(.16,.059,.022)*bell(r,.19),wash,high);
  vec3 image=mix(room, wash,glass);

  // Progressively finer concentric reflections suggest a much deeper
  // passage behind the near blades. Echo the tilt of the glass in the
  // distance. Avoid hard repetitions at the centre or in the highlights.
  vec2 q=vec2(along,across*1.15+along*.14);
  float rho=length(q);
  float depth=log(.012+rho);
  float a=atan(q.y,q.x+.00001);
  float cells=depth*4.56+sin(3.*a+depth*1.3+1.4*t)*.37-7.75*t;
  float x=fract(cells);
  float latitude=1.-smoothstep(.09,.35,rho);
  float twilight=smoothstep(.25,.76,flood)*(1.-smoothstep(.0,.41,release));
  float gate=latitude*twilight*smoothstep(.008,.049,r);
  float bend=.5+.5*sin(a*5.+floor(cells)*1.85+2.76*t);
  float thread=bell(x-.15,.017)+.41*bell(x-.22,.018);
  float rail=smoothstep(.5,.57,x)*(1.-smoothstep(.71,.76,x));
  float notch=1.-smoothstep(.04,.1,abs(fract(a*12.732395+t*.49)-.5));
  vec3 glow=mix(milk+.13*honey,-vec3(.62,.5,.4),high);
  image+=glow*gate*(((.46*thread+.23*rail)*bend)+.32*rail*notch);
  // One sharp horizontal flare, with a short asymmetric shoulder.
  float fire=smoothstep(.0,.18,flood)*(1.-smoothstep(.21,.52,release));
  float hot=bell(r,.007+.008*rise);
  float slash=bell(across,.0007)*bell(along,.166);
  float flare=bell(across,.005)*bell(along,.136);
  float star=bell(along,.001)*bell(across,.036);
  image+=honey*fire*(bell(r,.081)*.56+hot*.73+flare*.24);
  image+=milk*fire*(hot+.59*slash+.46*star);
  image+=milk*flash*(.105*bell(r,.21)+.38*bell(across,.034)*bell(along,.35));
  // At peak exposure only the fine negative of the original glint
  // remains. The same point of light leads the eye to the portrait.
  float negative=smoothstep(.825,.969,t)*(1.-smoothstep(1.01,1.17,t));
  float needle=bell(across,.00053)*bell(along,.044)+bell(along,.0006)*bell(across,.015);
  float speck=bell(r,.0031)+.54*bell(r-.012,.00047);
  image=mix(image,vec3(.19,.127,.108),negative*clamp(.72*needle+speck,0.,1.));

  // Two soft boundaries move in opposite directions. Both are centred on
  // the measured portrait so the iris only opens, even after a frame skip.
  float dist=length((uv-portrait)*scale);
  float rad=max(.008,iris.x);
  float open=iris.y;
  float clear=smoothstep(.13,.72,release);
  float soft=min(.012,rad*.23);
  float inner=smoothstep(-soft,soft,dist-rad*1.14*open+soft*(1.-open));
  image+=peach*.23*bell(dist-rad*open,soft)*open*(1.-smoothstep(.43,.6,release));
  float outer=1.-smoothstep(.09,.54,dist-.83*(1.-clear));
  float alpha=inner*outer*(1.-smoothstep(.285,.72,release));
  color=vec4(min(image,vec3(1.))*alpha,alpha);
}

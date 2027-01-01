#version 300 es
precision highp float;

uniform sampler2D frame;
uniform vec2 scale;      // pixel aspect in units of the viewport diagonal
uniform vec2 heart;
uniform vec2 portrait;
uniform vec2 iris;      // normalized portrait radius and compact layout flag
uniform float side;
uniform float hold;
uniform float shutter;
uniform float flood;
uniform float release;
in vec2 uv;
out vec4 color;

float bell(float d, float width) {
  float a = d / width;
  return 1. / (1. + a*a);
}
vec2 mirror(vec2 p) {
  return 1. - abs(mod(p,2.) - 1.);
}

// As the soul inhales it pulls the world inward. On the chase we integrate
// along the camera's velocity. Faces near the focus stay legible.
vec3 expose(vec2 at) {
  vec2 d = (at-heart) * scale;
  float dist = length(d);
  vec2 v = vec2(d.y, -d.x) * side;
  vec2 warp = (v*.088-d*.127)*hold*bell(dist-.14,.118);
  vec2 coord = at + warp/scale;
  vec2 motion = (d*.05+vec2(-.012*side,.002)+v*.031)
    * shutter * smoothstep(.034,.43,dist)/scale;
  if (shutter < .01) return texture(frame,mirror(coord)).rgb;
  vec3 sum = vec3(0.);
  // Fixed subpixel stratification avoids stepped outlines on fast glints.
  float offset=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  const int samples = 13;
  for(int i=0;i<samples;i++){
    float t = (float(i)+offset)/float(samples) - .5;
    sum += texture(frame,mirror(coord+motion*t)).rgb;
  }
  return sum/float(samples);
}

// A sheet of nacre unwinds from the soul. Warp radial distance through
// three unequal lobes so the tip, seam and reflected diner all flow in the
// same direction. Keep the angular coordinate periodic across the back seam.
float folio(vec2 p, float radius, float t, out float angle, out float depth) {
  float r = length(p);
  float theta = atan(p.y,p.x+.00001);
  depth = log(.028+r);
  float ripple = .22*sin(2.*theta+1.2*t) + .064*cos(5.*theta-3.7*r);
  angle = theta + 1.12*depth - .78*t + ripple;
  float crest = .5 + .5*cos(angle * 3.);
  float petal = .74 + .53*crest*crest + .161*cos(angle*2.-.4)
              + .06*sin(angle*7.);
  return r - radius*mix(petal,1.,smoothstep(.79,1.08,t));
}

float stroke(float x, float weight) {
  float pixel = max(.0001, fwidth(x));
  return 1.-smoothstep(weight,weight+pixel,abs(x));
}

// The windows, floor and neon of the actual current frame appear in the
// convex part of the metal. A narrow iridescent grazing reflection and hard
// strip lights preserve the graphic contrast of the drawn environment.
vec3 metal(vec3 n, vec2 at, float height, float phase, float edge) {
  vec3 r = reflect(vec3(0.,0.,-1.),n);
  float f = pow(1.-clamp(n.z,0.,1.),3.);
  vec2 reflection=mirror(at+.32*vec2(r.x,-r.y)/scale);
  vec3 diner=texture(frame,reflection).rgb;
  float horizon= r.y+.15*r.x+.04*sin(r.x*5.+phase*1.47);
  vec3 silver=vec3(.105,.107,.106)+vec3(.14,.148,.15)*r.z;
  silver+=vec3(.52,.52,.52)*bell(horizon+.47,.25);
  silver+=vec3(.85,.81,.70)*bell(horizon+.12,.077);
  silver+=vec3(.65,.56,.52)*bell(horizon+.07,.023);
  silver*=1.-.72*smoothstep(-.041,.03,horizon);
  silver+=vec3(.63,.43,.28)*bell(horizon-.57,.13);
  silver+=vec3(.86,.85,.82)*bell(horizon-.72,.034);
  silver+=vec3(.90,.893,.875)*bell(r.x+.39*r.z-.68,.048);
  float spots=pow(max(0.,dot(n,normalize(vec3(-.36,-.29,.88)))),80.);
  vec3 film=.5+.5*cos(vec3(.2,2.1,3.4)+9.*n.z+phase+height*18.);
  vec3 base=mix(silver,silver*(.79+.36*film),.32);
  base=mix(base,diner,.16+.39*edge);
  base+=.21*(r.z*.5+.5)*diner;
  base+=f*vec3(.84,.84,.84)+vec3(1.,.91,.76)*spots;
  // Compress the shoulder of hot reflections to keep their inner contour.
  return min(base,vec3(.84))+.16*(1.-exp(-max(base-.84,vec3(0.))*6.25));
}

void main(){
  if(flood<=0.){
    color=vec4(expose(uv),1.);
    return;
  }
  float t=flood+release;
  vec2 pivot=mix(heart,portrait,smoothstep(.01,.76,release));
  vec2 p=(uv-pivot)*scale;
  p.x*=side;
  float r=length(p);
  float radius=.94*smoothstep(0.,1.02,flood)*(1.-smoothstep(.24,1.,release));
  float angle,depth;
  float d=folio(p,radius,t,angle,depth);
  float phase=t*2.52;
  float blade=angle*3.;
  float ray=.5+.5*cos(blade);
  float fold=sin(blade)*(.78+.22*sin(2.*angle+t));
  float ripple=depth*7.5+phase*.36+sin(blade)*.44;
  float pearl=smoothstep(.15,.78,flood) * (1.-smoothstep(.22,.87,release));

  // Accelerate into an opening over the actual position of the partner.
  // The image underneath can change only while the entire lens is covered.
  vec2 local=(uv-portrait)*scale;
  vec2 orbit=mat2(.966,.259,-.259,.966)*local;
  float flatten=smoothstep(.48,.91,release);
  orbit.y*=mix(1.,mix(1.81,1.035,iris.y),flatten);
  float reach=mix(2.21,1.23,iris.y);
  float eye=length(orbit)-iris.x*reach;
  float open=smoothstep(.128,.59,release);
  float aperture=length(orbit)-iris.x*open*(1.64+.34*open+.54*(1.-open)*sin(blade));
  // Move both boundaries independently. Blending two complete annuli
  // can erase the ring for a frame when their opaque regions miss.
  float settle=smoothstep(.36,.82,release);
  float rim=iris.x*mix(.108,.066,iris.y);
  float outer=mix(d,eye-rim,settle);
  float inner=mix(-aperture-.1*(1.-smoothstep(.01,.22,release)),-eye-rim,settle);
  d=max(outer,inner);

  float mask=1.-smoothstep(-.001,.001,d);
  float edge=bell(d,.023);
  float height=sqrt(.001+1.-exp(min(0.,d*20.)));
  float wave=.082*height+.055*fold + .018*cos(blade*2.+.54)
           + .018*cos(ripple) + .014*sin(11.*p.x-6.*p.y+phase*.81);
  vec2 grad=vec2(dFdx(wave),-dFdy(wave))/max(.00001,dFdx(uv.x)*scale.x);
  vec2 outward=normalize(vec2(dFdx(d),-dFdy(d))+vec2(.0000001));
  vec3 normal=normalize(vec3(-grad,1.));
  vec3 chrome=metal(normal,uv,wave,phase,edge);

  // Bright wing, smoke-tinted reverse, and an almost transparent edge.
  vec3 paper=mix(vec3(.81,.7,.656),vec3(1.,.982,.934),smoothstep(.1,.70,ray));
  paper+=.043*cos(vec3(.2,2.42,3.6)+wave*35.+phase);
  float fillet=bell(fold+.63,.235);
  float flick=bell(fold-.38,.04);
  float glow=bell(r,.094);
  float shine=(.14+.62*pearl)*(.4+.6*ray) + .15*glow;
  chrome=mix(chrome,paper,shine);
  chrome*=1.-.49*fillet;
  chrome+=vec3(1.,.87,.73)*(.16*flick+.26*glow);
  // Finely scored lines and small, interrupted slivers follow the ridges.
  float hair=stroke(fold+.62,.003) + stroke(fold+.69,.003)
            + stroke(ray-.81,.0018)*.65;
  float notch=pow(max(0.,cos(55.*depth-1.1*phase)),9.);
  float wire=stroke(fold+.46,.01)*notch;
  float veil=stroke(sin(ripple*1.41),.005)*smoothstep(.42,.8,ray);
  chrome+=vec3(.94,.893,.82)*(.49*hair+.6*wire+veil*.32)*smoothstep(.028,.116,r);
  chrome=mix(chrome,vec3(1.,.955,.88),glow*.47);
  chrome=min(chrome,.89)+.11*(1.-exp(-max(chrome-.89,vec3(0.))*9.));
  vec2 displaced=uv-outward*(.028*edge+.026*bell(d,.006))*smoothstep(.01,.24,flood)/scale;
  vec2 dispersion=.002*edge*outward/scale;
  vec3 bend=vec3(
    texture(frame,mirror(displaced+dispersion)).r,
    texture(frame,mirror(displaced)).g,
    texture(frame,mirror(displaced-dispersion)).b
  );
  float strength=smoothstep(.0,.10,flood);
  float coat=smoothstep(.71,.91,flood)*(1.-smoothstep(.03,.21,release));
  vec3 bg=mix(texture(frame,uv).rgb,bend,strength);
  float opacity=mix(1.,mask,step(.0001,release));
  vec3 image=mix(bg,chrome,max(mask*strength,coat));
  image+=vec3(1.,.88,.74)*(bell(d,.0015)*.63+edge*.11)*strength;
  image*=1.-.23*smoothstep(.31,.78,release);
  opacity*=1.-smoothstep(.755,.98,release);
  color=vec4(image*opacity,opacity);
}

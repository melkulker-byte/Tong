#version 300 es
precision highp float;

in vec3 position;
in vec3 normal;
in float u;
in float across;
uniform vec3 room;
out vec4 color;

float band(float x, float w){
  float s=x/w;
  return 1./(1.+s*s);
}

void main(){
  vec3 n=normalize(normal);
  vec3 eye = normalize(vec3(-position.xy*.032,1.));
  n *= dot(eye,n)<0.?-1.:1.;
  vec3 v=reflect(-eye,n);
  float inside=room.x, lamp=room.y, side=room.z;
  float rim=pow(1.-clamp(dot(eye,n),0.,1.),3.);
  float height=v.y+.135*v.x-.075*v.z+.036*side;
  // Reflect the dark ceiling, neon rails and red vinyl in each curved surface.
  vec3 silver=vec3(.043,.036,.033);
  silver+=vec3(.36,.35,.36)*band(height+.48,.235);
  silver+=vec3(.86,.81,.69)*band(height+.198,.076);
  silver+=vec3(.92,.91,.88)*band(height+.101,.027);
  silver+=vec3(.035,.014,.002)*band(height-.16,.17);
  silver+=vec3(.79,.39,.18)*band(height-.51,.095);
  silver+=vec3(.82,.84,.78)*band(height-.65,.065);
  silver+=vec3(.47,.42,.41)*band(v.x+.34*v.z+.61,.105);
  silver+=inside*vec3(.66,.125,.042)*band(height-.252,.064);
  float line=v.x-.61*v.z-.44*side;
  silver+=vec3(.98,.89,.75)*band(line-.62,.09)*(.49+.51*lamp);
  silver+=vec3(1.,.97,.82)*band(height+.72,.14)*band(abs(v.x-.29*side)-.41,.22)*lamp;
  silver+=vec3(.78,.76,.72)*band(height+.38-.23*v.x,.048);
  silver+=vec3(.62,.58,.49)*band(line+.045,.054)*band(height-.16,.35);
  float pulse=.5+.5*v.z;
  silver*=1.+vec3(.10,-.062,-.11)*pulse*inside;
  silver+=vec3(.85,.83,.83)*band(v.x-.67*v.y+.18,.09)*band(abs(height)-.425,.21);
  silver+=rim*vec3(.64,.62,.6);
  // Two shallow scores in the same surface as the foil. Neither can
  // rotate or slide over the light when the animal changes direction.
  float ridge=across-.49-.24*sin(u*6.28);
  float aa=max(.035, fwidth(ridge)*.65);
  float satin=smoothstep(-.05,.16,ridge)*(1.-smoothstep(.74,.95,u));
  silver=mix(silver,vec3(.95,.845,.78),.29*satin);
  silver+=vec3(.41,.39,.34)*band(ridge,aa)*min(1.,.13/aa);
  silver*=1.-.33*band(ridge-.14,aa)*min(1.,.14/aa);
  // The source is also a light. Warm the metal facing it and let the
  // material fall back into silver as it leaves the core.
  float distance2=dot(position,position);
  silver+=vec3(1.,.52,.123)*max(0.,dot(n,-normalize(position)))*.35/(.65+distance2);
  silver=min(silver,.78)+.22*(1.-exp(-max(silver-.78,vec3(0.))*4.55));
  float disk=length(position.xy);
  float alpha=smoothstep(-.08,.12,max(disk-.349,position.z-.09));
  alpha*=1.-smoothstep(.68,.996,u);
  color=vec4(silver*alpha,alpha);
}

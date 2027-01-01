<script>
  import { lettering } from './lettering'
  import Guests from './Guests.svelte'

  // Projection of the curved sill. All the stripes bend around the same corner.
  const sill = (dy) => 'M110 '+(405+dy*.78)+' C113 '+(432+dy)+' 259 '+(444+dy)+' 366 '+(435+dy)+' L896 '+(407+dy*.78)
  const base = sill(0)+'v59L366 511C259 520 112 507 110 464Z'
  const roof = 'M71 263C77 224 248 206 374 219L853 262Q932 269 935 289'
  const booths = [[112,371,.83],[264,371,1],[443,363,.98],[613,359,.86],[759,356,.76],[891,354,.72]]
  const lamps = [[195,216,293,.94],[326,218,281,1.13],[473,220,290,1.06],[565,229,292,.93],[797,253,304,.86]]
</script>

<svg class="diner" viewBox="0 0 1000 720" aria-hidden="true" fill="none">
  <defs>
    <linearGradient id="cab" x2="0" y2="1">
      <stop stop-color="#cd6c40"/><stop offset=".4" stop-color="#ffbf73"/>
      <stop offset=".79" stop-color="#ffdfa1"/><stop offset="1" stop-color="#e89258"/>
    </linearGradient>
    <linearGradient id="enamel" x2="1" y2="0">
      <stop stop-color="#976456"/><stop offset=".12" stop-color="#f9c993"/>
      <stop offset=".32" stop-color="#ffdfae"/><stop offset=".56" stop-color="#edbb8a"/>
      <stop offset="1" stop-color="#c48263"/>
    </linearGradient>
    <radialGradient id="halo">
      <stop stop-color="#ff9b4d" stop-opacity=".75"/><stop offset=".45" stop-color="#ff7332" stop-opacity=".34"/>
      <stop offset="1" stop-color="#ff5522" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="lightPool">
      <stop stop-color="#fffbe1"/><stop offset=".32" stop-color="#ffeb9f" stop-opacity=".86"/>
      <stop offset="1" stop-color="#ffcf71" stop-opacity="0"/>
    </radialGradient>
    <!-- Each glow has one colour. Keep its blur in sRGB and limit the
         offscreen surface to the stroke plus its visible falloff. -->
    <filter id="aura" x="-26%" y="-110%" width="152%" height="320%" color-interpolation-filters="sRGB">
      <feGaussianBlur stdDeviation="15"/>
    </filter>
    <filter id="tube" x="-10%" y="-35%" width="120%" height="170%" color-interpolation-filters="sRGB">
      <feGaussianBlur stdDeviation="4"/>
    </filter>
    <pattern id="checks" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform="skewY(-2)">
      <rect width="20" height="20" fill="#ffdb93"/>
      <path fill="#723728" d="M0 0h10v10H0zM10 10h10v10H10z"/>
    </pattern>
    <clipPath id="apron"><path d={base}/></clipPath>
    <clipPath id="glazing"><path d="M110 258Q236 205 432 225L896 269V432L236 471L110 437Z"/></clipPath>
    <path id="signage" transform="translate(381 34) rotate(-7 109 64) scale(1.22)" d={lettering} stroke-linecap="round" stroke-linejoin="round"/>
    <g id="table">
      <path d="M-4 0H4V51H-4" fill="#813b24"/>
      <rect x="-50" y="-5" width="100" height="9" rx="4.5" fill="#b45533"/>
      <rect x="-50" y="-7" width="100" height="6" rx="3" fill="#fff1c2"/>
      <path d="M-9 -7H3L5 -24H-12Z" fill="#fff0bd"/>
      <path d="M-2 -26L-5 -35H-12" stroke="#a1472b" stroke-width="2"/>
    </g>
    <g id="bench">
      <rect x="-20" width="99" height="79" rx="14" fill="#a63427"/>
      <path d="M-15 11Q-14 1-2 1H60Q77 1 77 16" stroke="#ffac65" stroke-width="3"/>
      <rect x="-25" y="1" width="25" height="70" rx="12" fill="#de5234"/>
    </g>
    <g id="pendant">
      <ellipse rx="79" ry="85" cy="11" fill="url(#lightPool)"/>
      <circle cy="2" r="11" fill="#fff9d6"/>
      <path d="M-27 0A27 20 0 0 1 27 0Z" fill="#db4b2a"/>
      <rect x="-27" y="-1" width="54" height="4" rx="2" fill="#fff5bf"/>
    </g>
  </defs>

  <!-- Warm spill on the dark ground. The silhouette carries more weight than the light. -->
  <ellipse cx="510" cy="347" rx="566" ry="307" fill="url(#halo)" opacity=".6"/>
  <ellipse cx="511" cy="505" rx="498" ry="97" fill="url(#halo)" opacity=".67"/>
  <ellipse cx="494" cy="500" rx="396" ry="24" transform="rotate(-2.5 494 500)" fill="#130d09" filter="url(#aura)" opacity=".75"/>
  <path d="M113 266V457Q113 518 260 520L894 470V275" fill="#5d281e"/>
  <g clip-path="url(#glazing)">
    <rect x="100" y="201" width="810" height="261" fill="url(#cab)"/>
    <path d="M107 368L248 354L897 339V361L230 376L102 389Z" fill="url(#checks)" opacity=".75"/>
    {#each lamps as [x,y,b,s]}
      <path d={'M'+x+' '+y+'V'+(b-15)} stroke="#743f2b" stroke-width="3"/>
      <use href="#pendant" transform={'translate('+x+' '+b+') scale('+s+')'}/>
    {/each}
    {#each booths as [x,y,s]}
      <use href="#bench" transform={'translate('+x+' '+y+') scale('+s+')'}/>
    {/each}
    <Guests />
    {#each booths as [x,y,s]}
      <use href="#table" transform={'translate('+(x-60*s)+' '+(y+31*s)+') scale('+s+')'}/>
    {/each}
    <path d="M136 238L199 224L122 412H110ZM358 221H412L317 447H262ZM429 226H446L354 450H334ZM817 252H850L777 427H749Z" fill="#fff5c9" opacity=".14"/>
    <path d="M131 229V432M272 213V445M419 214V441M596 224V437M733 246V427M876 264V417" stroke="#975039" stroke-width="8"/>
    <path d="M134 229V432M275 213V445M422 214V441M599 224V437M736 246V427M879 264V417" stroke="#ffdb99" stroke-width="3"/>
  </g>
  <path d={base} fill="url(#enamel)"/>
  <path d={sill(0)} stroke="#572d24" stroke-width="9"/>
  <path d={sill(-4)} stroke="#ffe9b2" stroke-width="3"/>
  <g clip-path="url(#apron)">
    <path d={sill(39)} stroke="#c93825" stroke-width="15" stroke-linecap="square"/>
    <path d={sill(56)} stroke="#ce3520" stroke-width="4" stroke-linecap="square"/>
  </g>
  <path d={sill(76)} stroke="#6f3021" stroke-width="5"/>

  <g transform="translate(603 244) skewY(-2.8)">
    <path d="M0 0L127 14V246H0Z" fill="#71382b"/>
    {#each [0,1] as i}
      <g transform={'translate('+(7+i*57)+' 0)'}>
        <path d={'M0 '+(17+i*5)+'l55 5V237H0Z'} fill="#ffdda1"/>
        <rect x="6" y="38" width="43" height="141" rx="9" fill="url(#cab)"/>
        <path d="M6 119H49V179H6Z" fill="#c75731"/>
        <path d="M6 172H49V179H6Z" fill="#f88d4c"/>
        <path d="M7 102L30 39H46L7 148Z" fill="#fff2c0" opacity=".3"/>
        <rect x={i?4:42} y="128" width="9" height="43" rx="4.5" fill="#6c3326"/>
      </g>
    {/each}
    <path d="M-6 242H132V252H-6ZM-13 253H139V265H-13Z" fill="#88523c"/>
    <path d="M-6 242H132M-13 253H139" stroke="#ffe2a5" stroke-width="5"/>
  </g>

  <!-- Enamel roof, a single lit band, and the hand-lettered tube. -->
  <path d="M451 124V201M568 117V211" stroke="#733c30" stroke-width="9"/>
  <path d="M451 124V201M568 117V211" stroke="#e79a6e" stroke-width="2.4"/>
  <path d="M72 263Q88 286 113 278C150 245 294 239 375 246L894 286Q917 306 934 289C928 264 799 225 477 219Q99 188 72 263Z" fill="#8e3121"/>
  <path d="M71 263C75 197 208 154 381 174L833 221Q927 231 935 289C923 271 881 265 853 262L374 219C248 206 77 224 71 263Z" fill="#e6492e"/>
  <path d="M74 250C91 187 230 162 381 179L833 226Q911 233 932 281Q905 241 830 237L380 192Q130 174 74 250" fill="#ff7750"/>
  <path d={roof} stroke="#ff793c" stroke-width="20" opacity=".62" filter="url(#tube)"/>
  <path d={roof} stroke="#fff3b9" stroke-width="7" stroke-linecap="round"/>
  <use href="#signage" stroke="#ff5824" stroke-width="21" filter="url(#aura)" opacity=".88"/>
  <use href="#signage" stroke="#ff8240" stroke-width="11" filter="url(#tube)"/>
  <use href="#signage" stroke="#fff6d9" stroke-width="7"/>
</svg>

<style>
  .diner { width: 100%; display: block; overflow: visible; }
</style>

<script>
  // A coffee cup in profile. Reuse at sign, place-setting and solo scales.
  let { red = false, large = false, left = false } = $props()
  const body = $derived(red ? '#ec5136' : '#fff0c9')
  const ink = $derived(red ? '#ffedbc' : '#c34832')
  const shade = $derived(red ? '#b13525' : '#e5b57f')
</script>

<g fill="none" transform={left ? 'scale(-1 1)' : undefined}>
  <path d="M-69 48Q-64 62 0 62T69 48Z" fill="#bd7552"/>
  <ellipse cy="48" rx="69" ry="8" fill="#ffe2ae"/>
  <ellipse cy="49" rx="43" ry="4" fill="#ca7e54"/>
  <path d="M39 9C65 -4 73 26 33 31" stroke={body} stroke-width="8"/>
  <path d="M-43 0H43Q38 47 14 49H-14Q-38 47-43 0" fill={body}/>
  <path d="M41 2Q39 46 14 49H-9Q21 47 25 5" fill={shade}/>
  <ellipse rx="43" ry="6.8" fill={body}/>
  <ellipse cy="-.2" rx="38.2" ry="4.6" fill="#42231a"/>
  <path d="M-41 7Q0 18 41 7" stroke={ink} stroke-width="1.4"/>
  <path d="M0 18Q1 28 9 29Q1 30 0 40Q-1 30-9 29Q-1 28 0 18" fill={ink}/>
  <g class={['steam',{red}]} stroke="#ffe9be" stroke-width={large ? 1.8 : 2.8} stroke-linecap="round">
    <path d="M-6-13C-26-30 13-36-6-55"/>
    <path d="M8-14C-3-26 19-31 11-43" opacity=".66"/>
  </g>
</g>

<style>
  .steam { animation: drift 5.7s ease-in-out infinite alternate; transform-origin: 0 -8px; }
  .steam.red { animation-delay: -2.8s; }
  @keyframes drift {
    from { transform: translateY(2px) skewX(-6deg) scaleY(.94); opacity: .45; }
    to { transform: translateY(-4px) skewX(5deg) scaleY(1.08); opacity: .84; }
  }
</style>

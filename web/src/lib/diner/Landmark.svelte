<script>
  import Diner from './Diner.svelte'
  let { children = undefined } = $props()
</script>

<div class="frame" aria-hidden="true">
  <div class="island">
    <svg class="rings" viewBox="0 0 1000 720" fill="none">
      <defs>
        <linearGradient id="glancing" x1=".03" y1=".55" x2="1" y2=".43">
          <stop stop-color="#e9ba90" stop-opacity="0"/>
          <stop offset=".24" stop-color="#fbce99" stop-opacity=".47"/>
          <stop offset=".43" stop-color="#ffede1" stop-opacity=".91"/>
          <stop offset=".50" stop-color="#ffcf8f" stop-opacity=".27"/>
          <stop offset=".74" stop-color="#ffeace" stop-opacity=".56"/>
          <stop offset="1" stop-color="#ffc698" stop-opacity="0"/>
        </linearGradient>
        <radialGradient id="moonlight">
          <stop stop-color="#f9bd77" stop-opacity=".22"/><stop offset="1" stop-color="#f9bd77" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <g stroke="url(#glancing)" transform="rotate(-3 500 499)" opacity=".57">
        <ellipse cx="500" cy="506" rx="589" ry="55"/>
        <path d="M-196 512A703 76 0 0 0 490 582" opacity=".52"/>
      </g>
      <g class="moon">
        <circle cx="858" cy="103" r="132" fill="url(#moonlight)"/>
        <circle cx="858" cy="103" r="42" fill="#ffdfaa"/>
        <path d="M863 61.3a42 42 0 0 1 0 83.4q59-41.7 0-83.4" fill="#f9b977"/>
      </g>
      <path d="M-750 475Q453 219 1520 264" stroke="url(#glancing)" opacity=".24"/>
      <path d="M91 101q1 11 10 12-9 1-10 12-1-11-10-12 9-1 10-12" fill="#ffe5ba" opacity=".92"/>
    </svg>
    {#if children}{@render children()}{:else}<Diner />{/if}
  </div>
</div>

<style>
  .frame {
    position: relative;
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    min-height: 0;
    pointer-events: none;
    container-type: size;
  }
  .island {
    position: relative;
    aspect-ratio: 100 / 72;
    width: min(76vw, 148cqh, 1060px);
    transform: translateY(2%);
  }
  .rings { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; z-index: -1; }
  .moon { animation: drift 15s ease-in-out infinite alternate; }
  @keyframes drift { to { transform: translate(-7px, -7px); } }
  @media (max-width: 740px), (max-aspect-ratio: 4/5) {
    .island { width: min(103vw, 150cqh, 800px); transform: translate(-1.5%, 4%); }
  }
  @media (max-height: 510px) and (min-width: 540px) {
    .island { width: min(100cqw, 145cqh); transform: translate(-2%, 3%); }
  }
</style>

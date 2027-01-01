<script>
  let { icon = null, face = 0, size = 44 } = $props()
</script>

{#if icon != null}
  <!-- A 28-unit optical grid shared by the player keys and the activity headings. -->
  <svg
    class="object"
    width={size}
    height={size}
    viewBox="0 0 28 28"
    fill="none"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    {#if icon === 0}
      <path d="M4.5 13A9.5 9.5 0 0 0 14 22.25A9.5 9.5 0 0 0 23.5 13M14 22.5V26M10 26H18" />
      <rect x="8.5" y="2" width="11" height="16.7" rx="5.5" />
      <path d="M9 8h2M9 11.5h2M19 8h-2m2 3.5h-2" stroke-width="1.5" />
    {:else if icon === 1}
      <path
        d="M3 9h17v5c0 4.8-3.8 8-8.5 8S3 18.8 3 14ZM20 10h1.7a3.7 3.7 0 1 1 0 7.4H20M2 25h20M9 2C7 3.5 10 4.5 9 6M14 2c-2 1.5 1 2.5 0 4"
      />
    {:else if icon === 2}
      <path
        d="M4 9a2 2 0 0 1 2-2h4.4a3.6 3.6 0 1 1 6.6 0h3.3a2 2 0 0 1 2 2v3.7a3.45 3.45 0 1 0 0 6.5V23a2 2 0 0 1-2 2h-4a3.4 3.4 0 1 0-6.4 0H6a2 2 0 0 1-2-2v-3.8a3.45 3.45 0 1 0 0-6.5Z"
        transform="translate(1 0) rotate(16 14 14) scale(.97)"
      />
    {:else if icon === 3}
      <path d="M2.7 18v-4.2a11.3 11.3 0 1 1 22.6 0V18" />
      <rect x="2.7" y="13.5" width="5.8" height="10.5" rx="2.8" />
      <rect x="19.5" y="13.5" width="5.8" height="10.5" rx="2.8" />
      <path d="M12 17v3M15.8 15v7" stroke-width="1.6" />
    {:else if icon === 4}
      <path
        d="M6.5 3.5h15C21.4 11.8 20.4 18 14 18S6.6 11.8 6.5 3.5ZM6.5 6.6H2.2Q2.2 15 9.2 15M21.5 6.6h4.3q0 8.4-7 8.4M14 18V22M9 25h10M12 22H16"
      />
    {:else if icon === 5}
      <path
        d="M13 2Q14.5 13 25 14.5Q14.5 16 13 27Q11.5 16 1 14.5Q11.5 13 13 2ZM23 0Q23.4 4 27 4.5Q23.4 5 23 9Q22.6 5 19 4.5Q22.6 4 23 0Z"
        stroke="none"
        fill="currentColor"
      />
    {:else if icon === 6}
      <path
        d="M13 1c1.1 7.2-7.7 9.4-5.6 15-2.8-1.6-3.4-3.2-3.5-4.4C.1 20 5.9 27 14 27c8.2 0 12.7-7.1 9.9-14.4-.4-1-1.2-2.7-3.1-4.3.6 3.6-1 5.1-2 5.8C20 9 17.8 4.4 13 1Z"
        fill="currentColor"
        stroke="none"
      />
      <path
        d="M14.8 15c-.3 3-4.9 4-4.9 7.5 0 2.6 1.9 4.4 4.2 4.4 4.5 0 6-6.2.7-11.9Z"
        fill="#ffdd82"
        stroke="none"
      />
    {/if}
  </svg>
{:else}
  <i
    aria-hidden="true"
    class={['face', { warm: face === 0 || face === 3 }]}
    style:width={size + 'px'}
    style:background-position={(face % 2) * 100 + '% ' + (face >= 2 ? 100 : 0) + '%'}
  ></i>
{/if}

<style>
  .object {
    stroke-width: 1.95;
  }
  .face {
    display: inline-block;
    aspect-ratio: 1;
    flex: none;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1px #ffffff30;
  }
</style>

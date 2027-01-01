<script>
  import ModeArt from './ModeArt.svelte'
  import Clink from './Clink.svelte'
  let { title, intro, mode, children, extra } = $props()
</script>

<section class="collection">
  <div class="lead">
    <div class="miniature">
      {#if mode === 0}<Clink />{:else}<ModeArt {mode} compact />{/if}
    </div>
    <h1>{title}</h1>
    <p>{intro}</p>
    {@render extra?.()}
  </div>
  <div class="panel stack">{@render children()}</div>
</section>

<style>
  .collection {
    display: grid;
    grid-template-columns: 0.88fr 1.35fr;
    gap: clamp(55px, 7vw, 98px);
    align-items: start;
  }
  .lead {
    position: relative;
    display: flex;
    align-items: flex-start;
    flex-direction: column;
    gap: 15px;
  }
  .lead h1 {
    font-size: clamp(36px, 4vw, 56px);
  }
  .lead p {
    font-size: 17px;
    line-height: 1.45;
    color: var(--soft);
    max-width: 30ch;
    text-wrap: balance;
  }
  .miniature {
    width: 168px;
    max-width: 85%;
    margin-left: -6px;
    margin-bottom: 4px;
  }
  .panel {
    padding-top: 14px;
  }
  .panel :global(> .primary) {
    align-self: flex-start;
    margin-top: 6px;
  }
  @media (max-width: 740px), (max-aspect-ratio: 4/5) {
    .collection {
      grid-template-columns: minmax(0, 1fr);
      gap: 26px;
      max-width: 530px;
      margin: auto;
    }
    .lead {
      gap: 11px;
      padding: 6px 0;
      min-height: 96px;
      justify-content: center;
    }
    .lead p {
      font-size: 15px;
      max-width: min(29ch, 72%);
    }
    .miniature {
      position: absolute;
      right: -6px;
      top: 4px;
      width: clamp(78px, 23vw, 114px);
    }
    .panel {
      padding: 0;
    }
    .panel :global(> .primary) {
      align-self: stretch;
    }
  }
</style>

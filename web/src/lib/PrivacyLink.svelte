<script lang="ts">
	// Always a new tab, so reading it never ends a call. Keep it outside a checkbox's label: a near miss would tick the box.
	let { text = 'What we keep and who handles it' }: { text?: string } = $props();
</script>

<a href="/privacy" target="_blank">{text}<span class="vh"> (opens in a new tab)</span></a>

<style>
	a { position: relative; text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1px; }
	a:hover { color: var(--lamp); }
</style>

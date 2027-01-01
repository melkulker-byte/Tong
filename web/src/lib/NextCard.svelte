<script lang="ts">
	/** Looks like a saved seat, with one thing to tap. */
	let { title, about, href, action }: { title: string; about: string; href: string; action: string } = $props();
</script>

<section aria-label={title}>
	<div><b>{title}</b><p>{about}</p></div>
	<a class="cta" {href} data-haptic="press">{action}</a>
</section>

<style>
	section { display: grid; gap: 12px; padding: 14px; border-radius: 20px; background: var(--deep); text-align: left; animation: rise .28s var(--ease); }
	div { padding-inline: 4px; }
	b { display: block; font-size: 18px; font-weight: 650; line-height: 1.2; letter-spacing: -.02em; overflow-wrap: anywhere; }
	p { margin-top: 3px; font-size: 15px; line-height: 1.35; color: var(--pale); }
	.cta { min-height: 46px; padding: 8px 12px; border-radius: 14px; font-size: 16px; }
</style>

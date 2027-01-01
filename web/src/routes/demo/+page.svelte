<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Demo from '#lib/demo/App.svelte';

	onMount(() => {
		// Back should open the mode picker without queuing a second time.
		const url = new URL(page.url.href);
		if (url.searchParams.has('match')) {
			url.searchParams.delete('match');
			void goto(url, { replace: true, reset: false });
		}
	});
</script>

<svelte:head><title>Demo · Tong</title></svelte:head>

<Demo embedded launch={page.url.searchParams.has('match')} />

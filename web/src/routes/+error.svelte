<script lang="ts">
	import { page } from '$app/state';
</script>

<div class="page"><h1>{page.status === 404 ? 'Nobody’s at this table' : 'Something broke'}</h1><p>{page.status === 404 ? 'This page doesn’t exist.' : 'Reload the page to try again.'}</p><a class="cta" href="/">Go home</a></div>

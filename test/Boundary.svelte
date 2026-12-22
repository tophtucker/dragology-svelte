<script>
	import DraggableRenderer from "../src/DraggableRenderer.svelte";
	let props = $props();
</script>

<svelte:boundary>
	<DraggableRenderer {...props} />
	{#snippet failed(error)}<p data-testid="failed">{error.message}</p>{/snippet}
</svelte:boundary>

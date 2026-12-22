<script>
	// An ordinary Svelte component. It keeps its state through drags.
	let { name } = $props();
	let count = $state(0);
</script>

<div>
	{name}
	<button onpointerdown={(e) => e.stopPropagation()} onclick={() => count++}>
		{count}
	</button>
</div>

<style>
	div {
		height: 100%;
		display: grid;
		place-content: center;
		font: 14px sans-serif;
	}
</style>

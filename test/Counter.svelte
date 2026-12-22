<script>
	// Local state and a control, inside a foreignObject.
	import { onMount } from "svelte";
	let { name, value = 0, children, onlog = () => {} } = $props();
	let count = $state(0);
	onMount(() => {
		onlog("mount");
		return () => onlog("destroy");
	});
</script>

<div data-testid={`card-${name}`}>
	{name} {value}
	<button
		data-testid={`button-${name}`}
		onpointerdown={(e) => e.stopPropagation()}
		onclick={() => count++}>{count}</button
	>
	{@render children?.()}
</div>

<script>
	import DraggableRenderer from "../src/DraggableRenderer.svelte";
	let { initial, draggable, accept = () => true, onState } = $props();
	let state = $state(initial);
	$effect(() => onState?.($state.snapshot(state)));
	export function set(next) {
		Object.assign(state, next);
	}
</script>

<DraggableRenderer
	{draggable}
	bind:state={() => state, (next) => accept(next) && (state = next)}
	width={300}
	height={100}
/>

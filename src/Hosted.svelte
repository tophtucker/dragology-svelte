<script>
	// A component from a draggable's tree, mounted by ComponentHost.
	import Node from "./Node.svelte";
	import { componentProps } from "./internal.js";

	let { slot, html } = $props();

	const Component = $derived(slot.element.type);
	const props = $derived(componentProps(slot.element));
	const contents = $derived(slot.element.props.children);
</script>

{#if contents === undefined || typeof contents === "function"}
	<Component {...props} {...contents ? { children: contents } : {}} />
{:else}
	<Component {...props}>
		<Node node={contents} {html} />
	</Component>
{/if}

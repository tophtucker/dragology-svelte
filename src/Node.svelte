<script>
	// Draws what a draggable returned: an element, text, or an array.
	import Node from "./Node.svelte";
	import {
		Children,
		Fragment,
		componentProps,
		getPath,
		isComponentElement,
		isValidSvgx,
		toAttributes,
	} from "./internal.js";

	/** `host` is missing when there's nowhere to keep components. */
	let { node, html = false, host = undefined } = $props();

	const path = $derived(isValidSvgx(node) ? getPath(node) : undefined);
	const namespace = $derived(
		html ? "http://www.w3.org/1999/xhtml" : "http://www.w3.org/2000/svg",
	);
</script>

{#snippet list(children, html)}
	{#each Children.toArray(children) as child, i (child.key ?? i)}
		<Node node={child} {html} {host} />
	{/each}
{/snippet}

{#if !isValidSvgx(node)}
	{#if typeof node === "object"}{@render list(node, html)}{:else}{node}{/if}
{:else if node.type === Fragment}
	{@render list(node.props.children, html)}
{:else if isComponentElement(node)}
	{#if host && path !== undefined}
		<!-- Filled in by the host. Empty when server-rendered. -->
		{#if html}
			<div style="display: contents" {@attach host.placeholder(path, true)}></div>
		{:else}
			<svelte:element
				this={"g"}
				xmlns={namespace}
				{@attach host.placeholder(path, false)}
			/>
		{/if}
	{:else}
		<!-- In defs or dragologyOpaque, where nothing has a path -->
		<node.type {...componentProps(node)} />
	{/if}
{:else}
	<svelte:element this={node.type} xmlns={namespace} {...toAttributes(node.props)}>
		{@render list(node.props.children, html || node.type === "foreignObject")}
	</svelte:element>
{/if}

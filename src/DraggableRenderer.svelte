<script>
	// The Svelte counterpart of ../dragology/src/DraggableRenderer.tsx. The state
	// machine for drags is in ./dragEngine.tsx; this feeds it
	// pointer events and animation frames, and draws what it says.
	import { getAllContexts, onDestroy, untrack } from "svelte";
	import { ComponentHost } from "./componentHost.svelte.js";
	import Node from "./Node.svelte";
	import {
		Vec2,
		advanceFrame,
		drawLayered,
		drawOverlay,
		findComponents,
		isEqual,
		makeSpringOrigin,
		renderDraggableInert,
		renderIdleMode,
		runSpring,
		toPlain,
	} from "./internal.js";

	let {
		draggable,
		state: boundState = $bindable(),
		initialState,
		width,
		height,
		onDropState,
		onDragState,
		onDragStatus,
		dragThreshold = 2,
		showDebugOverlay = false,
		showVaryVisualizer = false,
		style = "",
		...rest
	} = $props();

	const firstState = untrack(() => toPlain(initialState));
	const givenState = $derived(
		boundState === undefined ? firstState : toPlain(boundState),
	);

	/** @type {import("./dragEngine").DragStatus<any>} */
	let status = $state.raw({
		type: "idle",
		state: untrack(() => givenState),
		springOrigin: null,
	});

	// # Errors

	// An error from an event handler or animation frame is rethrown while
	// rendering, so that the nearest <svelte:boundary> catches it.
	let error = $state.raw(null);

	function catchToRenderError(fn) {
		return (...args) => {
			try {
				return fn(...args);
			} catch (e) {
				error = { thrown: e };
				throw e;
			}
		};
	}

	function rethrow() {
		if (error) throw error.thrown;
	}

	// # State in and out

	// Animate to a new state from outside. (Compared by value: what comes
	// back from `bind:state` after a drop is a copy of what we sent.) This
	// also corrects course after a drop that the owner of the state changed
	// or turned down.
	$effect.pre(() => {
		if (status.type !== "idle" || status.state === givenState) return;
		if (isEqual(status.state, givenState)) return;
		const { state, springOrigin } = status;
		const next = givenState;
		untrack(() => {
			const visual = runSpring(
				springOrigin,
				renderDraggableInert(draggable, state, null, false),
			);
			status = {
				...status,
				state: next,
				springOrigin: makeSpringOrigin(true, () => visual),
			};
		});
	});

	function commit(state) {
		boundState = state;
		onDropState?.(state);
	}

	$effect(() => {
		const current = status;
		const callback = onDragStatus;
		untrack(() => callback?.(current));
	});

	// Report the preview state as it changes. (Drops are reported by
	// onpointerup.)
	let lastDragState;
	$effect(() => {
		const dropState =
			status.type === "dragging" ? status.result.dropState : undefined;
		if (dropState !== undefined && dropState !== lastDragState) {
			untrack(() => onDragState?.(dropState));
		}
		lastDragState = dropState;
	});

	// # Pointer

	let svgElement = $state.raw();
	let pointer;
	// A drag that ends on the element it started on would also fire a click
	// there, so the click that follows a drop is swallowed.
	let suppressClick = false;

	function setPointerFromEvent(e) {
		const rect = svgElement.getBoundingClientRect();
		const layoutWidth = svgElement.width.baseVal.value;
		const scale = layoutWidth !== 0 ? rect.width / layoutWidth : 1;
		pointer = Vec2(
			(e.clientX - rect.left) / scale,
			(e.clientY - rect.top) / scale,
		);
		return pointer;
	}

	const onpointermove = catchToRenderError((e) => {
		if (status.type === "dragging") {
			setPointerFromEvent(e);
		} else if (status.pendingDrag) {
			const { startClientPos, threshold, status: dragging } = status.pendingDrag;
			const moved = Vec2(e.clientX, e.clientY).sub(startClientPos);
			if (moved.len2() > threshold * threshold) {
				setPointerFromEvent(e);
				status = dragging;
			}
		}
	});

	const onpointerup = catchToRenderError((e) => {
		if (status.type === "idle") {
			// Released before the threshold: a click, not a drag.
			if (status.pendingDrag) status = { ...status, pendingDrag: undefined };
			return;
		}
		suppressClick = true;
		const { behavior, springOrigin } = status;
		const result = behavior({ pointer: setPointerFromEvent(e) });
		const { dropState } = result;
		status = {
			type: "idle",
			state: dropState,
			springOrigin: makeSpringOrigin(result.dropTransition, () =>
				runSpring(springOrigin, result.preview()),
			),
		};
		commit(dropState);
		onDragState?.(dropState);
	});

	// The browser took over the gesture, e.g. to scroll. Go back to the start.
	const onpointercancel = catchToRenderError(() => {
		if (status.type === "idle") {
			if (status.pendingDrag) status = { ...status, pendingDrag: undefined };
			return;
		}
		const { startState, springOrigin, result } = status;
		status = {
			type: "idle",
			state: startState,
			springOrigin: makeSpringOrigin(true, () =>
				runSpring(springOrigin, result.preview()),
			),
		};
	});

	const isDragging = $derived(status.type === "dragging");

	$effect(() => {
		if (!isDragging) return;
		const { style } = document.body;
		const cursor = style.cursor;
		style.cursor = "grabbing";
		return () => {
			style.cursor = cursor;
		};
	});

	// # Animation

	const isAnimating = $derived(
		!error && (isDragging || status.springOrigin !== null),
	);

	$effect(() => {
		if (!isAnimating) return;
		const step = catchToRenderError(() => {
			const next = advanceFrame(status, pointer, performance.now());
			if (next) status = next;
			request = requestAnimationFrame(step);
		});
		let request = requestAnimationFrame(step);
		return () => cancelAnimationFrame(request);
	});

	// # Drawing

	const renderContext = $derived({
		draggable,
		catchToRenderError,
		setPointerFromEvent,
		setStatus: (next) => {
			status = next;
		},
		onDropState: commit,
		dragThreshold,
		showVaryVisualizer,
		showDebugOverlay,
	});

	const drawing = $derived(
		status.type === "idle"
			? renderIdleMode(status, renderContext)
			: runSpring(status.springOrigin, status.result.preview()),
	);

	const host = new ComponentHost(getAllContexts());
	$effect(() => host.update(findComponents(drawing), isDragging));
	onDestroy(() => host.destroy());
</script>

<svelte:document {onpointermove} {onpointerup} {onpointercancel} />

{rethrow()}
<!-- svelte-ignore a11y_no_static_element_interactions -->
<svg
	xmlns="http://www.w3.org/2000/svg"
	{...rest}
	bind:this={svgElement}
	{width}
	{height}
	style="overflow: visible; user-select: none; -webkit-user-select: none; touch-action: none; {style}"
	onpointerdowncapture={() => {
		suppressClick = false;
	}}
	onclickcapture={(e) => {
		if (!suppressClick) return;
		suppressClick = false;
		e.stopPropagation();
		e.preventDefault();
	}}
>
	<Node node={drawLayered(drawing)} {host} />
	{#if showDebugOverlay && status.type === "dragging"}
		<Node node={drawOverlay(status.result.op)} />
	{/if}
</svg>

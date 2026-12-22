import type {
	ComponentConstructorOptions,
	ComponentInternals,
	SvelteComponent,
} from "svelte";
import type { SVGAttributes } from "svelte/elements";
import type { Draggable, DragStatus } from "./api.js";

export * from "./api.js";

export type DraggableRendererProps<T extends object> = {
	draggable: Draggable<T>;
	/**
	 * The current state. With `bind:state`, drops and `setState` calls
	 * update your variable; when you change it, the drawing animates there.
	 */
	state?: NoInfer<T>;
	/** Where to start, if you don't need the state outside. */
	initialState?: NoInfer<T>;
	width?: number;
	height?: number;
	/** Called with the new state after a drop or a `setState` call. */
	onDropState?: (state: T) => void;
	/** Called with the preview state as it changes during a drag. */
	onDragState?: (state: T) => void;
	onDragStatus?: (status: DragStatus<T>) => void;
	/**
	 * How far (in px) the pointer moves before pressing a clickable element
	 * becomes a drag. Default: 2.
	 */
	dragThreshold?: number;
	showDebugOverlay?: boolean;
	showVaryVisualizer?: boolean;
	/** Added to the <svg>'s own inline style. */
	style?: string;
} & Omit<
	SVGAttributes<SVGSVGElement>,
	"width" | "height" | "style" | "children" | "viewBox"
>;

/** Draws a draggable, in an `<svg>`. (A Svelte component.) */
export declare const DraggableRenderer: {
	// Svelte's type checker infers `T` through this one.
	new <T extends object>(
		options: ComponentConstructorOptions<DraggableRendererProps<T>>,
	): SvelteComponent<DraggableRendererProps<T>> & { $$bindings?: "state" };
	<T extends object>(
		this: void,
		internals: ComponentInternals,
		props: DraggableRendererProps<T>,
	): {};
};

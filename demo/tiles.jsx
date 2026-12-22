/** @jsxRuntime automatic */
/** @jsxImportSource dragology-svelte */

// The same thing as in the React docs: JSX, in a file of its own.
import { translate } from "dragology-svelte";
import Tally from "./Tally.svelte";

/** Move a tile to each position, and preview the nearest. */
const orders = (order, name) =>
	order.map((_, i) => {
		const others = order.filter((other) => other !== name);
		return { order: [...others.slice(0, i), name, ...others.slice(i)] };
	});

export const tiles = ({ state, d, draggedId }) => (
	<g transform={translate(10, 10)}>
		{state.order.map((name, i) => (
			<g
				id={name}
				transform={translate(i * 90, 0)}
				dragologyZIndex={draggedId === name && "/1"}
				dragologyOnDrag={() => d.closest(orders(state.order, name)).withFloating()}
			>
				<rect width={80} height={80} rx={10} fill="#fde68a" stroke="#b45309" />
				<foreignObject width={80} height={80}>
					<Tally name={name} />
				</foreignObject>
			</g>
		))}
	</g>
);

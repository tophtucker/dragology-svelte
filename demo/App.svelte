<script>
	import { DraggableRenderer, param, inOrder, svg, translate } from "dragology-svelte";
	import { tiles } from "./tiles.jsx";

	let light = $state({ on: false });
	let color = $state("#22c55e");
	let order = $state({ order: ["ash", "birch", "cedar"] });

	// Reading `color` makes this redraw when it changes.
	const toggle = ({ state, d }) => svg`
		<g transform=${translate(10, 10)}>
			<rect width=${120} height=${60} rx=${30} fill=${state.on ? color : "#d1d5db"} />
			<circle
				id="knob"
				transform=${translate(state.on ? 90 : 30, 30)}
				r=${26}
				fill="white"
				dragologyOnDrag=${() =>
					d.between([{ on: false }, { on: true }]).withDropTransition("elastic-out")}
			/>
		</g>`;

	const slider = ({ state, d }) => svg`
		<g transform=${translate(20, 20)}>
			<line x2=${240} stroke="#999" stroke-width=${4} stroke-linecap="round" />
			<circle
				id="thumb"
				transform=${translate(state.value, 0)}
				r=${10}
				dragologyOnDrag=${() =>
					d.vary(state, param("value"), {
						constraint: (s) => inOrder([0, s.value, 240]),
					})}
			/>
		</g>`;
</script>

<h2>Toggle</h2>
<DraggableRenderer draggable={toggle} bind:state={light} width={140} height={80} />
<label><input type="checkbox" bind:checked={light.on} /> on</label>
<label><input type="color" bind:value={color} /> color</label>

<h2>Slider</h2>
<DraggableRenderer draggable={slider} initialState={{ value: 60 }} width={280} height={40} />

<h2>Tiles</h2>
<DraggableRenderer draggable={tiles} bind:state={order} width={280} height={100} />
<p id="order">{order.order.join(", ")}</p>

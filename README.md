# dragology-svelte

An unofficial port of [Dragology](https://github.com/declarative-dragging/dragology) to Svelte 5: declarative dragging for SVG. You write a function from state to SVG and say which states each element can be dragged between; the library does the rest.

```svelte
<script>
	import { DraggableRenderer, svg, translate } from "dragology-svelte";

	let light = $state({ on: false });

	const toggle = ({ state, d }) => svg`
		<g transform=${translate(10, 10)}>
			<rect width=${120} height=${60} rx=${30} fill=${state.on ? "#22c55e" : "#d1d5db"} />
			<circle
				id="knob"
				transform=${translate(state.on ? 90 : 30, 30)}
				r=${26}
				fill="white"
				dragologyOnDrag=${() => d.between([{ on: false }, { on: true }])}
			/>
		</g>`;
</script>

<DraggableRenderer draggable={toggle} bind:state={light} width={140} height={80} />
<input type="checkbox" bind:checked={light.on} />
```

Everything in [Dragology's guide](https://github.com/declarative-dragging/dragology/blob/main/docs/AGENTS.md) about drag specs, ids, layers, and operators applies as written. This page covers what's different.

## Writing a draggable

Dragology calls your function on many hypothetical states, often several per frame, and measures and blends what comes back. So it has to return SVG as data. A Svelte snippet can't do that (it draws straight to the DOM), so there are two other ways to write it:

- **`` svg`…` ``**, as above, works anywhere, including in a `.svelte` file. Values go in `${…}`, without quotes.
- **JSX**, in a `.jsx` or `.tsx` file of its own. Start the file with these lines, or set `esbuild: { jsx: "automatic", jsxImportSource: "dragology-svelte" }` in your Vite config (for TypeScript, also `"jsx": "react-jsx"` and `"jsxImportSource"` in `tsconfig.json`):

  ```jsx
  /** @jsxRuntime automatic */
  /** @jsxImportSource dragology-svelte */
  ```

Attributes can have their DOM names (`stroke-width`, `onclick`, `style="…"`) or React's (`strokeWidth`, `onClick`, `style={{…}}`). Use the same one for an attribute throughout a draggable, since they're blended by name. Event handlers get DOM events.

If your function reads other `$state`, the drawing updates when that changes.

## State

- `bind:state={s}`: drops and `setState` update `s`. When you change `s`, even by mutating it, the drawing animates there.
- `initialState={…}`: if you don't need the state outside.
- To turn down or adjust a drop, use a function binding: `bind:state={() => s, (next) => { if (ok(next)) s = next; }}`. The drawing springs back to whatever `s` is. (In React you'd do this by ignoring `onDropState`. Here that's only a notification.)

Your function always gets plain objects, not `$state` proxies, so `structuredClone(state)` is fine.

## Svelte components in a draggable

These work as React components do in the React version: `` svg`<foreignObject …><${Card} name=${name} /></foreignObject>` ``, or `<Card name={name} />` in JSX. Each is mounted once, and keeps its state while it's dragged around. They're left out of server-rendered HTML; the rest of the drawing is in it.

## Other differences

- Other attributes on `<DraggableRenderer>` (`class`, `aria-label`, …) go on the `<svg>`. Not `viewBox`: size it with `width` and `height`.
- The `<svg>` has `touch-action: none`, as in React, so on a phone you can't scroll the page by swiping on it. Pass `style="touch-action: pan-y"` to allow it, if dragging sideways is all you need.
- An error during a drag goes to the nearest `<svelte:boundary>`.
- Left out: `simulateDrag`, and `ValueViewProvider` and its relatives, which customize React debug views.

## How it's built

`dragology/` is a git submodule: upstream's repo, unmodified, at a pinned commit. This package compiles the engine from its source (the `dragology` package on npm doesn't export enough) and bundles it, so apps that install `dragology-svelte` need neither the submodule nor React.

The engine describes SVG as React elements but uses React only as a data structure, so here `react` resolves to `src/runtime`, which has just that. What's written for Svelte is the renderer: `DraggableRenderer.svelte` (pointer events, animation frames, state), `Node.svelte` (drawing), and `componentHost.svelte.js` (components).

```bash
git clone --recurse-submodules https://github.com/tophtucker/dragology-svelte.git
pnpm install
pnpm test        # this package's tests, and the engine's own against our runtime
pnpm typecheck   # also fails if the engine starts using more of React
pnpm dev         # examples
pnpm build
```

(Cloned without `--recurse-submodules`? Run `git submodule update --init`.) `react` and `react-dom` are dev dependencies only because some tests load upstream's React entry point.

### Updating Dragology

```bash
git submodule update --remote dragology
git diff --submodule=diff dragology   # what's new
```

One file needs care. `src/dragEngine.tsx` is a copy of the framework-independent part of upstream's `src/DraggableRenderer.tsx`, and `src/DraggableRenderer.svelte` follows the rest of it. If that file changed, port the change by hand; the tests may not notice if you don't:

```bash
git -C dragology diff $(git rev-parse HEAD:dragology) HEAD -- src/DraggableRenderer.tsx
```

Then run `pnpm typecheck`, `pnpm test`, and `pnpm build`, and commit the submodule along with any changes.

## License

MIT, as Dragology is. Nearly all of the hard parts are the work of the [Dragology contributors](https://github.com/declarative-dragging/dragology/graphs/contributors).

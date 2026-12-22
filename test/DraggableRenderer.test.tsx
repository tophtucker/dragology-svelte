// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Draggable } from "../src/api";
import { translate } from "../src/api";
import DraggableRenderer from "../src/DraggableRenderer.svelte";
import Bound from "./Bound.svelte";
import Boundary from "./Boundary.svelte";
import Counter from "./Counter.svelte";

// Time and frames are ours to advance.
let frames: Map<number, () => void>;
let now: number;
function tick(ms = 16) {
  now += ms;
  const callbacks = [...frames.values()];
  frames.clear();
  for (const callback of callbacks) callback();
  flushSync();
}

beforeEach(() => {
  frames = new Map();
  now = 0;
  let id = 0;
  vi.stubGlobal("requestAnimationFrame", (f: () => void) => {
    frames.set(++id, f);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  vi.spyOn(performance, "now").mockImplementation(() => now);
  // jsdom has no SVG lengths; the pointer math reads this.
  Object.defineProperty(SVGSVGElement.prototype, "width", {
    configurable: true,
    get: () => ({ baseVal: { value: 0 } }),
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const at = (x: number, y = 0) => ({ clientX: x, clientY: y });
async function drag(target: Element, from: number, to: number) {
  await fireEvent(target, pointer("pointerdown", from));
  await fireEvent(document, pointer("pointermove", to));
  tick();
}
const drop = (x: number) => fireEvent(document, pointer("pointerup", x));
const pointer = (type: string, x: number) =>
  new MouseEvent(type, { bubbles: true, cancelable: true, ...at(x) });
const transform = (id: string) =>
  document.getElementById(id)?.getAttribute("transform")?.trim();

type Toggle = { on: boolean };
const toggle: Draggable<Toggle> = ({ state, d }) => (
  <g>
    <circle
      id="knob"
      transform={translate(state.on ? 100 : 0, 0)}
      r={10}
      dragologyOnDrag={() => d.between([{ on: false }, { on: true }])}
    />
  </g>
);

it("drags between states, and animates the drop", async () => {
  const onDropState = vi.fn();
  const onDragState = vi.fn();
  render(DraggableRenderer, {
    draggable: toggle,
    initialState: { on: false },
    onDropState,
    onDragState,
  } as any);
  const knob = document.getElementById("knob")!;
  expect(knob.style.cursor).toBe("grab");

  await drag(knob, 0, 70);
  expect(transform("knob")).toMatch(/^translate\(70/);
  expect(document.body.style.cursor).toBe("grabbing");
  expect(onDragState).toHaveBeenLastCalledWith({ on: true });
  expect(onDropState).not.toHaveBeenCalled();

  await drop(70);
  expect(onDropState).toHaveBeenCalledExactlyOnceWith({ on: true });
  expect(document.body.style.cursor).toBe("");
  tick(100);
  const [, x] = transform("knob")!.match(/translate\(([\d.]+)/)!;
  expect(+x).toBeGreaterThan(70);
  expect(+x).toBeLessThan(100);
  tick(200);
  tick();
  expect(transform("knob")).toMatch(/^translate\(100/);
  // Nothing left to animate, so no frames are requested.
  expect(frames.size).toBe(0);
  // The same DOM node throughout
  expect(document.getElementById("knob")).toBe(knob);
});

it("binds state both ways, with $state proxies", async () => {
  const onState = vi.fn();
  const cloning: Draggable<Toggle> = (props) => {
    structuredClone(props.state); // throws on a proxy
    return toggle(props);
  };
  const { component } = render(Bound, {
    draggable: cloning,
    initial: { on: false },
    onState,
  });
  await drag(document.getElementById("knob")!, 0, 100);
  await drop(100);
  tick(300);
  tick();
  expect(onState).toHaveBeenLastCalledWith({ on: true });
  expect(transform("knob")).toMatch(/^translate\(100/);

  // A mutation outside animates in.
  (component as any).set({ on: false });
  flushSync();
  tick(100);
  expect(transform("knob")).not.toMatch(/^translate\((0|100)[,)]/);
  tick(200);
  tick();
  expect(transform("knob")).toMatch(/^translate\(0/);
});

it("springs back when the owner of the state turns a drop down", async () => {
  render(Bound, {
    draggable: toggle,
    initial: { on: false },
    accept: () => false,
  });
  await drag(document.getElementById("knob")!, 0, 100);
  await drop(100);
  tick(300);
  tick();
  expect(transform("knob")).toMatch(/^translate\(0/);
});

it("goes back to the start when the browser cancels the pointer", async () => {
  const onDropState = vi.fn();
  render(DraggableRenderer, {
    draggable: toggle,
    initialState: { on: false },
    onDropState,
  } as any);
  await drag(document.getElementById("knob")!, 0, 100);
  await fireEvent(document, pointer("pointercancel", 100));
  tick(300);
  tick();
  expect(transform("knob")).toMatch(/^translate\(0/);
  expect(document.body.style.cursor).toBe("");
  expect(onDropState).not.toHaveBeenCalled();
});

it("tells clicks from drags", async () => {
  const onclick = vi.fn();
  const draggable: Draggable<Toggle> = ({ state, d }) => (
    <g>
      <rect
        id="r"
        transform={translate(state.on ? 100 : 0, 0)}
        onclick={onclick}
        dragologyOnDrag={() => d.between([{ on: false }, { on: true }])}
      />
    </g>
  );
  render(DraggableRenderer, { draggable, initialState: { on: false } } as any);
  const r = document.getElementById("r")!;

  await fireEvent(r, pointer("pointerdown", 0));
  await fireEvent(document, pointer("pointermove", 1));
  await drop(1);
  await fireEvent(r, pointer("click", 1));
  expect(onclick).toHaveBeenCalledTimes(1);

  await drag(r, 0, 50);
  await drop(50);
  await fireEvent(r, pointer("click", 50));
  expect(onclick).toHaveBeenCalledTimes(1);
});

it("setState from a handler animates and reports the new state", async () => {
  const onDropState = vi.fn();
  const draggable: Draggable<{ n: number }> = ({ state, setState }) => (
    <g>
      <text id="t" onClick={() => setState((s) => ({ n: s.n + 1 }))}>
        {state.n}
      </text>
    </g>
  );
  render(DraggableRenderer, {
    draggable,
    initialState: { n: 1 },
    onDropState,
  } as any);
  await fireEvent.click(document.getElementById("t")!);
  expect(document.getElementById("t")!.textContent).toBe("2");
  expect(onDropState).toHaveBeenCalledWith({ n: 2 });
});

it("keeps components mounted, with their state, through a reorder", async () => {
  const log: string[] = [];
  type S = { order: string[] };
  const C = Counter as any;
  const draggable: Draggable<S> = ({ state, d }) => (
    <g>
      {state.order.map((name, i) => (
        <g
          id={`item-${name}`}
          transform={translate(i * 100, 0)}
          dragologyOnDrag={() =>
            d
              .closest([{ order: ["a", "b"] }, { order: ["b", "a"] }])
              .withFloating()
          }
        >
          <foreignObject width={90} height={50}>
            <C name={name} value={i} onlog={(m: string) => log.push(m + name)}>
              <em>inside</em>
            </C>
          </foreignObject>
        </g>
      ))}
    </g>
  );
  const { getByTestId, unmount } = render(DraggableRenderer, {
    draggable,
    initialState: { order: ["a", "b"] },
  } as any);
  flushSync();
  const button = getByTestId("button-a");
  // Drawn where it belongs, as HTML
  expect(button.closest("g[id]")!.id).toBe("item-a");
  expect(
    document.querySelector("#item-a > *")!.contains(getByTestId("card-a")),
  ).toBe(true);
  expect(getByTestId("card-a")).toBeInstanceOf(HTMLElement);
  expect(getByTestId("card-a").querySelector("em")).toBeInstanceOf(HTMLElement);

  // A control that stops propagation works, and doesn't start a drag.
  await fireEvent(button, pointer("pointerdown", 0));
  expect(document.body.style.cursor).toBe("");
  await fireEvent.click(button);
  expect(button.textContent).toBe("1");

  // Elsewhere in the component, it does.
  await drag(getByTestId("card-a"), 0, 100);
  expect(document.body.style.cursor).toBe("grabbing");
  expect(getByTestId("button-a").textContent).toBe("1");
  await drop(100);
  tick(300);
  tick();
  expect(transform("item-a")).toMatch(/^translate\(100/);
  expect(getByTestId("card-a").textContent).toMatch(/a 1/); // new props
  expect(getByTestId("button-a")).toBe(button);
  expect(button.textContent).toBe("1");
  expect(log).toEqual(["mounta", "mountb"]);

  unmount();
  expect(log.slice(2).sort()).toEqual(["destroya", "destroyb"]);
});

it("draws the debug overlay", async () => {
  render(DraggableRenderer, {
    draggable: ({ state, d }: any) => (
      <g>
        <circle
          id="knob"
          transform={translate(state.on ? 100 : 0, 0)}
          dragologyOnDrag={() => d.closest([{ on: false }, { on: true }])}
        />
      </g>
    ),
    initialState: { on: false },
    showDebugOverlay: true,
  } as any);
  await drag(document.getElementById("knob")!, 0, 30);
  const labels = [...document.querySelectorAll("text")].map(
    (t) => t.textContent,
  );
  expect(labels).toEqual(["30px", "70px"]);
});

it("sends errors in drags to the nearest boundary", async () => {
  const draggable: Draggable<Toggle> = ({ d }) => (
    <g>
      <rect
        id="r"
        dragologyOnDrag={() =>
          d.custom(() => {
            throw new Error("oops");
          })
        }
      />
    </g>
  );
  const uncaught = vi.fn((e: ErrorEvent) => e.preventDefault());
  window.addEventListener("error", uncaught);
  const { getByTestId } = render(Boundary, {
    draggable,
    initialState: { on: false },
  });
  await fireEvent(document.getElementById("r")!, pointer("pointerdown", 0));
  flushSync();
  window.removeEventListener("error", uncaught);
  expect(getByTestId("failed").textContent).toBe("oops");
});

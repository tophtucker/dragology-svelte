import { createElement } from "react";
import { expect, it } from "vitest";
import { svg } from "../src/api";
import { toAttributes } from "../src/attributes";
import { toPlain } from "../src/internal";
import { Vec2 } from "../dragology/src/math/vec2";

it("accepts DOM spellings of the props the engine reads", () => {
  const f = () => {};
  const element = createElement("circle", {
    onclick: f,
    ondblclick: f,
    onpointerdown: f,
    "pointer-events": "none",
    "stroke-width": 2,
    style: "font-size: 12px; background: url(data:a;b); --x: 1",
  });
  expect(element.props).toEqual({
    onClick: f,
    onDoubleClick: f,
    onPointerDown: f,
    pointerEvents: "none",
    "stroke-width": 2,
    style: { fontSize: "12px", background: "url(data:a;b)", "--x": "1" },
  });
});

it("turns props into DOM attributes", () => {
  const f = () => {};
  expect(
    toAttributes({
      strokeWidth: 2,
      "stroke-linecap": "round",
      viewBox: "0 0 1 1",
      className: "a",
      onDoubleClick: f,
      onPointerDown: f,
      hidden: false,
      fill: undefined,
      "aria-hidden": false,
      style: { fontSize: 12, opacity: 0.5, WebkitFilter: "none", "--x": 1 },
      children: "x",
    }),
  ).toEqual({
    "stroke-width": 2,
    "stroke-linecap": "round",
    viewBox: "0 0 1 1",
    class: "a",
    ondblclick: f,
    onpointerdown: f,
    "aria-hidden": "false",
    style: "font-size: 12px; opacity: 0.5; -webkit-filter: none; --x: 1;",
  });
});

it("svg`…` makes the same elements as JSX", () => {
  const r = 5;
  expect(svg`<g id="a"><circle r=${r} />${[1, 2].map((n) => svg`<text>${n}</text>`)}</g>`).toEqual(
    <g id="a">
      <circle r={r} />
      {[1, 2].map((n) => (
        <text>{n}</text>
      ))}
    </g>,
  );
});

it("toPlain copies data but keeps class instances", () => {
  const v = Vec2(1, 2);
  const state: any = { list: [{ a: 1 }], v };
  state.self = state;
  const copy = toPlain(state);
  expect(copy).not.toBe(state);
  expect(copy.list).toEqual([{ a: 1 }]);
  expect(copy.v).toBe(v);
  expect(copy.self).toBe(copy);
});

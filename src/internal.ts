// What the Svelte components need from the engine.

import { isEqual } from "lodash-es";
import { createElement, expandComponents, type ReactNode } from "./runtime";
import type { Operator } from "../dragology/src/op";
import { OverlayVis } from "../dragology/src/OverlayVis";
import {
  isComponentElement,
  isValidSvgx,
  shouldRecurseIntoChildren,
  type Svgx,
} from "../dragology/src/svgx";
import type { LayeredSvgx } from "../dragology/src/svgx/layers";
import { getPath } from "../dragology/src/svgx/path";

export { Children, Fragment } from "./runtime";
export {
  advanceFrame,
  makeSpringOrigin,
  renderIdleMode,
  runSpring,
} from "./dragEngine";
export { Vec2 } from "../dragology/src/math/vec2";
export { renderDraggableInert } from "../dragology/src/renderDraggable";
export { drawLayered } from "../dragology/src/svgx/layers";
export { isComponentElement, isValidSvgx } from "../dragology/src/svgx";
export { getPath } from "../dragology/src/svgx/path";
export { toAttributes } from "./attributes";
export { isEqual };

/** The debug overlay for a running op, as plain SVG. */
export function drawOverlay(op: Operator<any>): ReactNode {
  return expandComponents(createElement(OverlayVis, { op }));
}

/**
 * Copies `value`, so far as it's made of plain objects and arrays.
 *
 * State from `$state` is a tree of proxies. The engine keeps states,
 * compares them, and hands them to code that may `structuredClone` them
 * (which throws on a proxy), so it gets a plain copy. `$state.snapshot`
 * is close, but it breaks class instances, like a Vec2; Svelte doesn't
 * proxy those, so they can stay as they are.
 */
export function toPlain<T>(value: T, copies = new Map<unknown, unknown>()): T {
  if (typeof value !== "object" || value === null) return value;
  if (copies.has(value)) return copies.get(value) as T;
  if (Array.isArray(value)) {
    const copy: unknown[] = [];
    copies.set(value, copy);
    for (const item of value) copy.push(toPlain(item, copies));
    return copy as T;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return value;
  const copy: Record<string, unknown> = Object.create(proto);
  copies.set(value, copy);
  for (const key of Object.keys(value)) {
    copy[key] = toPlain((value as Record<string, unknown>)[key], copies);
  }
  return copy as T;
}

export type HostedComponent = {
  element: Svgx;
  /** Inside a foreignObject, so its container must be HTML. */
  html: boolean;
};

/** The component elements in a drawing, by path. */
export function findComponents(
  layered: LayeredSvgx,
): Map<string, HostedComponent> {
  const found = new Map<string, HostedComponent>();
  const visit = (node: unknown, html: boolean) => {
    if (Array.isArray(node)) {
      for (const child of node) visit(child, html);
    } else if (isValidSvgx(node)) {
      if (isComponentElement(node)) {
        const path = getPath(node);
        if (path !== undefined) found.set(path, { element: node, html });
      } else if (shouldRecurseIntoChildren(node)) {
        visit(node.props.children, node.type === "foreignObject");
      }
    }
  };
  for (const { element } of layered.byId.values()) visit(element, false);
  return found;
}

/** A component element's own props: all but Dragology's, and children. */
export function componentProps(element: Svgx): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(element.props).filter(
      ([key]) =>
        key !== "data-path" &&
        key !== "children" &&
        !key.startsWith("dragology"),
    ),
  );
}

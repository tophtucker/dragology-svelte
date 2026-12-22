// The public API, apart from the Svelte component. It mirrors
// ../dragology/src/lib.ts (test/api.test.ts checks), minus what's about React.

/// <reference path="./runtime/global.d.ts" />
import "../dragology/src/jsx.d";
import htm from "htm";
import { createElement } from "react";
import type { Svgx } from "../dragology/src/svgx";

/**
 * Makes an element: `h("circle", { r: 10 }, ...children)`. It's what JSX
 * and `` svg`…` `` turn into.
 */
export const h = createElement;

/**
 * Write SVG for a draggable without JSX, e.g. right in a .svelte file:
 *
 *     svg`<circle r=${10} dragologyOnDrag=${() => d.between(states)} />`
 *
 * Components go in as `` svg`<${Widget} name=${name} />` ``.
 */
export const svg = htm.bind(createElement as any) as unknown as (
  strings: TemplateStringsArray,
  ...values: unknown[]
) => Svgx;

export type { JSX } from "react";
export type { DragStatus } from "./dragEngine";
export type { Draggable, DraggableProps, SetState } from "../dragology/src/draggable";
export { and, inOrder, lessThan, moreThan, param } from "../dragology/src/DragSpec";
export type {
  DragSpec,
  DragSpecBuilder,
  DragSpecMethods,
} from "../dragology/src/DragSpec";
export type { Transition, TransitionLike } from "../dragology/src/transition";
export type { Svgx } from "../dragology/src/svgx";
export {
  draggableLine,
  path,
  rotateDeg,
  rotateRad,
  scale,
  translate,
} from "../dragology/src/svgx/helpers";
export { Vec2 } from "../dragology/src/math/vec2";
export type { Vec2able } from "../dragology/src/math/vec2";
export { amb, fail, produceAmb, require, runAmb } from "../dragology/src/amb";
export type { PathIn } from "../dragology/src/paths";
export type { Many } from "../dragology/src/utils/flexible-types";

// Writing your own operators and modifiers
export {
  dragSpecToBehavior,
  getElementPosition,
  getElementPositionCheap,
  renderStateReadOnly,
} from "../dragology/src/DragBehavior";
export type {
  DragBehavior,
  DragFrame,
  DragInitContext,
  DragResult,
} from "../dragology/src/DragBehavior";
export { modifier, operator, resolveDragSpecLike } from "../dragology/src/DragSpec";
export type { DragSpecData, DragSpecLike } from "../dragology/src/DragSpec";
export { Modifier, Operator } from "../dragology/src/op";
export type {
  Child,
  OpOverlayVisProps,
  OpResult,
  OpTreeViewProps,
} from "../dragology/src/op";
export type { LayeredSvgx } from "../dragology/src/svgx/layers";
export {
  Box,
  OutputThumbnail,
  Slot,
  StateThumbnails,
} from "../dragology/src/DragSpecTreeView";
export type { RenderedState } from "../dragology/src/DragSpecTreeView";
export { DistanceLine, OverlayVis } from "../dragology/src/OverlayVis";

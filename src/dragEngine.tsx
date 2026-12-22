import * as _ from "lodash-es";
import React, { SetStateAction } from "react";
import {
  DragBehavior,
  DragFrame,
  DragInitContext,
  DragResult,
  dragSpecToBehavior,
} from "../dragology/src/DragBehavior";
import { DragSpec } from "../dragology/src/DragSpec";
import {
  Draggable,
  getOnDragCallbackOnElement,
  makeDraggableProps,
} from "../dragology/src/draggable";
import { Vec2 } from "../dragology/src/math/vec2";
import {
  renderDraggableInert,
  renderDraggableInertUnlayered,
} from "../dragology/src/renderDraggable";
import { Svgx, findElement, updatePropsDownTree } from "../dragology/src/svgx";
import { LayeredSvgx, layerSvg } from "../dragology/src/svgx/layers";
import { lerpLayered, lerpSvgx } from "../dragology/src/svgx/lerp";
import { assignPaths, findByPath, getPath } from "../dragology/src/svgx/path";
import { combineTransforms, globalToLocal } from "../dragology/src/svgx/transform";
import {
  Transition,
  TransitionLike,
  applyEasing,
  resolveTransitionLike,
} from "../dragology/src/transition";
import { assert } from "../dragology/src/utils/assert";
import { pipe } from "../dragology/src/utils/pipe";

// The state machine for drags: what a drag's status is, how it advances,
// and what to draw for it.
//
// This is a COPY. Upstream has it inside dragology/src/DraggableRenderer.tsx,
// mixed with the React renderer, so it can't be imported. When you update the
// submodule, port any changes to that file (see "Updating Dragology" in the
// README). Kept in upstream's style and order to make that easy.

// # Engine state machine

type SpringOrigin = {
  layered: LayeredSvgx;
  time: number;
  transition: Transition;
};

export function makeSpringOrigin(
  transitionLike: TransitionLike,
  /**
   * We provide this lazily cuz if the transition says "no
   * transition" then we can skip it.
   */
  layeredLazy: () => LayeredSvgx,
): SpringOrigin | null {
  const transition = resolveTransitionLike(transitionLike);
  if (transition === false) return null;
  return {
    layered: layeredLazy(),
    time: performance.now(),
    transition,
  };
}

/**
 * Tracks a pointer-down that hasn't yet exceeded the movement
 * threshold to become a full drag.
 */
export type PendingDrag<T extends object> = {
  startClientPos: Vec2;
  threshold: number;
  status: DragStatusDragging<T>;
};

/*
A bit of terminology about the lifetimes of drags:

- A "drag" is the user-facing pointer-down/pointer-move/pointer-up
  thing we all know and love.

- A "drag span" is the portion of a drag running under a fixed drag
  behavior. A drag can consist of multiple drag spans due to
  chaining: When we chain, we move into a new state and re-initialize
  the drag from that new state, starting a new, chained span.

  A drag span is initialized in a few steps:

  - Get ahold of a OnDragCallback – extract from rendered SVGX or use
    a saved one.
  - Evaluate the OnDragCallback to get a DragSpec.
  - Turn the DragSpec into a DragBehavior using dragSpecToBehavior,
    providing some DragInitContext.

*/

export type DragStatus<T extends object> = {
  springOrigin: SpringOrigin | null;
} & (
  | { type: "idle"; state: T; pendingDrag?: PendingDrag<T> }
  | {
      type: "dragging";
      startState: T; // TODO: this is of suspect utility
      behavior: DragBehavior<T>;
      behaviorCtx: DragInitContext<T>;
      result: DragResult<T>;
      /**
       * We save the drag spec so we can generate fresh behaviors for
       * the drop-zone visualization. It's named in a scary way to
       * remind you that it's a niche use case.
       */
      specForDropZoneVis: DragSpec<T>;
    }
);
export type DragStatusDragging<T extends object> = DragStatus<T> & {
  type: "dragging";
};

// # Helpers

/**
 * Blends a target render with a spring's startLayered.
 * The target is used as the base (first arg to lerpLayered) so its
 * non-interpolatable props (like event handlers) are preserved.
 * Layers with dragologyTransition={false} are never sprung — they
 * always show the target's version so they track the cursor. Layers
 * with dragologyTransition={{ anchor }} are sprung around their
 * anchor: they change shape but stay where the target puts them.
 */
export function runSpring(
  springOrigin: SpringOrigin | null,
  target: LayeredSvgx,
): LayeredSvgx {
  if (!springOrigin) return target;
  const elapsed = performance.now() - springOrigin.time;
  const t = applyEasing(springOrigin.transition, elapsed);
  // What can't be blended comes from the target.
  const lerped = lerpLayered(target, springOrigin.layered, 1 - t, "a");
  // Replace non-transitioning layers with the target's version so they
  // track the cursor without spring lag.
  for (const [key, layer] of target.byId.entries()) {
    const transition = layer.element.props.dragologyTransition;
    if (transition === false) {
      lerped.byId.set(key, layer);
    } else if (typeof transition === "object") {
      const from = springOrigin.layered.byId.get(key);
      const fromTransition = from?.element.props.dragologyTransition;
      if (!from || typeof fromTransition !== "object") {
        lerped.byId.set(key, layer);
        continue;
      }
      const shift = Vec2(transition.anchor).sub(fromTransition.anchor);
      const fromShifted = React.cloneElement(from.element, {
        transform: combineTransforms(
          `translate(${shift.x}, ${shift.y})`,
          from.element.props.transform ?? "",
        ),
      });
      lerped.byId.set(key, {
        ...layer,
        element: lerpSvgx(layer.element, fromShifted, 1 - t, "a"),
      });
    }
  }
  return lerped;
}

export function advanceFrame<T extends object>(
  status: DragStatus<T>,
  pointer: Vec2 | undefined,
  now: number,
): DragStatus<T> | null {
  if (status.type === "dragging") {
    if (!pointer) return null;
    const frame: DragFrame = { pointer };
    const result = status.behavior(frame);

    // Handle chaining: restart drag from new state
    const chained = resolveChainNows(status, frame, result);
    if (chained !== status) return chained;

    let springOrigin = status.springOrigin;

    // Detect activePath change → start new spring from current display
    if (result.activePath !== status.result.activePath) {
      springOrigin = makeSpringOrigin(result.activePathTransition, () =>
        runSpring(springOrigin, status.result.preview()),
      );
    }

    // Clear expired spring
    if (
      springOrigin &&
      now - springOrigin.time >= springOrigin.transition?.duration!
    ) {
      springOrigin = null;
    }

    return { ...status, result, springOrigin };
  }

  if (status.type === "idle" && status.springOrigin) {
    if (
      now - status.springOrigin.time >=
      status.springOrigin.transition.duration
    ) {
      return { ...status, springOrigin: null };
    }
    // Force re-render so spring progress advances
    return { ...status };
  }

  return null;
}

/**
 * If a drag result has chainNow set (e.g. from switchToStateAndFollow),
 * process it immediately: find the new element, set up a new drag from it,
 * and return the new drag state. Returns the original status if no chaining needed.
 */
function resolveChainNows<T extends object>(
  status: DragStatusDragging<T>,
  frame: DragFrame,
  result: DragResult<T>,
): DragStatusDragging<T> {
  if (!result.chainNow || _.isEqual(result.dropState, status.startState))
    return status;

  const newState = result.dropState;
  const newDraggedId =
    result.chainNow.draggedId ?? status.behaviorCtx.draggedId;
  const content = renderDraggableInertUnlayered(
    status.behaviorCtx.draggable,
    newState,
    newDraggedId,
    true,
  );
  const found = newDraggedId
    ? findElement(content, (el) => el.props.id === newDraggedId)
    : findByPath(status.behaviorCtx.draggedPath, content);

  assert(
    !!found,
    `Chained drag must have a valid dragged element; couldn't find element with id ${newDraggedId}`,
  );

  const newDragSpec =
    result.chainNow.followSpec ??
    getOnDragCallbackOnElement<T>(found.element)?.();
  if (!newDragSpec) return status;

  // We construct a spring origin to emulate what was rendered here
  // before. That means: no references to the new `result`!
  const chainTransition = result.chainNow.transition;
  const newSpringOrigin = makeSpringOrigin(chainTransition, () =>
    runSpring(status.springOrigin, status.result.preview()),
  );

  const newDraggedPath = getPath(found.element);
  assert(!!newDraggedPath, "Chained element must have a path");

  const anchorPos = status.behaviorCtx.anchorPos;

  return initDrag(
    newDragSpec,
    {
      ...status.behaviorCtx,
      draggedPath: newDraggedPath,
      draggedId: newDraggedId,
      anchorPos,
      startState: newState,
    },
    newState,
    frame,
    newSpringOrigin,
  );
}

export function initDrag<T extends object>(
  spec: DragSpec<T>,
  behaviorCtx: DragInitContext<T>,
  state: T,
  frame: DragFrame,
  springOrigin: SpringOrigin | null,
): DragStatusDragging<T> {
  const behavior = dragSpecToBehavior(spec, behaviorCtx);
  const result = behavior(frame);

  const status: DragStatusDragging<T> = {
    type: "dragging",
    startState: state,
    behavior,
    specForDropZoneVis: spec,
    behaviorCtx,
    result,
    springOrigin,
  };

  // This code used to check for chaining, via:
  //
  // return resolveChainNows(status, frame, result);
  //
  // That was (maybe?) important because `switchToStateAndFollow`
  // used chaining, and we wanted the switch to occur without delay.
  // But now switchToStateAndFollow does its own thing. And we want
  // to support "chain on every frame" for things like
  // chain-of-links, which suggests that you only chain once per
  // frame. So:

  return status;
}

// # Render context

/** A pointer event, whether the DOM's or a framework's wrapper of one. */
export type ClientPoint = { clientX: number; clientY: number };

export type RenderContext<T extends object> = {
  draggable: Draggable<T>;
  /** Wrap a callback so that errors it throws reach the host framework. */
  catchToRenderError: <TArgs extends any[], TReturn>(
    fn: (...args: TArgs) => TReturn,
  ) => (...args: TArgs) => TReturn;
  setPointerFromEvent: (e: ClientPoint) => Vec2;
  setStatus: (ds: DragStatus<T>) => void;
  onDropState?: (state: T) => void;
  dragThreshold: number;
  showVaryVisualizer: boolean;
  showDebugOverlay: boolean;
};

/**
 * Checks whether the element at `targetPath` or any of its ancestors
 * in the JSX tree has an onClick or onDoubleClick handler.
 */
function ancestorOrSelfHasClickHandler(
  root: Svgx,
  targetPath: string,
): boolean {
  const found = findByPath(targetPath, root);
  if (!found) return false;
  return [...found.ancestors, found.element].some(
    (el) => el.props.onClick || el.props.onDoubleClick,
  );
}

function postProcessForInteraction<T extends object>(
  content: Svgx,
  state: T,
  ctx: RenderContext<T>,
): LayeredSvgx {
  const withPaths = assignPaths(content);
  return pipe(
    withPaths,
    (el) =>
      updatePropsDownTree(el, (el) => {
        const onDragCallback = getOnDragCallbackOnElement<T>(el);
        if (!onDragCallback) return;
        assert(
          !el.props.onPointerDown,
          "Elements with dragology cannot have onPointerDown (it is overwritten)",
        );
        return {
          // put cursor first, so it's overriden by author-defined cursor
          style: { cursor: "grab", ...(el.props.style || {}) },
          onPointerDown: ctx.catchToRenderError((e: React.PointerEvent) => {
            e.stopPropagation();
            const pointer = ctx.setPointerFromEvent(e);

            const dragSpec: DragSpec<T> = onDragCallback();
            const draggedId = el.props.id ?? null;
            const draggedPath = getPath(el);
            assert(!!draggedPath, "Dragged element must have a path");

            // TODO: could instead provide the accumulatedTransform
            // via updatePropsDownTree?
            const found = findByPath(draggedPath, withPaths);
            assert(!!found, "Dragged element must be findable by path");
            const anchorPos = globalToLocal(
              found.accumulatedTransform,
              pointer,
            );

            const behaviorCtx: DragInitContext<T> = {
              draggable: ctx.draggable,
              draggedPath,
              draggedId,
              anchorPos,
              startState: state,
              debug: { varyVisualizer: ctx.showVaryVisualizer },
            };

            const frame: DragFrame = { pointer };
            const draggingStatus = initDrag(
              dragSpec,
              behaviorCtx,
              state,
              frame,
              null,
            );

            const hasClickHandler = ancestorOrSelfHasClickHandler(
              withPaths,
              draggedPath,
            );

            if (ctx.dragThreshold <= 0 || !hasClickHandler) {
              ctx.setStatus(draggingStatus);
            } else {
              // Stay idle with pending — DOM is preserved, clicks still work.
              ctx.setStatus({
                type: "idle",
                state,
                springOrigin: null,
                pendingDrag: {
                  startClientPos: Vec2(e.clientX, e.clientY),
                  threshold: ctx.dragThreshold,
                  status: draggingStatus,
                },
              });
            }
          }),
        };
      }),
    layerSvg,
  );
}

// # Render modes

export function renderIdleMode<T extends object>(
  status: DragStatus<T> & { type: "idle" },
  ctx: RenderContext<T>,
): LayeredSvgx {
  const content = ctx.draggable(
    makeDraggableProps({
      state: status.state,
      draggedId: null,
      setState: ctx.catchToRenderError(
        (
          newState: SetStateAction<T>,
          { transition }: { transition?: TransitionLike } = {},
        ) => {
          const resolved =
            typeof newState === "function"
              ? (newState as (prev: T) => T)(status.state)
              : newState;
          const newStatus: DragStatus<T> = {
            type: "idle",
            state: resolved,
            springOrigin: makeSpringOrigin(transition, () =>
              renderDraggableInert(ctx.draggable, status.state, null, false),
            ),
          };
          ctx.setStatus(newStatus);
          ctx.onDropState?.(resolved);
        },
      ),
      isTracking: false,
    }),
  );

  const layered = postProcessForInteraction(content, status.state, ctx);
  return runSpring(status.springOrigin, layered);
}

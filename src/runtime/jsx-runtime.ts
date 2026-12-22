// What JSX compiles to, given `jsxImportSource: "dragology-svelte"`.

import { createElement, type ElementType, Fragment, type JSX } from "./index";

export { Fragment, type JSX };

export function jsx(
  type: ElementType,
  props: Record<string, unknown>,
  key?: string,
): JSX.Element {
  return createElement(type, key === undefined ? props : { ...props, key });
}

export { jsx as jsxDEV, jsx as jsxs };

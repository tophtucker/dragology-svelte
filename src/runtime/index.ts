// The engine in dragology/src describes SVG as React elements, but it only
// uses React as a data structure: it makes elements, clones them, and
// walks them. This module is that data structure without React. The
// build, the tests, and tsconfig.json all resolve "react" to it, so the
// engine compiles against it unchanged, and any use of React it doesn't
// cover is a type error.

import type { Component as SvelteComponent } from "svelte";
import type { SVGAttributes as SvelteSVGAttributes } from "svelte/elements";

// # Elements

const ELEMENT = Symbol.for("dragology.element");

/** Typed as a component, so that TypeScript accepts it in JSX. */
export const Fragment = Symbol.for("dragology.fragment") as unknown as (props: {
  children?: ReactNode;
  key?: Key;
}) => ReactNode;

type Key = string | number | null;

export type ElementType =
  | string
  | ((...args: any[]) => any)
  | SvelteComponent<any>;

export interface ReactElement<P = any> {
  type: ElementType;
  props: P;
  key: string | null;
}

export type ReactNode =
  | ReactElement
  | string
  | number
  | bigint
  | boolean
  | null
  | undefined
  | Iterable<ReactNode>;

export type ComponentType<P = {}> = (props: P) => ReactNode;
export type SetStateAction<S> = S | ((prevState: S) => S);

function makeElement(type: ElementType, props: any, key: string | null) {
  return { $$typeof: ELEMENT, type, props, key } as ReactElement;
}

export function isValidElement<P>(value: unknown): value is ReactElement<P> {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as any).$$typeof === ELEMENT
  );
}

function withChildren(props: any, children: unknown[]) {
  if (children.length === 1) props.children = children[0];
  else if (children.length > 1) props.children = children;
}

export function createElement(
  type: ElementType,
  config?: Record<string, any> | null,
  ...children: ReactNode[]
): ReactElement<any> {
  const { key, ...props } = config ?? {};
  withChildren(props, children);
  return makeElement(
    type,
    typeof type === "string" ? normalizeProps(props) : props,
    key === undefined || key === null ? null : String(key),
  );
}

export function cloneElement<P>(
  element: ReactElement<P>,
  config?: (Partial<P> & { key?: Key }) | null,
  ...children: ReactNode[]
): ReactElement<P> {
  const { key, ...overrides } = (config ?? {}) as Record<string, any>;
  const props = { ...element.props, ...overrides };
  withChildren(props, children);
  return makeElement(
    element.type,
    props,
    key === undefined ? element.key : String(key),
  );
}

export const Children = {
  /**
   * Flattens nested arrays, drops nullish and boolean children, and
   * gives every element a key that's unique among its siblings.
   */
  toArray(children: ReactNode): Exclude<ReactNode, boolean | null | undefined>[] {
    const out: any[] = [];
    const visit = (node: any, path: string) => {
      if (node === null || node === undefined || typeof node === "boolean") {
        return;
      }
      if (Array.isArray(node)) {
        node.forEach((child, i) => visit(child, path ? `${path}:${i}` : `.${i}`));
      } else if (isValidElement(node)) {
        const parent = path.includes(":")
          ? path.slice(0, path.lastIndexOf(":") + 1)
          : ".";
        const key = node.key === null ? path || ".0" : `${parent}$${node.key}`;
        out.push(makeElement(node.type, node.props, key));
      } else {
        out.push(node);
      }
    };
    visit(children, "");
    return out;
  },
};

// # Svelte spellings

// The engine reads a few props by their React names. Authors writing
// for Svelte can use the DOM's names, which become those here, as the
// element is made. (Other attributes pass through as written; see
// ../attributes.ts.)

const EVENT_PROPS: Record<string, string> = {
  ondblclick: "onDoubleClick",
  onpointerdown: "onPointerDown",
};

function normalizeProps(props: Record<string, any>): Record<string, any> {
  let out = props;
  const rename = (from: string, to: string, value: unknown) => {
    if (out === props) out = { ...props };
    delete out[from];
    out[to] = value;
  };
  for (const key in props) {
    if (/^on[a-z]/.test(key)) {
      rename(key, EVENT_PROPS[key] ?? "on" + key[2].toUpperCase() + key.slice(3), props[key]);
    } else if (key === "pointer-events") {
      rename(key, "pointerEvents", props[key]);
    } else if (key === "style" && typeof props.style === "string") {
      rename(key, key, parseStyle(props.style));
    }
  }
  return out;
}

/** "font-size: 12px; --x: 1" → { fontSize: "12px", "--x": "1" } */
function parseStyle(css: string): Record<string, string> {
  const style: Record<string, string> = {};
  // Split on semicolons that aren't inside parentheses, as in url(data:…;…)
  for (const declaration of css.split(/;(?![^(]*\))/)) {
    const colon = declaration.indexOf(":");
    if (colon === -1) continue;
    const name = declaration.slice(0, colon).trim();
    style[
      name.startsWith("--")
        ? name
        : name.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
    ] = declaration.slice(colon + 1).trim();
  }
  return style;
}

// # Contexts and components, for debug views

// Operators draw their debug views with function components that read
// contexts. They keep no state, so it's enough to call them.

type Context<T> = {
  current: T;
  Provider: (props: { value: T; children?: ReactNode }) => ReactNode;
};

const providers = new Map<unknown, Context<any>>();

export function createContext<T>(defaultValue: T): Context<T> {
  const Provider = ({ children }: { value: T; children?: ReactNode }) =>
    children;
  const context = { current: defaultValue, Provider };
  providers.set(Provider, context);
  return context;
}

export function useContext<T>(context: Context<T>): T {
  return context.current;
}

/** Call the function components in a debug view, leaving plain SVG. */
export function expandComponents(node: ReactNode): ReactNode {
  if (Array.isArray(node)) return node.map(expandComponents);
  if (!isValidElement<any>(node)) return node;
  const { type, props } = node;
  if (typeof type !== "function") {
    if (props.children === undefined) return node;
    return cloneElement(node, { children: expandComponents(props.children) });
  }
  // One from the author's draggable, inside a preview. It's Svelte's.
  if (props["data-path"] !== undefined) return null;
  const context = providers.get(type);
  if (!context) return expandComponents((type as ComponentType<any>)(props));
  const outer = context.current;
  context.current = props.value;
  try {
    return expandComponents(props.children);
  } finally {
    context.current = outer;
  }
}

// # Unused at runtime

// Engine modules that Svelte needs only part of (ErrorBoundary.tsx, for
// ErrorWithJSX; utils/index.ts) also define React components that use
// these. Nothing here calls them.

export type ErrorInfo = { componentStack?: string | null };

export class Component<P = {}, S = {}> {
  props!: P;
  state!: S;
  setState(_state: Partial<S>): void {}
}

export function createRef<T>(): { current: T | null } {
  return { current: null };
}

export function memo<C>(component: C): C {
  return component;
}

// # Prop types

// Svelte's SVG attributes, accepted under both their DOM names
// (stroke-width, onclick) and React's (strokeWidth, onClick).

type CamelCase<S> = S extends `${infer A}-${infer B}`
  ? `${A}${Capitalize<CamelCase<B>>}`
  : S;

type DomAttributes = {
  [K in keyof SvelteSVGAttributes<SVGElement> as K extends
    | `data-${string}`
    | `${string}:${string}`
    | "children"
    | "style"
    | "transform"
    | symbol
    | number
    ? never
    : K]?: SvelteSVGAttributes<SVGElement>[K];
};

type CamelCaseAttributes = {
  [K in keyof DomAttributes as K extends `aria-${string}`
    ? never
    : K extends `${string}-${string}`
      ? CamelCase<K>
      : never]?: DomAttributes[K];
};

type Handler<E> = ((event: E) => void) | null | undefined;

type AttributeBase = DomAttributes & CamelCaseAttributes;

export interface SVGAttributes<T> extends AttributeBase {
  // `T` is here to match React's interface, which src/jsx.d.ts merges into.
  /** @internal */ __element?: T;
  id?: string;
  className?: string;
  transform?: string;
  style?: Record<string, any>;
  children?: ReactNode;
  vectorEffect?: string;
  onClick?: Handler<MouseEvent>;
  onDoubleClick?: Handler<MouseEvent>;
  onPointerDown?: Handler<PointerEvent>;
  onPointerMove?: Handler<PointerEvent>;
  onPointerUp?: Handler<PointerEvent>;
  onPointerEnter?: Handler<PointerEvent>;
  onPointerLeave?: Handler<PointerEvent>;
}

export interface SVGProps<T> extends SVGAttributes<T> {
  key?: Key;
}

export namespace JSX {
  export type Element = ReactElement<any>;
  export type ElementType = string | ((...args: any[]) => any);
  export interface ElementChildrenAttribute {
    children: {};
  }
  // src/jsx.d.ts adds dragologyLerpProps.
  export interface IntrinsicAttributes {
    key?: Key;
  }
  // A Svelte component's props are its second parameter, not its first.
  export type LibraryManagedAttributes<C, P> =
    C extends SvelteComponent<infer Props, any, any>
      ? Omit<Props, "children"> & { children?: ReactNode }
      : P;
  export type IntrinsicElements = {
    [K in keyof SVGElementTagNameMap]: Omit<SVGProps<SVGElement>, "style"> & {
      style?: string | Record<string, any>;
    };
  } & {
    // Only debug views and error messages draw HTML.
    [K in Exclude<
      keyof HTMLElementTagNameMap,
      keyof SVGElementTagNameMap
    >]: Record<string, any>;
  };
}

// The default export, for `React.cloneElement` and `React.ReactNode`.
const React = {
  Children,
  Component,
  Fragment,
  cloneElement,
  createContext,
  createElement,
  isValidElement,
};
type Node = ReactNode;
type Element_<P> = ReactElement<P>;
type Props_<T> = SVGProps<T>;
type IntrinsicAttributes_ = JSX.IntrinsicAttributes;
declare namespace React {
  export type ComponentType<P = {}> = (props: P) => Node;
  export type PointerEvent = globalThis.PointerEvent;
  export type ReactElement<P = any> = Element_<P>;
  export type ReactNode = Node;
  export type SVGProps<T> = Props_<T>;
  export namespace JSX {
    export type IntrinsicAttributes = IntrinsicAttributes_;
  }
}
export default React;

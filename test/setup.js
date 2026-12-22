import { plugins } from "@vitest/pretty-format";
import { Fragment, isValidElement } from "react";
import { expect } from "vitest";

// Print our elements in snapshots as Vitest prints React's.
const asReact = (value) =>
	isValidElement(value)
		? {
				...value,
				$$typeof: Symbol.for("react.element"),
				type:
					value.type === Fragment ? Symbol.for("react.fragment") : value.type,
				props: {
					...value.props,
					children: Array.isArray(value.props.children)
						? value.props.children.map(asReact)
						: asReact(value.props.children),
				},
			}
		: value;

expect.addSnapshotSerializer({
	test: isValidElement,
	serialize: (value, ...args) =>
		plugins.ReactElement.serialize(asReact(value), ...args),
});

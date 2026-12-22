import { expect, it } from "vitest";
import * as reactApi from "../dragology/src/lib";
import * as api from "../src/api";

it("exports what the React library does", () => {
  // The component (exported by index.js), and what customizes how React
  // debug views show values.
  const omitted = [
    "DraggableRenderer",
    "DefaultValueView",
    "ValueView",
    "ValueViewProvider",
  ];
  expect(Object.keys(api).sort()).toEqual(
    [
      ...Object.keys(reactApi).filter((name) => !omitted.includes(name)),
      "h",
      "svg",
    ].sort(),
  );
});

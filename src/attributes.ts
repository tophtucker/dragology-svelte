// Turns an element's props, which may use React's names (strokeWidth,
// onClick, style objects), into attributes to spread on a DOM element.

/** SVG attributes whose real names are camelCase. */
const CAMEL_CASE_ATTRIBUTES = new Set(
  (
    "attributeName attributeType baseFrequency calcMode clipPathUnits " +
    "diffuseConstant edgeMode filterUnits gradientTransform gradientUnits " +
    "kernelMatrix kernelUnitLength keyPoints keySplines keyTimes " +
    "lengthAdjust limitingConeAngle markerHeight markerUnits markerWidth " +
    "maskContentUnits maskUnits numOctaves pathLength patternContentUnits " +
    "patternTransform patternUnits pointsAtX pointsAtY pointsAtZ " +
    "preserveAlpha preserveAspectRatio primitiveUnits refX refY repeatCount " +
    "repeatDur requiredExtensions specularConstant specularExponent " +
    "spreadMethod startOffset stdDeviation stitchTiles surfaceScale " +
    "systemLanguage tableValues targetX targetY textLength viewBox " +
    "xChannelSelector yChannelSelector zoomAndPan"
  ).split(" "),
);

const RENAMED: Record<string, string> = {
  className: "class",
  htmlFor: "for",
  tabIndex: "tabindex",
  xlinkHref: "xlink:href",
  xmlSpace: "xml:space",
  onDoubleClick: "ondblclick",
};

/** CSS properties for which a bare number doesn't mean pixels. */
const UNITLESS = new Set(
  (
    "animationIterationCount aspectRatio borderImageOutset borderImageSlice " +
    "borderImageWidth columnCount columns fillOpacity flex flexGrow " +
    "flexShrink floodOpacity fontWeight gridArea gridColumn gridColumnEnd " +
    "gridColumnStart gridRow gridRowEnd gridRowStart lineClamp lineHeight " +
    "opacity order orphans scale stopOpacity strokeDasharray " +
    "strokeDashoffset strokeMiterlimit strokeOpacity strokeWidth tabSize " +
    "WebkitLineClamp widows zIndex zoom"
  ).split(" "),
);

const kebab = (name: string) =>
  name.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());

export function toAttributes(
  props: Record<string, any>,
): Record<string, unknown> {
  const attributes: Record<string, unknown> = {};
  for (const key in props) {
    const value = props[key];
    if (key === "children" || key === "ref" || value == null) continue;
    if (/^on[A-Z]/.test(key)) {
      attributes[RENAMED[key] ?? key.toLowerCase()] = value || undefined;
    } else if (key === "style") {
      attributes.style = styleToString(value);
    } else if (key.startsWith("data-") || key.startsWith("aria-")) {
      attributes[key] = String(value);
    } else if (value !== false) {
      attributes[
        RENAMED[key] ?? (CAMEL_CASE_ATTRIBUTES.has(key) ? key : kebab(key))
      ] = value;
    }
  }
  return attributes;
}

function styleToString(style: Record<string, unknown>): string {
  let css = "";
  for (const key in style) {
    const value = style[key];
    if (value == null || typeof value === "boolean" || value === "") continue;
    const custom = key.startsWith("--");
    const px =
      typeof value === "number" && value !== 0 && !custom && !UNITLESS.has(key);
    css += `${custom ? key : kebab(key)}: ${value}${px ? "px" : ""}; `;
  }
  return css.trimEnd();
}

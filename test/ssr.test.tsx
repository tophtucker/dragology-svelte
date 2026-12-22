// @vitest-environment node
import { createServer } from "vite";
import { expect, it } from "vitest";

it("renders on the server", async () => {
  const server = await createServer({
    configFile: new URL("../vite.config.js", import.meta.url).pathname,
    server: { middlewareMode: true },
    logLevel: "error",
  });
  try {
    const { render } = await server.ssrLoadModule("svelte/server");
    const { h, DraggableRenderer } =
      await server.ssrLoadModule("/src/index.js");
    const { body } = render(DraggableRenderer, {
      props: {
        draggable: ({ state }: any) =>
          h("g", null, h("text", { id: "t", strokeWidth: 2 }, state.name)),
        initialState: { name: "hi" },
        width: 100,
        height: 50,
      },
    });
    const html = body.replace(/<!--.*?-->/g, "");
    expect(html).toContain('width="100"');
    expect(html).toMatch(/<text [^>]*stroke-width="2"[^>]*>hi<\/text>/);
  } finally {
    await server.close();
  }
}, 20_000);

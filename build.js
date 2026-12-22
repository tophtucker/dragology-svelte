// Builds dist/: the engine bundled to plain JS, its types bundled to
// .d.ts, and the .svelte files as they are (Svelte packages ship source,
// which the app's own build compiles for the server and the browser).

import { execFileSync } from "node:child_process";
import { cpSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { build } from "vite";

process.chdir(import.meta.dirname);

await build({ logLevel: "warn" }); // empties dist/

for (const file of [
	"DraggableRenderer.svelte",
	"Hosted.svelte",
	"Node.svelte",
	"componentHost.svelte.js",
	"index.js",
	"index.d.ts",
]) {
	cpSync(`src/${file}`, `dist/${file}`);
}

// The JSX runtime isn't written in JSX, but Vite's dev server doesn't
// pre-bundle .jsx files. As a .js file, it would only be found when the
// first .jsx file loaded (its import is implicit, so Vite's scan misses
// it), and the page would reload; sometimes that left it blank, with two
// copies of Svelte.
renameSync("dist/jsx-runtime.js", "dist/jsx-runtime.jsx");

execFileSync(
	"node_modules/.bin/dts-bundle-generator",
	[
		...["--project", "tsconfig.json"],
		"--no-check", // `pnpm typecheck` does
		"--silent",
		...["-o", "dist/api.d.ts", "src/api.ts"],
	],
	{ stdio: "inherit" },
);
// Upstream writes `React.ReactNode`; in the bundle that is just `ReactNode`.
writeFileSync(
	"dist/api.d.ts",
	readFileSync("dist/api.d.ts", "utf-8").replaceAll("React.ReactNode", "ReactNode"),
);
// JSX types come from the same declarations as the rest of the API, so
// that they agree on what an element is.
writeFileSync(
	"dist/jsx-runtime.d.ts",
	`import { h, type JSX } from "./api.js";
export type { JSX };
export declare const Fragment: (props: { children?: any }) => any;
export declare const jsx: typeof h;
export declare const jsxs: typeof h;
export declare const jsxDEV: typeof h;
`,
);

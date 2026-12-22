import { svelte } from "@sveltejs/vite-plugin-svelte";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const pkg = JSON.parse(readFileSync(at("package.json"), "utf-8"));

// The engine's "react" is ./src/runtime.
const react = [
	{
		find: /^(react|dragology-svelte)\/jsx-(dev-)?runtime$/,
		replacement: at("src/runtime/jsx-runtime.ts"),
	},
	{ find: /^react$/, replacement: at("src/runtime/index.ts") },
];

export default defineConfig(({ command, mode }) => ({
	plugins: [svelte()],
	esbuild: { jsx: "automatic", jsxImportSource: "react" },
	resolve: {
		conditions: mode === "test" ? ["browser"] : undefined,
		alias: [
			...react,
			// The submodule has no node_modules, so the engine wouldn't find these.
			...Object.keys(pkg.dependencies).map((name) => ({
				find: new RegExp(`^${name}$`),
				replacement: command === "build" ? name : at(`node_modules/${name}`),
			})),
			// The .svelte files import what will be built from these.
			{ find: /^\.\/(api|internal)\.js$/, replacement: at("src") + "/$1.ts" },
			{ find: /^dragology-svelte$/, replacement: at("src/index.js") },
		],
	},
	server: { fs: { allow: [at(".")] } },
	build: {
		lib: {
			entry: {
				api: at("src/api.ts"),
				internal: at("src/internal.ts"),
				"jsx-runtime": at("src/runtime/jsx-runtime.ts"),
			},
			formats: ["es"],
		},
		rollupOptions: { external: Object.keys(pkg.dependencies) },
		minify: false,
		target: "es2022",
	},
	test: {
		setupFiles: [at("test/setup.js")],
		include: [
			"test/**/*.test.*",
			// The engine's own tests, run against our "react".
			"dragology/src/*.test.{ts,tsx}",
			"dragology/src/{math,op,svgx}/**/*.test.{ts,tsx}",
		],
		// These test the React renderer.
		exclude: ["dragology/src/ValueView.test.tsx", "dragology/src/svgx/componentHost.test.tsx"],
	},
}));

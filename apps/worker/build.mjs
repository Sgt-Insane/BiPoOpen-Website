import { cpSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

// Alles in eine Datei: Der Container braucht kein node_modules, nur ffmpeg
const root = fileURLToPath(new URL(".", import.meta.url));
await build({
  absWorkingDir: root,
  entryPoints: ["src/main.ts"],
  outfile: "dist/worker.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node26",
  sourcemap: true,
  external: ["pg-native"],
  // CommonJS-Pakete im Bundle rufen require() auf, das es in ES-Modulen nicht gibt
  banner: {
    js: "import { createRequire as createBundleRequire } from 'node:module'; const require = createBundleRequire(import.meta.url);",
  },
});

// Was src/highlights/assets.ts neben worker.mjs erwartet
mkdirSync(`${root}dist/assets`, { recursive: true });
cpSync(`${root}assets`, `${root}dist/assets`, { recursive: true });
cpSync(`${root}../web/server/assets/fonts`, `${root}dist/assets/fonts`, {
  recursive: true,
});
cpSync(
  createRequire(import.meta.url).resolve("@resvg/resvg-wasm/index_bg.wasm"),
  `${root}dist/assets/resvg.wasm`,
);

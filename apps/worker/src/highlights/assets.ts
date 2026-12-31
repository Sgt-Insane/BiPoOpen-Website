import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { initWasm } from "@resvg/resvg-wasm";
import type { Font } from "satori";

// Dateien, die der Worker zum Zeichnen braucht. build.mjs legt sie neben worker.mjs, beim Testen liegen sie im Repo
const built = fileURLToPath(new URL("./assets", import.meta.url));
const isBuilt = existsSync(join(built, "resvg.wasm"));
const source = fileURLToPath(new URL("../../assets", import.meta.url));
export const assetFolder = isBuilt ? built : source;
const fontFolder = isBuilt
  ? join(built, "fonts")
  : fileURLToPath(new URL("../../../web/server/assets/fonts", import.meta.url));

// Eine Animation des Knecht als durchsichtiger Film, gezeichnet von animations/render.ts
export type AnimationFile = {
  subtitle: {
    text: string; // {player} steht fuer den Namen
    x: number; // Mitte
    y: number;
    height: number;
    background: string;
  } | null;
};
let animations: Promise<Record<string, AnimationFile>> | undefined;
export const getAnimations = () =>
  (animations ??= readFile(
    join(assetFolder, "animations/index.json"),
    "utf8",
  ).then((text) => JSON.parse(text) as Record<string, AnimationFile>));
export const getAnimationPath = (name: string) =>
  join(assetFolder, "animations", `${name}.webm`);
export const getSoundPath = (name: string) =>
  join(assetFolder, "sounds", `${name}.opus`);

let fonts: Promise<Font[]> | undefined;
export const loadDrawing = () =>
  (fonts ??= (async () => {
    await initWasm(
      await readFile(
        isBuilt
          ? join(built, "resvg.wasm")
          : createRequire(import.meta.url).resolve(
              "@resvg/resvg-wasm/index_bg.wasm",
            ),
      ),
    );
    return Promise.all(
      (["latin", "latin-ext"] as const).flatMap((subset) =>
        ([700, 900] as const).map(async (weight) => ({
          name: subset === "latin" ? "Roboto" : "Roboto Ext",
          weight,
          style: "normal" as const,
          data: await readFile(
            join(fontFolder, `roboto-${subset}-${weight}-normal.woff`),
          ),
        })),
      ),
    );
  })());

import { fileURLToPath } from "node:url";
import vue from "@vitejs/plugin-vue";
import Unimport from "unimport/unplugin";
import { defineConfig } from "vitest/config";

const ui = fileURLToPath(new URL("../../packages/ui/app", import.meta.url));
const app = fileURLToPath(new URL("./app", import.meta.url));

// Bauteile lassen sich ohne Nuxt testen: dieselben automatischen Importe wie in der App (Komponenten: test/mount.ts)
export default defineConfig({
  plugins: [
    vue(),
    Unimport.vite({
      presets: ["vue"],
      dirs: [`${ui}/utils`, `${ui}/composables`, `${app}/utils`],
      addons: { vueTemplate: true },
      include: [/\.vue$/, /\.vue\?/, /packages[\\/]ui[\\/]app[\\/].*\.ts$/],
    }),
  ],
  test: { include: ["test/**/*.spec.ts"] },
});

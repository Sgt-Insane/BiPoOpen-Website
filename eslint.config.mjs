import { createConfigForNuxt } from "@nuxt/eslint-config";
import prettier from "eslint-config-prettier";

const apps = ["apps/web", "apps/admin", "apps/knecht", "packages/ui"];

// Standardregeln von Nuxt. Um das Aussehen kuemmert sich allein Prettier
export default createConfigForNuxt({
  dirs: { src: apps.map((app) => `${app}/app`), root: apps },
})
  .prepend({
    // Die alte Seite bekommt nur noch Fehlerbehebungen
    ignores: [
      "packages/frontend/**",
      "packages/backend/**",
      "**/generated/**",
      "**/.nuxt/**",
      "**/.output/**",
      "**/dist/**",
    ],
  })
  .append(prettier, {
    // Bei Props mit Typen sagt schon das Fragezeichen, dass der Wert fehlen darf
    rules: { "vue/require-default-prop": "off" },
  });

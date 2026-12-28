import { createApp, type App, type Component } from "vue";

const components = import.meta.glob<{ default: Component }>(
  [
    "../../../packages/ui/app/components/knecht/*.vue",
    "../app/components/Knecht{Catch,TurnEditor}.vue",
  ],
  { eager: true },
);

// Bauteil mit allen Knecht-Komponenten einhaengen, wie Nuxt sie sonst automatisch bereitstellt
export const mountApp = (render: () => unknown) => {
  const app: App = createApp({ render });
  for (const [path, module] of Object.entries(components))
    app.component(path.split("/").at(-1)!.replace(".vue", ""), module.default);
  app.component("PlayerAvatar", { render: () => null });
  app.directive("fit-text", {});
  const host = document.body.appendChild(document.createElement("div"));
  app.mount(host);
  return { app, host };
};

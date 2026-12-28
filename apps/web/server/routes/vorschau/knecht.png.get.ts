import { liveCodeSchema } from "@bipo/shared";

// Vorschaubild des BiPo Knecht, mit PIN als Einladung (apps/knecht/server/plugins/linkPreview.ts).
// Nur eine gueltige PIN kommt ins Bild, sonst koennte jeder eigenen Text hineinschreiben
export default defineEventHandler((event) => {
  const code = liveCodeSchema.safeParse(getQuery(event).pin).data;
  const id = addPreview(
    code
      ? {
          title: "Spiel mit uns BiPo!",
          text: `Trag deine Würfe selbst ein, PIN ${code}`,
          icon: "phones",
        }
      : { title: "BiPo Knecht", text: "Zählt jeden Wurf mit", icon: "cup" },
  );
  return sendRedirect(event, id);
});

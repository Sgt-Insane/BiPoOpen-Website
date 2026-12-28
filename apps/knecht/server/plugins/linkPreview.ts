import { liveCodeSchema } from "@bipo/shared";

// Vorschau beim Teilen. Der Knecht laeuft nur im Browser, WhatsApp und Co. lesen aber kein JavaScript.
// Das Bild zeichnet die Webseite (apps/web/server/routes/vorschau/knecht.png.get.ts)
export default defineNitroPlugin(({ hooks }) =>
  hooks.hook("render:html", ({ head }, { event }) => {
    const code = liveCodeSchema.safeParse(getQuery(event).join).data;
    const { origin } = getRequestURL(event);
    const title = code ? "Spiel mit uns BiPo!" : "BiPo Knecht";
    const description = code
      ? `Trag deine Würfe selbst ein, PIN ${code}`
      : "Zählt jeden Wurf mit: Treffer, Bomben, Balls Back und den ganzen Spielverlauf";
    const tags = {
      "og:title": title,
      "og:description": description,
      "og:site_name": "Weck BiPo Open",
      "og:type": "website",
      "og:locale": "de_DE",
      "og:url": `${origin}/Knecht/`,
      "og:image": `${origin}/vorschau/knecht.png${code ? `?pin=${code}` : ""}`,
      "og:image:width": "1200",
      "og:image:height": "630",
    };
    // Eigener Text und ein gepruefter Code, nichts davon muss maskiert werden
    head.push(
      `<meta name="description" content="${description}">`,
      '<meta name="twitter:card" content="summary_large_image">',
      ...Object.entries(tags).map(
        ([name, content]) => `<meta property="${name}" content="${content}">`,
      ),
    );
  }),
);

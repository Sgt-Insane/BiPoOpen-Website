import { spawn, type ChildProcess } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import vue from "@vitejs/plugin-vue";
import unimport from "unimport/unplugin";
import { createServer } from "vite";

// Zeichnet die Animationen und Toene des Knecht nach assets/. Der Server haette fuer einen Browser zu wenig Speicher, er
// legt nur noch die fertigen Filme uebers Bild. Nach Aenderungen an den Animationen neu ausfuehren:
//   pnpm --filter @bipo/worker animations
// Braucht Chrome und ffmpeg mit libvpx (CHROME und FFMPEG, falls sie nicht am ueblichen Ort liegen)

const WIDTH = 1280;
const HEIGHT = 580; // darunter steht die Leiste mit den Bechern
const FPS = 30;
const SECONDS = 2.2;
const PARALLEL = 5;

const {
  FFMPEG = "ffmpeg",
  CHROME = process.platform === "win32"
    ? "C:/Program Files/Google/Chrome/Application/chrome.exe"
    : "google-chrome",
} = process.env;
const root = fileURLToPath(new URL(".", import.meta.url));
const ui = fileURLToPath(new URL("../../../packages/ui/app", import.meta.url));
const assets = fileURLToPath(new URL("../assets", import.meta.url));

const ffmpeg = async (args: string[], input: AsyncIterable<Buffer>) => {
  const child = spawn(FFMPEG, ["-v", "error", "-y", ...args], {
    stdio: ["pipe", "inherit", "inherit"],
  });
  const closed = new Promise<void>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (code) =>
      code ? reject(new Error(`ffmpeg: ${code}`)) : resolve(),
    );
  });
  for await (const chunk of input)
    if (!child.stdin.write(chunk))
      await new Promise((resolve) => child.stdin.once("drain", resolve));
  child.stdin.end();
  await closed;
};

// Eigener Browser je Seite: Seiten im Hintergrund zeichnet Chrome nicht
const openPage = async (url: string, profile: string) => {
  const chrome = spawn(CHROME, [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--hide-scrollbars",
    "about:blank",
  ]);
  const port = await new Promise<string>((resolve, reject) => {
    let output = "";
    chrome.on("error", reject);
    chrome.stderr.on("data", (data) => {
      output += data;
      const found = /127\.0\.0\.1:(\d+)/.exec(output);
      if (found) resolve(found[1]!);
    });
  });
  const tab = (await (
    await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, {
      method: "PUT",
    })
  ).json()) as { webSocketDebuggerUrl: string };
  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve) => (socket.onopen = resolve));
  const waiting = new Map<number, (result: never) => void>();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(String(data)) as { id?: number; result: never };
    if (message.id) waiting.get(message.id)?.(message.result);
  };
  let count = 0;
  const send = <T>(method: string, params = {}) =>
    new Promise<T>((resolve) => {
      waiting.set(++count, resolve);
      socket.send(JSON.stringify({ id: count, method, params }));
    });
  const run = async <T>(expression: string) => {
    const { result, exceptionDetails } = await send<{
      result: { value: T };
      exceptionDetails?: { exception?: { description?: string } };
    }>("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails)
      throw new Error(exceptionDetails.exception?.description);
    return result.value;
  };
  await send("Emulation.setDeviceMetricsOverride", {
    width: WIDTH,
    height: HEIGHT,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send("Emulation.setDefaultBackgroundColorOverride", {
    color: { r: 0, g: 0, b: 0, a: 0 },
  });
  await send("Page.navigate", { url });
  for (let tries = 0; !(await run<boolean>("!!window.render")); tries++) {
    if (tries > 150) throw new Error("Die Seite startet nicht");
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  const takePicture = async () =>
    Buffer.from(
      (
        await send<{ data: string }>("Page.captureScreenshot", {
          format: "png",
          optimizeForSpeed: true,
        })
      ).data,
      "base64",
    );
  return { chrome, run, takePicture };
};

const stop = (child: ChildProcess) =>
  new Promise((resolve) => {
    child.once("close", resolve);
    child.kill();
  });

const work = await mkdtemp(join(tmpdir(), "bipo-animations-"));
const server = await createServer({
  root,
  configFile: false,
  cacheDir: join(work, "vite"),
  logLevel: "warn",
  server: {
    port: 0,
    host: "127.0.0.1",
    fs: { strict: false },
    hmr: false,
    watch: null,
  },
  plugins: [
    vue(),
    // Wie in Nuxt: Bausteine aus utils und composables sind ohne Import da
    unimport.vite({
      presets: ["vue"],
      dirs: [`${ui}/utils`, `${ui}/composables`],
      addons: { vueTemplate: true },
      include: [/\.vue$/, /\.vue\?/, /packages[\\/]ui[\\/]app[\\/].*\.ts$/],
    }),
  ],
});
const browsers: ChildProcess[] = [];
try {
  await server.listen();
  const { port } = server.httpServer!.address() as { port: number };
  const url = `http://127.0.0.1:${port}/`;
  await mkdir(join(assets, "animations"), { recursive: true });
  await mkdir(join(assets, "sounds"), { recursive: true });
  const open = async (index: number) => {
    const page = await openPage(url, join(work, `chrome${index}`));
    browsers.push(page.chrome);
    return page;
  };
  const first = await open(0);
  const names = await first.run<string[]>("window.render.names");

  for (const [name, method] of [
    ["miss", "playMiss"],
    ["airball", "playAirball"],
    ["fanfare", "playFire"],
  ]) {
    const samples = await first.run<string>(
      `window.render.recordSound("${method}")`,
    );
    await ffmpeg(
      "-f f32le -ar 48000 -ac 1 -i - -c:a libopus -b:a 64k"
        .split(" ")
        .concat(join(assets, "sounds", `${name}.opus`)),
      (async function* () {
        yield Buffer.from(samples, "base64");
      })(),
    );
  }

  const files: Record<string, unknown> = {};
  const queue = names.map((name, index) => ({ name, index }));
  const others = await Promise.all(
    Array.from({ length: PARALLEL - 1 }, (_, index) => open(index + 1)),
  );
  await Promise.all(
    [first, ...others].map(async ({ run, takePicture }) => {
      for (let entry = queue.shift(); entry; entry = queue.shift()) {
        const { name, index } = entry;
        files[name] = {
          subtitle: await run(`window.render.getSubtitle(${index})`),
        };
        await ffmpeg(
          `-f image2pipe -framerate ${FPS} -c:v png -i - -c:v libvpx-vp9 -pix_fmt yuva420p -b:v 0 -crf 50 -row-mt 1 -cpu-used 3 -auto-alt-ref 0`
            .split(" ")
            .concat(join(assets, "animations", `${name}.webm`)),
          (async function* () {
            for (let frame = 0; frame < SECONDS * FPS; frame++) {
              await run(`window.render.show(${index}, ${frame / FPS})`);
              yield await takePicture();
            }
          })(),
        );
        console.log(name);
      }
    }),
  );
  await writeFile(
    join(assets, "animations/index.json"),
    `${JSON.stringify(Object.fromEntries(names.map((name) => [name, files[name]])), null, 2)}\n`,
  );
} finally {
  await Promise.all(browsers.map(stop));
  await server.close();
  await rm(work, { recursive: true, force: true, maxRetries: 5 });
}

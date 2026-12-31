import { spawn } from "node:child_process";

const { FFMPEG = "ffmpeg", FFPROBE = "ffprobe" } = process.env;

const run = (command: string, args: string[]) =>
  new Promise<string>((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    let errors = "";
    child.stdout.on("data", (data) => (output += data));
    child.stderr.on("data", (data) => (errors = (errors + data).slice(-3000)));
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0
        ? resolve(output)
        : reject(new Error(`${command} (${code}): ${errors}`)),
    );
  });

export const ffmpeg = (args: string[]) =>
  run(FFMPEG, ["-nostdin", "-v", "error", "-y", ...args]);

// Laenge in Sekunden (null: steht nicht in der Datei) und ob es Bild und Ton gibt
export const probe = async (input: string[]) => {
  const { format, streams = [] } = JSON.parse(
    await run(FFPROBE, [
      "-v",
      "error",
      "-show_entries",
      "format=duration:stream=codec_type",
      "-of",
      "json",
      ...input,
    ]),
  ) as {
    format?: { duration?: string };
    streams?: { codec_type: string }[];
  };
  const seconds = Number(format?.duration);
  const has = (type: string) =>
    streams.some(({ codec_type }) => codec_type === type);
  return {
    seconds: seconds > 0 ? seconds : null,
    hasVideo: has("video"),
    hasAudio: has("audio"),
  };
};

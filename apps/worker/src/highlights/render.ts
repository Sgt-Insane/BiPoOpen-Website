import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Game } from "@bipo/shared";
import { ffmpeg } from "../ffmpeg";
import { getAnimationPath, getAnimations, getSoundPath } from "./assets";
import { drawPanel, drawSubtitle, PANEL } from "./drawing";
import type { Clip, Piece } from "./scenes";

const WIDTH = 1280;
const HEIGHT = 720;
const FPS = 30;
// Gespraeche am Tisch sollen leiser sein als die Effekte
const MICROPHONE_VOLUME = 0.35;
const FADE_SECONDS = 0.5;

// Ein Stueck vom Handy auf der Platte. startedAt: Serverzeit des ersten Bilds
export type Source = {
  input: string[]; // Format und Pfad fuer ffmpeg
  startedAt: number;
  hasAudio: boolean;
};

const format = (seconds: number) => seconds.toFixed(3);

const renderClip = async (
  clip: Clip,
  {
    game,
    cupColors,
    sources,
    folder,
    name,
    isFirst,
    isLast,
  }: {
    game: Pick<Game, "sides">;
    cupColors: string[];
    sources: Map<Piece["id"], Source>;
    folder: string;
    name: string;
    isFirst: boolean;
    isLast: boolean;
  },
) => {
  const inputs: string[] = [];
  const filters: string[] = [];
  let inputCount = 0;
  const addInput = (...args: string[]) => {
    inputs.push(...args);
    return inputCount++;
  };

  // Bild und Ton der Stuecke hintereinander, jedes genau so lang wie geplant
  clip.parts.forEach(({ piece, from, to }, index) => {
    const { input, startedAt, hasAudio } = sources.get(piece.id)!;
    const id = addInput(...input);
    const start = Math.max(0, (from - startedAt) / 1000);
    const seconds = format((to - from) / 1000);
    filters.push(
      `[${id}:v:0]trim=start=${format(start)},setpts=PTS-STARTPTS,fps=${FPS},scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=decrease,pad=${WIDTH}:${HEIGHT}:(ow-iw)/2:(oh-ih)/2,setsar=1,tpad=stop_mode=clone:stop_duration=2,trim=duration=${seconds},setpts=PTS-STARTPTS[v${index}]`,
      hasAudio
        ? `[${id}:a:0]atrim=start=${format(start)},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,volume=${MICROPHONE_VOLUME},apad,atrim=duration=${seconds}[a${index}]`
        : `anullsrc=r=48000:cl=stereo,atrim=duration=${seconds}[a${index}]`,
    );
  });
  filters.push(
    `${clip.parts.map((_, index) => `[v${index}][a${index}]`).join("")}concat=n=${clip.parts.length}:v=1:a=1[base][mic]`,
  );

  let video = "base";
  let layers = 0;
  const overlay = (
    input: string,
    position: string,
    from: number,
    to: number,
  ) => {
    const next = `o${layers++}`;
    filters.push(
      `[${video}][${input}]overlay=${position}:eof_action=pass:enable='between(t,${format(from)},${format(to - 0.001)})'[${next}]`,
    );
    video = next;
  };

  for (const [index, { state, from, to }] of clip.panels.entries()) {
    const path = join(folder, `${name}-panel${index}.png`);
    await writeFile(
      path,
      await drawPanel(game.sides, cupColors, state, clip.leftSide),
    );
    // Als Film statt Einzelbild, sonst endet das Bild mit eof_action=pass sofort
    const id = addInput(
      "-loop",
      "1",
      "-framerate",
      "5",
      "-t",
      format(clip.seconds + 1),
      "-i",
      path,
    );
    overlay(`${id}:v`, `${PANEL.x}:${PANEL.y}`, from, to);
  }

  const animations = await getAnimations();
  for (const [
    index,
    { name: kind, player, from, to },
  ] of clip.animations.entries()) {
    const file = animations[kind];
    if (!file) continue;
    // Der eingebaute Decoder von ffmpeg laesst die Durchsichtigkeit weg
    const id = addInput("-c:v", "libvpx-vp9", "-i", getAnimationPath(kind));
    filters.push(`[${id}:v]setpts=PTS-STARTPTS+${format(from)}/TB[m${index}]`);
    overlay(`m${index}`, "0:0", from, to);
    if (!file.subtitle) continue;
    const path = join(folder, `${name}-text${index}.png`);
    await writeFile(path, await drawSubtitle(file.subtitle, player, WIDTH));
    const text = addInput(
      "-loop",
      "1",
      "-framerate",
      String(FPS),
      "-t",
      "2.2",
      "-i",
      path,
    );
    filters.push(
      `[${text}:v]format=rgba,fade=in:st=0.3:d=0.2:alpha=1,fade=out:st=1.75:d=0.3:alpha=1,setpts=PTS-STARTPTS+${format(from)}/TB[s${index}]`,
    );
    overlay(`s${index}`, `0:${file.subtitle.y}`, from, to);
  }

  clip.sounds.forEach(({ name: sound, at }, index) => {
    const id = addInput("-i", getSoundPath(sound));
    filters.push(
      `[${id}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${Math.round(at * 1000)}:all=1[e${index}]`,
    );
  });
  const fadeOut = format(Math.max(0, clip.seconds - FADE_SECONDS));
  const getFade = (filter: string) =>
    [
      isFirst && `,${filter}=t=in:st=0:d=${FADE_SECONDS}`,
      isLast && `,${filter}=t=out:st=${fadeOut}:d=${FADE_SECONDS}`,
    ]
      .filter(Boolean)
      .join("");
  filters.push(
    `[mic]${clip.sounds.map((_, index) => `[e${index}]`).join("")}amix=inputs=${clip.sounds.length + 1}:normalize=0:duration=first,alimiter=limit=0.9:level=0${getFade("afade")}[audio]`,
    `[${video}]format=yuv420p${getFade("fade")}[video]`,
  );

  const path = join(folder, `${name}.mp4`);
  await ffmpeg([
    ...inputs,
    "-filter_complex_threads",
    "1",
    "-filter_complex",
    filters.join(";"),
    "-map",
    "[video]",
    "-map",
    "[audio]",
    "-t",
    format(clip.seconds),
    "-r",
    String(FPS),
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "26",
    "-threads",
    "2",
    "-c:a",
    "aac",
    "-b:a",
    "96k",
    "-video_track_timescale",
    "15360",
    path,
  ]);
  return path;
};

// Schneidet alle Szenen zusammen. Eine nach der anderen, damit der Speicher reicht
export const renderVideo = async (
  clips: Clip[],
  options: {
    game: Pick<Game, "sides">;
    cupColors: string[];
    sources: Map<Piece["id"], Source>;
    folder: string; // fuer Zwischenstaende
    video: string;
    poster: string;
  },
) => {
  const paths: string[] = [];
  for (const [index, clip] of clips.entries())
    paths.push(
      await renderClip(clip, {
        ...options,
        name: `clip${index}`,
        isFirst: index === 0,
        isLast: index === clips.length - 1,
      }),
    );
  const list = join(options.folder, "clips.txt");
  await writeFile(
    list,
    paths.map((path) => `file '${path.replaceAll("\\", "/")}'`).join("\n"),
  );
  // faststart: Der Browser kann abspielen, bevor alles geladen ist
  await ffmpeg([
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    list,
    "-c",
    "copy",
    "-movflags",
    "+faststart",
    options.video,
  ]);
  await ffmpeg([
    "-ss",
    format(Math.min(4, clips[0]!.seconds / 2)),
    "-i",
    options.video,
    "-frames:v",
    "1",
    "-q:v",
    "5",
    options.poster,
  ]);
};

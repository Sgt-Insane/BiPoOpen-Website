import { getWrappedStart, getWrappedYear, type Release } from "@bipo/shared";
import releases from "../../../../releases.json";
import type { Push } from "./service";

const CHECK_MS = 5 * 60 * 1000;
// Danach nicht mehr: Ein neuer Server im Januar soll nicht das alte Wrapped ankuendigen
const MAX_DELAY_MS = 24 * 60 * 60 * 1000;

// Das Wrapped erscheint jedes Jahr von selbst, die Nachricht dazu auch
export const announceWrapped = async (push: Push, now: number) => {
  const year = getWrappedYear(now);
  if (now - getWrappedStart(year) > MAX_DELAY_MS) return;
  await push.announce(`wrapped-${year}`, {
    title: `🎁 Dein BiPo Wrapped ${year} ist da`,
    body: "Dein Jahr am Tisch: Becher, Bomben und nackte Meilen. Jetzt ansehen!",
    url: "/Wrapped",
    tag: `wrapped-${year}`,
  });
};

// Jede neue Version einmal. Ein Stichpunkt je Zeile, ein einzelner Punkt steht als Fliesstext da. Ohne Bild: Mit Bild zeigt Android nur eine Zeile Text
const MAX_POINTS = 4;
export const announceRelease = async (push: Push, all: Release[]) => {
  const release = all.filter(({ draft }) => !draft).at(-1);
  if (!release || release.push === false) return;
  const { version, title, notes, push: points = notes } = release;
  await push.announce(`release-${version}`, {
    title: `🎉 ${version} · ${title}`,
    body: points
      .slice(0, MAX_POINTS)
      .map((point) => (points.length > 1 ? `• ${point}` : point))
      .join("\n"),
    url: "/Neuigkeiten",
    tag: `release-${version}`,
  });
};

export const startAnnouncements = (push: Push) => {
  const checkWrapped = () =>
    announceWrapped(push, Date.now()).catch(console.error);
  void checkWrapped();
  setInterval(checkWrapped, CHECK_MS);
  // Erst nach ein paar Minuten: Dann laufen auch die Webseite und die neue Version ist nicht gleich wieder abgestuerzt
  setTimeout(
    () => announceRelease(push, releases as Release[]).catch(console.error),
    CHECK_MS,
  );
};

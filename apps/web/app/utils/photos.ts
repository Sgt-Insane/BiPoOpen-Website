// Fotos liegen vorerst auf Google Drive, hier stehen nur ihre Kennungen. Geladen werden sie erst mit dem Reiter
const PHOTO_LISTS = import.meta.glob<string[]>("../assets/photos/*.json", {
  import: "default",
});
const POSTERS = import.meta.glob<string>("../assets/photos/*.jpg", {
  import: "default",
  eager: true,
  query: "?url",
});

const getYear = (slug: string) => /^weck-bipo-open-(\d{4})$/.exec(slug)?.[1];
const getPath = (slug: string, extension: string) =>
  `../assets/photos/${getYear(slug)}.${extension}`;

export const hasPhotos = (slug: string) => getPath(slug, "json") in PHOTO_LISTS;
export const loadPhotoIds = async (slug: string) =>
  (await PHOTO_LISTS[getPath(slug, "json")]?.()) ?? [];
export const getPoster = (slug: string) => POSTERS[getPath(slug, "jpg")];
// Diese Jahre hat Patrik Finger fotografiert
export const hasPhotographer = (slug: string) =>
  ["2023", "2024", "2025"].includes(getYear(slug) ?? "");
export const getPhotoUrl = (id: string, width: number) =>
  `https://lh3.googleusercontent.com/d/${id}=w${width}`;

export const shuffle = <T>(items: T[]) =>
  items
    .map((item) => ({ item, order: Math.random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);
// Zufaellige Fotos aus allen Turnieren
export const loadRandomPhotoIds = async (count: number) =>
  shuffle(
    (
      await Promise.all(Object.values(PHOTO_LISTS).map((load) => load()))
    ).flat(),
  ).slice(0, count);

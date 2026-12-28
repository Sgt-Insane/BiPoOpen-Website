// Inhalt eines Vorschaubilds beim Teilen. Die Seite gibt ihn vor (usePageMeta), gezeichnet wird in server/utils/previewImage.ts

export type PreviewFace = {
  name: string;
  imageId?: string | null;
  isTeam?: boolean;
};

// Motiv auf einer Flaeche von 24 x 24, gleiche Bauart wie die Symbole des Knechts
type Shape =
  | { d: string; soft?: boolean; fill?: boolean }
  | { cx: number; cy: number; r: number; soft?: boolean; fill?: boolean };
export const PREVIEW_ICONS = {
  // Siegertreppchen mit Stern
  ranking: [
    { d: "M2.5 21v-6h6.3v6M15.2 21v-4h6.3v4", soft: true },
    { d: "M8.8 21V11h6.4v10", soft: true },
    { d: "M1.5 21h21" },
    {
      d: "M12 2.2l1.4 2.9 3.2.4-2.3 2.2.6 3.1-2.9-1.5-2.9 1.5.6-3.1-2.3-2.2 3.2-.4z",
      fill: true,
    },
  ],
  // Anzeigetafel
  results: [
    {
      d: "M3 5h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z",
      soft: true,
    },
    { d: "M12 5v13M7 18v3M17 18v3M6 2v3M18 2v3" },
    {
      d: "M6 9l1.6-1v7M15.2 8.4h2.8a1 1 0 0 1 1 1v4.8a1 1 0 0 1-1 1h-1.8a1 1 0 0 1-1-1V9.4a1 1 0 0 1 1-1",
    },
  ],
  rules: [
    {
      d: "M12 6C9.5 4.2 6 3.6 2.5 4v14.5c3.5-.4 7 .2 9.5 2 2.5-1.8 6-2.4 9.5-2V4C18 3.6 14.5 4.2 12 6z",
      soft: true,
    },
    {
      d: "M12 6v14.5M5.5 8.2c1.3 0 2.5.2 3.5.6M5.5 11.7c1.3 0 2.5.2 3.5.6M18.5 8.2c-1.3 0-2.5.2-3.5.6M18.5 11.7c-1.3 0-2.5.2-3.5.6",
    },
  ],
  map: [
    {
      d: "M12 21.5c4.2-4.7 7-8.3 7-11.8a7 7 0 0 0-14 0c0 3.5 2.8 7.1 7 11.8z",
      soft: true,
    },
    { cx: 12, cy: 9.5, r: 2.6, fill: true },
  ],
  news: [
    {
      d: "M4 9.5h4.5L18 4.5v14l-9.5-5H4a1.5 1.5 0 0 1-1.5-1.5v-1A1.5 1.5 0 0 1 4 9.5z",
      soft: true,
    },
    { d: "M6 13.5l1.5 6h3l-1.3-5.6M21 9.5c.7 1.2.7 2.8 0 4" },
  ],
  bell: [
    {
      d: "M6 9.5a6 6 0 0 1 12 0c0 3.6 1 5.6 1.9 6.7.4.5 0 1.3-.6 1.3H4.7c-.6 0-1-.8-.6-1.3C5 15.1 6 13.1 6 9.5z",
      soft: true,
    },
    { d: "M10 20.5a2.2 2.2 0 0 0 4 0" },
  ],
  // Pfirsich: nackte Meile
  mile: [
    {
      d: "M12 8.5C9.5 5.3 3 6.2 3 12.5 3 18 8.5 21 12 21.5c3.5-.5 9-3.5 9-9 0-6.3-6.5-7.2-9-4z",
      soft: true,
    },
    {
      d: "M12 8.5c1.8 2.7 1.7 6.5-.3 9.3M12 8.5c0-2.3.6-4 2-5.5M13 5.5c1.5-2.3 4-2.7 6-2-1 2-3.5 3-6 2z",
    },
  ],
  shot: [
    {
      d: "M5.5 4h13l-1.8 15.5a1.5 1.5 0 0 1-1.5 1.3H8.8a1.5 1.5 0 0 1-1.5-1.3z",
    },
    { d: "M6.3 10.5c2-1.3 3.8 1.3 5.7 0s3.7 1.3 5.7 0l-1 9H7.3z", soft: true },
    { d: "M7.2 18h9.6" },
  ],
  wrapped: [
    { d: "M4 11h16v9.5H4z", soft: true },
    { d: "M2.5 7h19v4h-19z", soft: true },
    {
      d: "M12 7v13.5M12 7C9.5 7 6.5 6 6.5 4S9.5 1.8 12 7zM12 7c2.5 0 5.5-1 5.5-3S14.5 1.8 12 7z",
    },
  ],
  photos: [
    {
      d: "M3.5 7h4L9 4.5h6L16.5 7h4A1.5 1.5 0 0 1 22 8.5v10a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 18.5v-10A1.5 1.5 0 0 1 3.5 7z",
      soft: true,
    },
    { cx: 12, cy: 13, r: 3.8 },
  ],
  legal: [
    { d: "M5 2.5h9.5L19 7v14.5H5z", soft: true },
    { d: "M14.5 2.5V7H19M8.5 11.5h7M8.5 14.5h7M8.5 17.5h4" },
  ],
  versus: [
    { d: "M3 4h7.5l-1 8.5H4z", soft: true },
    { d: "M13.5 11.5H21l-1 8.5h-5.5z", soft: true },
    { d: "M17.5 4L6.5 20" },
  ],
  trophy: [
    { d: "M7 3h10v6.5a5 5 0 0 1-10 0z", soft: true },
    {
      d: "M7 5H3.5c0 3.5 1.3 5.2 4 5.5M17 5h3.5c0 3.5-1.3 5.2-4 5.5M12 14.5V18M7.5 21h9M9 21c0-1.8 1-3 3-3s3 1.2 3 3",
    },
  ],
  // Becher mit Ball
  cup: [
    {
      d: "M5 9.5h14l-1.7 10.7a1.5 1.5 0 0 1-1.5 1.3H8.2a1.5 1.5 0 0 1-1.5-1.3z",
      soft: true,
    },
    { d: "M3.8 9.5h16.4M6 14h12" },
    { cx: 13, cy: 4.7, r: 2.6, fill: true },
  ],
  // Zwei Handys stossen an
  phones: [
    {
      d: "M11.2 8.6l-5-2.3a1 1 0 0 0-1.3.5l-4 8.8a1 1 0 0 0 .5 1.3l5 2.3a1 1 0 0 0 1.3-.5l4-8.8a1 1 0 0 0-.5-1.3z",
      soft: true,
    },
    {
      d: "M12.8 8.6l5-2.3a1 1 0 0 1 1.3.5l4 8.8a1 1 0 0 1-.5 1.3l-5 2.3a1 1 0 0 1-1.3-.5l-4-8.8a1 1 0 0 1 .5-1.3z",
      soft: true,
    },
    { d: "M12 2v2.6M8.8 2.8l.9 2M15.2 2.8l-.9 2" },
  ],
  profile: [
    { cx: 12, cy: 8, r: 4.5, soft: true },
    { d: "M3.5 21c.6-4.3 4-7 8.5-7s7.9 2.7 8.5 7z", soft: true },
  ],
  calendar: [
    { d: "M3.5 5h17v15.5h-17z", soft: true },
    { d: "M3.5 10h17M8 2.5V6.5M16 2.5V6.5M8.5 15.2l2.5 2.3 4.5-4.5" },
  ],
} satisfies Record<string, Shape[]>;
export type PreviewIcon = keyof typeof PREVIEW_ICONS;

export type Preview = {
  title: string;
  text: string;
  kicker?: string; // kleine Zeile ueber dem Titel
  // Eines davon steht rechts neben dem Text, versus ueber die ganze Breite. Sonst das Logo
  icon?: PreviewIcon;
  face?: PreviewFace;
  ranking?: (PreviewFace & { note?: string })[];
  versus?: [PreviewFace, PreviewFace];
  stats?: { value: string; label: string }[];
};

// JSON zum Vergleichen: Die Datenbank gibt Felder in anderer Reihenfolge zurueck
export const toStableJson = (value: unknown) =>
  JSON.stringify(value, (_, entry: unknown) =>
    entry && typeof entry === "object" && !Array.isArray(entry)
      ? Object.fromEntries(
          Object.entries(entry).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : entry,
  );

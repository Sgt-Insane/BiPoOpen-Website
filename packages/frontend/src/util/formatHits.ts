// Treffer fuer die Anzeige: ganze Zahlen ohne Komma, halbe Treffer (Bombe, eigene Becher) als "1,5".
export const formatHits = (hits: number) => String(Math.round(hits * 100) / 100).replace('.', ',');

// Durchschnitt mit fester Zahl an Nachkommastellen: "3,50"
export const formatAverage = (value: number, digits = 2) =>
    value.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });

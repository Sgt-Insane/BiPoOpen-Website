// Kurz erklaerte Begriffe, antippbar ueber InfoWord. Die Erklaerung steht in einer Blase direkt am Wort
export const GLOSSARY = {
    airball: { term: 'Airball', text: 'Ein Wurf, der weder Becher noch Tisch berührt. Je 3 Airballs eines Teams gibt es Shots.' },
    liga: { term: 'Liga & Cup', text: 'Die BiPo League: Teams spielen eine Saison mit Hin- und Rückrunde, dazu den League Cup im K.-o.-Modus. Tabelle: SP = Spiele · S = Siege · N = Niederlagen · DIFF = Trefferdifferenz · Trend = letzte 5 Spiele.' },
    tableColumns: { term: 'Tabellenspalten', text: 'SP = Spiele · S = Siege · N = Niederlagen · DIFF = Trefferdifferenz · Trend = letzte 5 Spiele (S/N), neuestes rechts.' },
};
export type GlossaryKey = keyof typeof GLOSSARY;

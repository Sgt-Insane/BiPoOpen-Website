// Kurz erklaerte Begriffe, antippbar ueber InfoWord. Die Erklaerung steht in einer Blase direkt am Wort
export const GLOSSARY = {
  airball: {
    term: "Airball",
    text: "Ein Wurf, der weder Becher noch Tisch berührt. Je 3 Airballs eines Teams gibt es Shots.",
  },
  nullwurf: { term: "Nullwurf", text: "Ein Wurf, der keinen Becher trifft." },
  bouncer: {
    term: "Bouncer",
    text: "Der Ball springt vorher auf dem Tisch auf und trifft: zählt 2 Becher.",
  },
  ballsBack: {
    term: "Balls Back",
    text: "Beide Bälle einer Runde treffen: Das Team bekommt beide Bälle zurück und wirft noch einmal. Ein On Fire wird vorher ausgespielt.",
  },
  bombe: {
    term: "Bombe",
    text: "Beide Bälle im selben Becher: 3 Becher, 1,5 Treffer für jeden Werfer, dazu Balls Back.",
  },
  onFire: {
    term: "On Fire",
    text: "Ab dem 3. Treffer in Folge darf man weiterwerfen, bis man verfehlt. Los geht es erst, wenn auch der Mitspieler geworfen hat: Er kann noch eine Bombe treffen. Danach kommt ein mögliches Balls Back.",
  },
  trickshot: {
    term: "Trickshot",
    text: "Ein eigener Fehlwurf bleibt auf dem Tisch und wird gefangen: Wer ihn hat, wirft noch einmal (Trickshot-Fang).",
  },
  reRack: {
    term: "Re-Rack",
    text: "Die restlichen Becher werden neu aufgestellt, 2× pro Team bei 3, 4 oder 6 Bechern.",
  },
  mirrorMatch: {
    term: "Mirror Match",
    text: "Bei beiden Teams stehen 2 bis 9 Becher so, dass sich die Tische an der Mittellinie spiegeln. Zählt nur durch Würfe, nicht durch einen Re-Rack.",
  },
  symmetryMatch: {
    term: "Symmetry Match",
    text: "Die stehenden Becher beider Teams sind um den Mittelpunkt des Tischs gedreht gleich. Zählt nur durch Würfe, nicht durch einen Re-Rack.",
  },
  deathcup: {
    term: "Deathcup",
    text: "Treffer in einen alten, nicht ausgetrunkenen Becher: Das Spiel ist sofort verloren.",
  },
  kante: {
    term: "Kante",
    text: "Der Ball berührt den Becherrand und springt weg. Fällt er in keinen Becher, ist es ein Nullwurf.",
  },
  eigenerBecher: {
    term: "Eigener Becher",
    text: "Ein Team wirft einen eigenen Becher um oder trifft ihn: Er zählt für die Gegner.",
  },
  verwarnung: {
    term: "Verwarnung",
    text: "Gibt der Schiri mit Grund, z. B. beim Ellenbogen-Call. Kostet keinen Becher.",
  },
  strafbier: {
    term: "Strafbier",
    text: "Strafe mit Grund, z. B. Ellenbogen-Call oder irregulärer Eingriff: Ein eigener Becher kommt vom Tisch und zählt für die Gegner.",
  },
  letzterBecher: {
    term: "Letzter Becher",
    text: "Muss direkt getroffen werden. Danach darf das andere Team nachwerfen (Gentleman’s Rule).",
  },
  gentleman: {
    term: "Gentleman’s Rule / Nachwurf",
    text: "Ist der letzte Becher gefallen, wirft das andere Team abwechselnd weiter: Jeder Treffer bringt einen weiteren Wurf, Balls Back je Ball noch einen dazu. Reihenfolge: beide werfen, dann On Fire, Balls Back und die übrigen Würfe. Trifft es alle, geht es in die Verlängerung.",
  },
  liga: {
    term: "Liga & Cup",
    text: "Die BiPo League: Teams spielen eine Saison mit Hin- und Rückrunde, dazu den League Cup im K.-o.-Modus. Tabelle: SP = Spiele · S = Siege · N = Niederlagen · DIFF = Trefferdifferenz · Trend = letzte 5 Spiele.",
  },
  tableColumns: {
    term: "Tabellenspalten",
    text: "SP = Spiele · S = Siege · N = Niederlagen · DIFF = Trefferdifferenz · Trend = letzte 5 Spiele (S/N), neuestes rechts.",
  },
};
export type GlossaryKey = keyof typeof GLOSSARY;

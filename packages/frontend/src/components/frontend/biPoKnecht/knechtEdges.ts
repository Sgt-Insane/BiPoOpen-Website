// Kanten und Landestellen. Rein geometrisch, damit es in jeder Ansicht (Spieler gedreht, Schiedsrichter quer) gleich
// funktioniert: die Richtungen kommen aus der Lage der Becher selbst, nicht aus der Bildschirmdrehung.

type Point = { x: number; y: number };

// Weiter als dieses Vielfache des Becherradius vom Mittelpunkt entfernt gehoert der Finger nie zu diesem Becher
export const EDGE_REACH = 1.5;

const SIDES: EdgeSide[] = ['vorne', 'vorne-rechts', 'rechts', 'hinten-rechts', 'hinten', 'hinten-links', 'links', 'vorne-links'];

const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const length = (a: Point) => Math.hypot(a.x, a.y);
const normalize = (a: Point): Point => { const l = length(a) || 1; return { x: a.x / l, y: a.y / l }; };
const round = (value: number) => Math.round(value * 100) / 100 || 0;   // || 0: keine -0

export type RackGeometry = {
    centers: Point[];       // Bildschirm-Mittelpunkt je Becher-Index 0-9
    radius: number;         // Becherradius in Pixeln
    standing: number[];     // Becher, die noch auf dem Tisch stehen (auch in dieser Runde getroffene)
};

// Achsen aus Sicht des Werfers: vorne = Richtung Werfer (Spitze), rechts = von Becher 2 zu Becher 3
export const getAxes = ({ centers }: RackGeometry) => {
    const right = normalize(sub(centers[2], centers[1]));
    const middle = { x: (centers[1].x + centers[2].x) / 2, y: (centers[1].y + centers[2].y) / 2 };
    const front = normalize(sub(centers[0], middle));
    return { right, front };
};

// Landestelle: Becherdurchmesser ab Becher 1, x nach rechts, y nach hinten
export const getSpot = (point: Point, geometry: RackGeometry): Point => {
    const { right, front } = getAxes(geometry);
    const diameter = geometry.radius * 2;
    const fromTip = sub(point, geometry.centers[0]);
    return { x: round(dot(fromTip, right) / diameter), y: round(-dot(fromTip, front) / diameter) };
};

// Winkel in Grad (0 = vorne, positiv = rechts) -> eine von 8 Seiten
export const getEdgeSide = (angle: number): EdgeSide => SIDES[Math.round((((angle % 360) + 360) % 360) / 45) % 8];

// Wie oft der Ball an der Kante war (aeltere Eintraege: Kante oder Doppelkante)
export const getEdgeCount = (edge: EdgeHit) => edge.count ?? edge.contacts?.length ?? (edge.double ? 2 : 1);

// Kontaktstellen der Reihe nach (aeltere Eintraege: angle und second)
export const getEdgeContacts = (edge: EdgeHit) => edge.contacts ?? [
    ...(edge.angle !== undefined ? [{ cup: edge.cup, angle: edge.angle }] : []),
    ...(edge.second ? [edge.second] : []),
];

// Weitere Kontaktstelle: die erste legt Becher und Seite fest, ab der zweiten ist es eine Doppel-/Mehrfachkante
export const addEdgeContact = (edge: EdgeHit, contact: { cup: number; angle: number }): EdgeHit => {
    const contacts = [...getEdgeContacts(edge), contact];
    const [first, second] = contacts;
    return {
        ...edge,
        cup: first.cup,
        side: getEdgeSide(first.angle),
        angle: first.angle,
        contacts,
        count: contacts.length,
        double: contacts.length >= 2 || undefined,
        second: second ?? undefined,
    };
};

const edgeName = (count: number) => count >= 3 ? `${count}× Kante` : count === 2 ? 'Doppelkante' : 'Kante';

// Art der Kante ohne Becher-Nummer (Wurfliste im Spielverlauf)
export const formatEdgeKind = (edge: EdgeHit) => edge.spinOut ? 'Rein und wieder raus' : edgeName(getEdgeCount(edge));

export const formatEdge = (edge: EdgeHit) => `${formatEdgeKind(edge)} · Becher ${edge.cup + 1}`;

// Treffer, der vorher an der Kante war
export const formatHitEdge = (edge: EdgeHit) => `über die ${edgeName(getEdgeCount(edge))}`;

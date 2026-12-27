import { CUP_COUNT } from '@/components/frontend/biPoKnecht/knechtEngine';
import { CUP_SPOTS, CUP_STEP, ROW_STEP, getCentroid, getMissSpot, getStandingCups } from '@/components/frontend/biPoKnecht/knechtQuadrants';
import { getTurnCupPositions } from '@/components/shared/MatchElement/cupHistory';

// Trefferkarte im Spielerprofil: wo kommen die Baelle eines Spielers auf (Fehlwuerfe) und welche Becher trifft er.
// Alles aus Sicht des Werfers, in Becherdurchmessern ab Becher 1 (x nach rechts, y nach hinten).

type Point = { x: number; y: number };

export type PlayerThrow = {
    game: number;                       // 0 = neuestes Spiel
    result: 'hit' | 'miss' | 'airball';
    kind: 'direct' | 'bouncer' | 'edge';
    standing: number | null;            // Becher vor dem Wurf, null = alter Verlauf ohne Re-Racks
    cup?: number;                       // Treffer: der getroffene Becher, ohne die zusaetzlichen von Bouncer und Bombe
    spot?: Point;                       // erste Beruehrung: beim Fehlwurf die Landestelle, beim Treffer der Aufprall des Bouncers
    aim?: Point;                        // Fehlwurf: Mitte der Becher, die standen
    side?: 'links' | 'rechts';          // Airball
};

type ThrowData = { spot?: Point; bounceSpot?: Point; edge?: EdgeHit; touches?: BallTouch[]; side?: 'links' | 'rechts'; bouncer?: boolean; cupIndex?: number; cupIndex1?: number };

// Vor dem neuen Spielfeld standen die Becher im Knecht weiter auseinander (1,14 Durchmesser, Reihen nicht versetzt).
// Die Stellen dieser Spiele auf die heutigen Abstaende umrechnen, sonst laegen sie neben ihrem Becher.
const OLD_STEP = 1.14;
const toCurrentSpacing = (spot: Point, isOld: boolean): Point =>
    isOld ? { x: spot.x * CUP_STEP / OLD_STEP, y: spot.y * ROW_STEP / OLD_STEP } : spot;

const isPoint = (value: unknown): value is Point => {
    const point = value as Point | null | undefined;
    return Number.isFinite(point?.x) && Number.isFinite(point?.y);
};

// Wo der Ball zuerst aufkam. Die Reihenfolge steht nur in touches, sonst gibt es nur eine Stelle.
const getFirstSpot = (data: ThrowData, isOld: boolean): Point | undefined => {
    const [first] = data.touches ?? [];
    if (first && 'cup' in first) return getMissSpot({ edge: { cup: first.cup, side: 'vorne', angle: first.angle } as EdgeHit }) ?? undefined;
    const table = first ?? data.spot ?? data.bounceSpot;
    if (isPoint(table)) return toCurrentSpacing({ x: table.x, y: table.y }, isOld);
    return data.edge ? getMissSpot({ edge: data.edge }) ?? undefined : undefined;
};

const HIT_TYPES: Turn['type'][] = ['hit', 'bouncer', 'bomb', 'ballsback', 'onfire', 'lastCup'];
const isCup = (cup: unknown): cup is number => Number.isInteger(cup) && (cup as number) >= 0 && (cup as number) < CUP_COUNT;

export const getPlayerThrows = (matches: Match[], playerName: string): PlayerThrow[] => {
    const nameLower = playerName.toLowerCase();
    const throws: PlayerThrow[] = [];
    let game = 0;

    [...matches].sort((a, b) => (b.time ?? 0) - (a.time ?? 0)).forEach(match => {
        if (!match.turns?.length) return;
        const teams = [match.team1, match.team2];
        const teamIndex = teams.findIndex(team => team.players.some(player => player.name.toLowerCase() === nameLower));
        if (teamIndex < 0) return;
        const playerIndex = teams[teamIndex].players.findIndex(player => player.name.toLowerCase() === nameLower);

        let standing: number[][] | null = null;
        try { standing = getStandingCups(match); } catch { /* wie ohne Verlauf */ }
        const isOld = !match.knechtRules;
        const before = throws.length;

        match.turns.forEach((turn, index) => {
            if (turn.teamIndex !== teamIndex || turn.playerIndex !== playerIndex) return;
            const data = (turn.data ?? {}) as ThrowData;
            const cups = standing?.[index] ?? null;
            const base = { game, standing: cups?.length || null };
            if (HIT_TYPES.includes(turn.type)) {
                // Bombe: cupIndex1 ist der gemeinsame Becher beider Baelle
                const cup = data.cupIndex ?? data.cupIndex1 ?? getTurnCupPositions(turn)[0];
                if (!isCup(cup)) return;
                const isBouncer = turn.type === 'bouncer' || !!data.bouncer || !!data.bounceSpot;
                const spot = isBouncer && data.bounceSpot ? getFirstSpot(data, isOld) : undefined;
                throws.push({ ...base, result: 'hit', kind: isBouncer ? 'bouncer' : data.edge ? 'edge' : 'direct', cup, ...(spot && { spot }) });
            } else if (turn.type === 'miss' || turn.type === 'trickshot') {
                const spot = getFirstSpot(data, isOld);
                if (!spot) return;
                const aim = cups && getCentroid(cups);
                throws.push({ ...base, result: 'miss', kind: data.edge ? 'edge' : 'direct', spot, ...(aim && { aim }) });
            } else if (turn.type === 'airball') {
                throws.push({ ...base, result: 'airball', kind: 'direct', ...(data.side && { side: data.side }) });
            }
        });
        if (throws.length > before) game++;
    });
    return throws;
};

// ─── Filter ───
export type ThrowView = 'all' | 'hits' | 'misses';
export type ThrowFilter = { recent: boolean; standing: 'all' | 'many' | 'some' | 'few'; kind: 'all' | PlayerThrow['kind'] };

export const RECENT_GAMES = 10;
const STANDING_RANGES = { many: [7, 10], some: [4, 6], few: [1, 3] } as const;

export const filterThrows = (throws: PlayerThrow[], filter: ThrowFilter): PlayerThrow[] => throws.filter(entry => {
    if (filter.recent && entry.game >= RECENT_GAMES) return false;
    if (filter.kind !== 'all' && entry.kind !== filter.kind) return false;
    if (filter.standing === 'all') return true;
    const [from, to] = STANDING_RANGES[filter.standing];
    return entry.standing !== null && entry.standing >= from && entry.standing <= to;
});

// ─── Auswertung fuer die Karte ───
// Mit weniger Stellen wuerde eine Heatmap ein Muster vortaeuschen: dann einzelne Punkte
export const MIN_HEAT_SPOTS = 15;
export const HEAT_RADIUS = .75;          // Becherdurchmesser

// Deckkraft je Fleck, damit die dichteste Stelle immer gleich kraeftig ist, egal ob 20 oder 2000 Wuerfe
export const getHeatOpacity = (spots: Point[]): number => {
    const cells = new Map<string, number>();
    spots.forEach(({ x, y }) => {
        const key = `${Math.round(x / HEAT_RADIUS)}:${Math.round(y / HEAT_RADIUS)}`;
        cells.set(key, (cells.get(key) ?? 0) + 1);
    });
    return 1 - Math.pow(.1, 1 / Math.max(2, ...cells.values()));
};

// Flecken fuer die Karte: fast gleiche Stellen zusammenfassen. Viele hauchduenne Schichten uebereinander gaeben sonst Ringe
export const getHeatBlobs = (spots: Point[]): (Point & { opacity: number })[] => {
    const single = getHeatOpacity(spots);
    const blobs = new Map<string, Point & { count: number }>();
    spots.forEach(({ x, y }) => {
        const blob = { x: Math.round(x * 5) / 5, y: Math.round(y * 5) / 5 };
        const key = `${blob.x}:${blob.y}`;
        blobs.set(key, { ...blob, count: (blobs.get(key)?.count ?? 0) + 1 });
    });
    return [...blobs.values()].map(({ x, y, count }) => ({ x, y, opacity: 1 - Math.pow(1 - single, count) }));
};

// "meist zu kurz und links": nur wenn es deutlich ist (ab 60 %) und genug Stellen da sind
export const getMissTendency = (throws: PlayerThrow[]): string | null => {
    const misses = throws.filter((entry): entry is PlayerThrow & { spot: Point; aim: Point } => entry.result === 'miss' && !!entry.spot && !!entry.aim);
    if (misses.length < MIN_HEAT_SPOTS) return null;
    const share = (test: (entry: { spot: Point; aim: Point }) => boolean) => misses.filter(test).length / misses.length;
    const short = share(({ spot, aim }) => spot.y < aim.y);
    const left = share(({ spot, aim }) => spot.x < aim.x);
    const parts = [
        short >= .6 ? 'zu kurz' : short <= .4 ? 'zu lang' : '',
        left >= .6 ? 'zu weit links' : left <= .4 ? 'zu weit rechts' : '',
    ].filter(Boolean);
    return parts.length ? `Fehlwürfe meist ${parts.join(' und ')}` : 'Fehlwürfe verteilen sich gleichmäßig';
};

export const getHitCounts = (throws: PlayerThrow[]): number[] => {
    const counts: number[] = Array(CUP_COUNT).fill(0);
    throws.forEach(entry => { if (entry.result === 'hit') counts[entry.cup!]++; });
    return counts;
};

// Kartenausschnitt: das Tischfeld wie im Knecht, rund fuenf Becher breit, Becher hinten
export const MAP_SIZE = 5.2;
export const MAP_BACK = CUP_SPOTS[CUP_COUNT - 1].y + .75;
export const isOnMap = ({ x, y }: Point) => Math.abs(x) <= MAP_SIZE / 2 && y <= MAP_BACK && y >= MAP_BACK - MAP_SIZE;

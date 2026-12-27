import { getSideFormations, getThrowStats, type GameEvents } from './throwStats';
import { getWinner, type StatGame } from './statGame';

// Rekorde ueber alle Spieler. Einen Rekord haelt, wer den Wert zuerst erreicht hat, bis ihn jemand uebertrifft: immer genau
// ein Spieler, nur beim schnellsten Sieg alle Sieger des Spiels.

type RecordDefinition = {
    label: string;
    emoji: string;
    unit?: '%' | 'min';         // min: der Wert steht in Sekunden
    note?: string;
    minimum?: { count: number; unit: string };      // Quoten zaehlen erst ab so vielen Spielen oder Wuerfen und koennen wieder sinken
    isNegative?: boolean;
    isLowest?: boolean;         // der kleinste Wert gewinnt, 0 = noch kein Wert
};

// Reihenfolge wie in der Liste im Profil
export const RECORDS = {
    'most-games': { emoji: '🎮', label: 'Meiste Spiele' },
    'best-winrate': { emoji: '📈', label: 'Höchste Siegquote', unit: '%', note: 'ab 50 Spielen', minimum: { count: 50, unit: 'Spiele' } },
    'win-streak': { emoji: '🔥', label: 'Längste Siegesserie' },
    'fastest-win': { emoji: '⏱️', label: 'Schnellster Sieg', unit: 'min', isLowest: true },
    'most-games-evening': { emoji: '📅', label: 'Meiste Spiele', note: 'an einem Abend' },
    'best-places': { emoji: '📍', label: 'Bester Spieler', note: 'an den meisten Orten' },
    'miles-caused': { emoji: '🍑', label: 'Meiste nackte Meilen verteilt' },
    'formations': { emoji: '🧩', label: 'Meiste verschiedene Stellungen' },
    'accuracy': { emoji: '🎯', label: 'Höchste Trefferquote', unit: '%', note: 'ab 100 Würfen', minimum: { count: 100, unit: 'Würfe' } },
    'hit-streak': { emoji: '⚡', label: 'Längste Trefferserie' },
    'most-hits-2v2': { emoji: '🍻', label: 'Meiste Treffer im 2v2', note: 'in einem Spiel' },
    'most-hits-1v1': { emoji: '💥', label: 'Meiste Treffer im 1v1', note: 'in einem Spiel' },
    'airball-rate': { emoji: '💨', label: 'Höchste Airballquote', unit: '%', note: 'ab 100 Würfen', minimum: { count: 100, unit: 'Würfe' }, isNegative: true },
    'losing-streak': { emoji: '💀', label: 'Längste Niederlagenserie', isNegative: true },
} satisfies Record<string, RecordDefinition>;

export type RecordKey = keyof typeof RECORDS;
export const RECORD_KEYS = Object.keys(RECORDS) as [RecordKey, ...RecordKey[]];
export const getRecordDefinition = (key: RecordKey): RecordDefinition => RECORDS[key];

// count: Spiele oder Wuerfe hinter einer Quote
export type RecordValue = { value: number; count: number };
export type RecordHistory = { best: number; reigns: { holderIds: string[]; from: number }[]; values: Map<string, RecordValue> };

const isBetter = (key: RecordKey, value: number, other: number) =>
    (getRecordDefinition(key).isLowest ? value > 0 && (other <= 0 || value < other) : value > other);
export const isRecordQualified = (key: RecordKey, { count }: RecordValue) => count >= (getRecordDefinition(key).minimum?.count ?? 0);

const getPercent = (part: number, total: number) => (total ? part / total * 100 : 0);

// Spiele vor 6 Uhr zaehlen zum Abend davor
const EVENING_CUTOFF_MS = 6 * 60 * 60 * 1000;
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });

// Werte eines Spielers nach jedem seiner Spiele
const createTracker = () => {
    const values = Object.fromEntries(RECORD_KEYS.map(key => [key, { value: 0, count: 0 }])) as Record<RecordKey, RecordValue>;
    const evenings = new Map<string, number>();
    const formations = new Set<string>();
    let games = 0, wins = 0, winStreak = 0, losingStreak = 0, throws = 0, throwHits = 0, airballs = 0;
    const raise = (key: RecordKey, value: number) => { if (isBetter(key, value, values[key].value)) values[key].value = value; };

    const add = (game: StatGame, side: 0 | 1, position: number, evening: string, throwsInGame: ReturnType<typeof getThrowStats> | null, formationsInGame: string[]) => {
        const winner = getWinner(game);
        const isWin = winner === side;
        const others = game.sides[side === 0 ? 1 : 0].players;
        games++;
        if (isWin) wins++;
        values['most-games'].value = games;
        values['best-winrate'] = { value: getPercent(wins, games), count: games };
        winStreak = isWin ? winStreak + 1 : 0;
        losingStreak = winner !== null && !isWin ? losingStreak + 1 : 0;
        raise('win-streak', winStreak);
        raise('losing-streak', losingStreak);
        evenings.set(evening, (evenings.get(evening) ?? 0) + 1);
        raise('most-games-evening', evenings.get(evening)!);

        const { hits } = game.sides[side].players[position]!;
        const isSize = (size: number) => game.sides.every(({ players }) => players.length === size);
        if (game.hasPlayerHits && isSize(1)) raise('most-hits-1v1', hits);
        if (game.hasPlayerHits && isSize(2)) raise('most-hits-2v2', hits);
        // Gegner ohne Treffer schulden eine nackte Meile, ausser im Turnier. Im Doppel zaehlt sie fuer beide Sieger
        if (game.kind !== 'tournament') values['miles-caused'].value += others.filter(player => player.id && !player.hits).length;

        const stats = throwsInGame?.[side]![position];
        if (!stats) return;
        throws += stats.throws;
        throwHits += stats.hits;
        airballs += stats.airballs;
        values.accuracy = { value: getPercent(throwHits, throws), count: throws };
        values['airball-rate'] = { value: getPercent(airballs, throws), count: throws };
        raise('hit-streak', stats.bestStreak);
        formationsInGame.forEach(name => formations.add(name));
        values.formations.value = formations.size;
        // Anfang und Ende kennt nur der Knecht. Der kleine Zuschlag gleicht Rundungsfehler aus
        if (isWin && game.durationMinutes) raise('fastest-win', Math.floor(game.durationMinutes * 60 + 1e-6));
    };
    return { add, values };
};

type PlaceTally = Map<string, { games: number; wins: number }>;

// Beste Siegquote am Ort. Mindestens ein Zehntel der Spiele dort, aber nie weniger als 3 und nie mehr als 20.
// Mehrere nur bei genau gleicher Bilanz
const getPlaceLeaders = (tally: PlaceTally, gameCount: number) => {
    const minGames = Math.min(20, Math.max(3, Math.ceil(gameCount / 10)));
    const ranked = [...tally].filter(([, { games, wins }]) => wins && games >= minGames).sort(([, a], [, b]) => b.wins / b.games - a.wins / a.games || b.wins - a.wins);
    return ranked.filter(([, { games, wins }]) => games === ranked[0]![1].games && wins === ranked[0]![1].wins).map(([id]) => id);
};

// An wie vielen Orten jemand der beste Spieler ist. Eine Siegquote kann sinken: Dann geht der Ort und vielleicht der Rekord verloren
const getPlaceRecord = (games: StatGame[]) => {
    const places = new Map<string, { tally: PlaceTally; gameCount: number; leaders: string[] }>();
    const history: RecordHistory = { best: 0, reigns: [], values: new Map() };
    const reachedAt = new Map<string, number>();        // seit wann jemand seine jetzige Anzahl hat
    const played = games.filter(({ locationId }) => locationId);
    let changed = new Set<string>();
    played.forEach((game, index) => {
        const place = places.get(game.locationId!) ?? { tally: new Map(), gameCount: 0, leaders: [] };
        places.set(game.locationId!, place);
        place.gameCount++;
        const winner = getWinner(game);
        game.sides.forEach((side, sideIndex) => side.players.forEach(({ id }) => {
            if (!id) return;
            const entry = place.tally.get(id) ?? { games: 0, wins: 0 };
            place.tally.set(id, { games: entry.games + 1, wins: entry.wins + (winner === sideIndex ? 1 : 0) });
        }));
        changed.add(game.locationId!);
        // Gleichzeitige Spiele (Turniere ohne Uhrzeit) erst zusammen werten
        if (played[index + 1]?.time === game.time) return;
        for (const id of changed) {
            const entry = places.get(id)!;
            entry.leaders = getPlaceLeaders(entry.tally, entry.gameCount);
        }
        changed = new Set();

        const counts = new Map<string, number>();
        for (const { leaders } of places.values()) for (const id of leaders) counts.set(id, (counts.get(id) ?? 0) + 1);
        for (const [id, count] of counts) if (count !== history.values.get(id)?.value) reachedAt.set(id, game.time);
        history.values = new Map([...counts].map(([id, value]) => [id, { value, count: 0 }]));
        history.best = Math.max(0, ...counts.values());
        const holder = history.reigns.at(-1)?.holderIds[0];
        if (!history.best || (holder && counts.get(holder) === history.best)) return;
        // Bei Gleichstand bekommt den Rekord, wer die Anzahl zuerst hatte
        const [next] = [...counts.keys()].filter(id => counts.get(id) === history.best).sort((a, b) => reachedAt.get(a)! - reachedAt.get(b)!);
        history.reigns.push({ holderIds: [next!], from: game.time });
    });
    return { history, placeCount: places.size };
};

// Alle Spiele der Reihe nach durchgehen. Bei Gleichstand bleibt der Rekord beim bisherigen Halter
export const getRecords = (allGames: StatGame[], events: GameEvents) => {
    const games = allGames.filter(({ isRanked }) => isRanked);
    const trackers = new Map<string, ReturnType<typeof createTracker>>();
    const records = Object.fromEntries(RECORD_KEYS.map(key => [key, { best: 0, reigns: [], values: new Map() }])) as unknown as Record<RecordKey, RecordHistory>;
    const setHolder = (key: RecordKey, id: string, value: number, time: number) => {
        const record = records[key];
        record.best = value;
        if (record.reigns.at(-1)?.holderIds[0] !== id) record.reigns.push({ holderIds: [id], from: time });
    };
    const rateKeys = RECORD_KEYS.filter(key => getRecordDefinition(key).minimum);
    const countKeys = RECORD_KEYS.filter(key => !rateKeys.includes(key) && key !== 'fastest-win' && key !== 'best-places');

    games.forEach((game, index) => {
        const { time } = game;
        const evening = dayFormat.format(time - EVENING_CUTOFF_MS);
        const gameEvents = events.get(game.id);
        const throws = gameEvents ? getThrowStats(gameEvents, game) : null;
        const ids: string[] = [];
        ([0, 1] as const).forEach((side) => {
            const formations = gameEvents ? getSideFormations(gameEvents, side) : [];
            game.sides[side].players.forEach(({ id }, position) => {
                if (!id || ids.includes(id)) return;
                ids.push(id);
                if (!trackers.has(id)) trackers.set(id, createTracker());
                trackers.get(id)!.add(game, side, position, evening, throws, formations);
            });
        });

        for (const key of countKeys)
            for (const id of ids) {
                const { value } = trackers.get(id)!.values[key];
                if (value > records[key].best) setHolder(key, id, value, time);
            }
        const fastest = records['fastest-win'];
        const winners = ids.filter(id => isBetter('fastest-win', trackers.get(id)!.values['fastest-win'].value, fastest.best));
        if (winners.length) {
            fastest.best = trackers.get(winners[0]!)!.values['fastest-win'].value;
            fastest.reigns.push({ holderIds: winners, from: time });
        }
        // Quoten erst, wenn alle gleichzeitigen Spiele verrechnet sind, sonst wechselt der Rekord kurz hin und her
        if (games[index + 1]?.time === time) return;
        for (const key of rateKeys) {
            const holder = records[key].reigns.at(-1)?.holderIds[0];
            let best = holder ? { id: holder, value: trackers.get(holder)!.values[key].value } : null;
            for (const [id, { values }] of trackers) if (isRecordQualified(key, values[key]) && values[key].value > (best?.value ?? 0)) best = { id, value: values[key].value };
            if (best) setHolder(key, best.id, best.value, time);
        }
    });

    for (const key of RECORD_KEYS) records[key].values = new Map([...trackers].map(([id, { values }]) => [id, values[key]]));
    const { history, placeCount } = getPlaceRecord(games);
    records['best-places'] = history;
    return { records, placeCount };
};

// Wert, Platz und Halter aus Sicht eines Spielers. Bei Gleichstand mit dem Halter Platz 2
export const getRecordStanding = (key: RecordKey, { best, reigns, values }: RecordHistory, playerId: string) => {
    const own = values.get(playerId) ?? { value: 0, count: 0 };
    const holderIds = reigns.at(-1)?.holderIds ?? [];
    const isHolder = holderIds.includes(playerId);
    const better = [...values.values()].filter(entry => entry.value > 0 && isRecordQualified(key, entry) && isBetter(key, entry.value, own.value)).length;
    return { key, own: own.value, count: own.count, best, holderIds, isHolder, rank: isHolder ? 1 : own.value > 0 && isRecordQualified(key, own) ? Math.max(2, better + 1) : null };
};

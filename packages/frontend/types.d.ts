/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

export {}; // wichtig, damit TypeScript es als Modul erkennt

declare module 'primeicons/primeicons.css';

declare global {
    type Tournament = {
        _id: string;
        name: string;
        groupPhase: GroupPhase;
        koPhase: KoPhase;
        teams: Team[];
        settings: TournamentSettings;
    };

    type TournamentSettings = {
        trackPlayerShots: boolean;
        fixedGroupAmmount: number;
        advancingTeamsPerGroup: number;
        trackTeamShots: boolean;
    };

    type GroupPhase = {
        groups: Group[];
        matches: Match[][];
    };

    type Group = {
        teams: Team[];
    };

    type KoPhase = {
        matches: Match[][];
    };

    type Match = {
        _id: string;
        team1: Team;
        team2: Team;
        time?: number;
        endTime?: number;
        turns?: Turn[];
        // Nur bei Liga-Spielen gesetzt. Altdaten ohne diese Felder gelten als Saison 2025/26, 1. Liga.
        season?: string;
        league?: number;
        // Nur bei Pokalspielen gesetzt: zu welchem LeagueCup und welcher Runde das Spiel gehoert.
        cupId?: string;
        cupRound?: number;
        // Schiedsrichter, falls das Spiel im BiPo Knecht von einer dritten Person eingetragen wurde
        referee?: string;
        // BiPo Knecht: Ereignisse ohne eigenen Wurf (Re-Rack, Nachwurf, Verlaengerung)
        events?: MatchEvent[];
        // BiPo Knecht: Becherfarbe je Team, falls getauscht (Standard rot / blau)
        cupColors?: string[];
        // Wo gespielt wurde. Fehlt bei Altdaten, null = beim Bearbeiten entfernt
        location?: GameLocation | null;
        // BiPo Knecht: eindeutige Spiel-ID, gleich im Live-Spiel, im Livestream und in der Videoaufnahme (util/gameId.ts)
        gameId?: string;
        // BiPo Knecht: Regelversion (knechtEngine.ts, KNECHT_RULES). Fehlt bei Spielen mit der alten Wurfreihenfolge
        knechtRules?: number;
    };

    type GameLocation = {
        name: string;        // z.B. "Kneipe am Markt", "Hauptstraße 5" oder bei approx der Ortsteil
        address?: string;
        lat: number;
        lng: number;
        approx?: boolean;    // nur ungefaehr: Koordinaten auf etwa 1 km gerundet
    };

    type MatchEvent = {
        kind: 'reRack' | 'nachwurf' | 'overtime' | 'turnStart';
        teamIndex: number;          // Re-Rack: Team, das es verlangt hat; Nachwurf/Verlaengerung: Team, das beginnt
        afterTurnIndex: number;     // steht vor dem Turn mit diesem Index
        time?: number;
    };

    type LeagueCupParticipant = {
        teamName: string;
        league: number;
    };

    type LeagueCupPairing = {
        team1: string;
        team2: string;
    };

    type LeagueCupRound = {
        name: string;
        bestOf: number;
        createdTime: number;
        pairings: LeagueCupPairing[];
        byes: string[];
    };

    type LeagueCup = {
        _id: string;
        season: string;
        name: string;
        participants: LeagueCupParticipant[];
        rounds: LeagueCupRound[];
    };

    type Team = {
        _id: string;
        name?: string;
        players: Player[];
        logo?: string;
        logoId?: string;
    };

    type Player = {
        _id: string;
        logo?: string;
        name: string;
        score: number;
    };

    type Turn = {
        playerIndex: number;
        teamIndex: number;
        type: 'hit' | 'miss' | 'airball' | 'bomb' | 'bouncer' | 'trickshot' | 'onfire' | 'ballsback' | 'lastCup' | 'deathcup' | 'owncup' | 'penalty';
        data: HitTurn | MissTurn | AirballTurn | BombTurn | BouncerTurn | TrickshotTurn | OnFireTurn | BallsBackTurn | LastCupTurn | DeathcupTurn | OwnCupTurn | PenaltyTurn;
        time: number; 
        timing?: ThrowTiming;       // Zugzeit (aeltere Spiele ohne)
    };

    // Zugzeit eines Wurfs in Millisekunden, ohne Pausen. hold: Ball in der Hand bis zum Wurf, gap: Abstand zum Wurf davor.
    // holdEstimated / gapEstimated: nur geschaetzt (Spieler nicht angetippt, anderes Handy, nachgetragen)
    type ThrowTiming = { hold?: number; holdEstimated?: boolean; gap?: number; gapEstimated?: boolean };

    // Zusatzbecher (Bouncer, Bombe) fehlen, wenn sonst der letzte Becher gefallen waere.
    // bouncer: Treffer war zusaetzlich ein Bouncer (z.B. Balls Back per Bouncer).
    // edge (Knecht Pro): der Ball war vorher an der Kante und ist dann doch reingegangen
    type HitTurn = { cupIndex: number; edge?: EdgeHit; touches?: BallTouch[] };
    // Nullwurf: spot = wo der Ball gelandet ist (Becherdurchmesser, Ursprung Becher 1, x nach rechts, y nach hinten,
    // aus Sicht des Werfers), edge = Ball hat die Kante eines Bechers getroffen
    // touches: alle Beruehrungen der Reihe nach, wenn der Ball Kanten und Tisch gemischt oder mehrmals den Tisch beruehrt hat (auch bei Treffern und Trickshots)
    type BallTouch = { cup: number; angle: number } | { x: number; y: number };
    // offTable: "Vom Tisch", der Ball ist nach Kante oder Tisch (oder beim Trickshot) ueber den Tisch hinaus. Nullwurf, kein Airball
    type MissTurn = { spot?: { x: number; y: number }; edge?: EdgeHit; touches?: BallTouch[]; offTable?: boolean };
    type EdgeSide = 'vorne' | 'vorne-rechts' | 'rechts' | 'hinten-rechts' | 'hinten' | 'hinten-links' | 'links' | 'vorne-links';
    // cup: Becher-Index (0-9), side: grobe Seite aus dem Tipp. Knecht Pro: angle = genaue Stelle am Rand in Grad
    // (0 = vorne zum Werfer, positiv = rechts), second = zweite Kontaktstelle bei einer Doppelkante.
    // contacts: alle Kontaktstellen der Reihe nach (beliebig oft an der Kante), count = Anzahl Kantenberuehrungen.
    // spinOut: Ball war im Becher, hat sich gedreht und ist wieder rausgeflogen (zaehlt als Fehlwurf).
    type EdgeHit = {
        cup: number; side: EdgeSide; angle?: number; double?: boolean; second?: { cup: number; angle: number };
        contacts?: { cup: number; angle: number }[]; count?: number; spinOut?: boolean;
    };
    type AirballTurn = { side?: 'links' | 'rechts' };   // aus Sicht des Werfers, bezogen auf die stehenden Becher (aeltere Eintraege ohne)
    type BombTurn = { cupIndex1: number, cupIndex2?: number, cupIndex3?: number, cupIndex4?: number, bouncer?: boolean };   // cupIndex4 / bouncer: Bombe per Bouncer (4 Becher)
    type BouncerTurn = { cupIndex1: number, cupIndex2?: number };
    type TrickshotTurn = { catcherIndex?: number; spot?: { x: number; y: number }; edge?: EdgeHit; touches?: BallTouch[] };     // wer den Ball gefangen hat und den Trickshot wirft; spot/edge: was der Ball vorher beruehrt hat
    type OnFireTurn = { cupIndex: number, cupIndex2?: number, bouncer?: boolean };
    type BallsBackTurn = { cupIndex1: number, cupIndex2?: number, bouncer?: boolean };
    type LastCupTurn = { cupIndex: number, double?: boolean };   // double: weiterer Ball in den letzten Becher (Sofortsieg)
    type DeathcupTurn = { cups: number[] };             // alle uebrigen Becher des Gegners
    type OwnCupTurn = { cups: number[] };
    // Ellenbogen-Call: gelb = Verwarnung, rot = Strafbecher (eigener Becher, zaehlt fuer den Gegner)
    type PenaltyTurn = { card: 'yellow' | 'red'; cups: number[]; reason?: string };   // reason: z.B. "Ellenbogen-Call" (aeltere Eintraege ohne)               // eigene Becher runtergeworfen, zaehlen fuer den Gegner

    // Stats
    type GroupWithStats = {  
        teams: TeamWithStats[];
    };

    type TeamWithStats = {  
        placement?: number;
        name: string;
        logo?: string;
        players: Player[];
        wins: number;
        hitDifference: string;
        hitDifferenceNumber: number;
        ammountOfMatches: number;
        hits: number;
    };

    type PlayerWithStats = {
        placement?: number;
        name: string;
        wins: number;
        looses: number;
        averageWins: number;
        hits: number;
        hitDifference: string;
        hitDifferenceNumber: number;
        averageHits: number;
        ammountOfMatches: number;
        ammountOfMatchesWithTrackedShots: number;
        ammountOfDrunkenCups: number;
        withdrawn?: boolean;      // Team hat sich aus der Saison zurueckgezogen
    };

    type LeaguePlayer = {
        name: string;
        logo: string;
        shortName?: string; // Abkuerzung sehr langer Teamnamen, nur in der Ligatabelle
    }

    // Player Profile Types
    type TrendPeriod = 'all' | '1m' | '3m' | '6m' | '1y';

    type CategoryStats = {
        name: string;
        matches: number;
        wins: number;
        hits: number;
        averageHits: number;
        trackedMatches: number;
    };

    type PartnerData = {
        name: string;
        matches: number;
        wins: number;
        losses: number;
    };

    type TimeOfDayBlock = {
        label: string;
        wins: number;
        losses: number;
        total: number;
        winrate: number;
    };

    type ExtraStats = {
        fastestWinMinutes: number | null;
        bestTimeOfDay: string | null;
        bestTimeWinrate: number | null;
        longestLosingStreak: number;
        timeOfDayStats: TimeOfDayBlock[];
        mostActiveTimeOfDay: string | null;
        mostActiveGames: number | null;
    };

    type MatchHistoryEntry = {
        match: Match;
        source: string;
        time: number;
        won: boolean;
        hits: number;
        // 2020-2022: Treffer pro Spieler nicht erfasst, zaehlt nicht in die Trefferquote
        hitsTracked: boolean;
        ownScore: number;
        opponentScore: number;
    };

    type RivalData = {
        name: string;
        wins: number;
        losses: number;
        matches: number;
    };

    type LeagueStanding = {
        teamName: string;
        seasonSlug: string;
        league: number;
        divisionLabel: string;   // "1. Liga"
        seasonLabel: string;     // "2026/27"
        placement: number | null; // 1-basiert, nach dem Final Four, null = noch kein Spiel
        champion: boolean;        // Final Four gewonnen
        withdrawn: boolean;       // aus der Saison zurueckgezogen
    };

    type PlayerProfileData = {
        name: string;
        leagueTeam: string | null;
        leagueStandings: LeagueStanding[]; // alle Saisons, neueste zuerst, fuer die Liga-Chips
        firstGameTime: number | null;
        allTimeMatches: number; // unabhaengig vom gewaehlten Zeitraum
        elo: PlayerEloSummary | null;
        totalMatches: number;
        totalWins: number;
        totalLosses: number;
        winrate: number;
        totalHits: number;
        averageHits: number;
        currentWinStreak: number;
        bestWinStreak: number;
        categories: CategoryStats[];
        recentForm: ('W' | 'L')[];
        matchHistory: MatchHistoryEntry[];
        allMatchHistory: MatchHistoryEntry[]; // unabhaengig von Zeitraum und Spielart, fuer die Aktivitaet
        rivals: RivalData[];
        partners: PartnerData[];
        extraStats: ExtraStats;
        badges: PlayerBadge[];
        formations: import('./src/components/frontend/playerProfile/playerFormations').PlayerFormation[]; // Stellungen aus dem BiPo Knecht, auch die noch fehlenden
        knecht: import('./src/components/frontend/biPoKnecht/knechtStats').KnechtCareerStats | null; // nur Spiele, die mit dem BiPo Knecht gezaehlt wurden
        knechtHeatmap: import('./src/components/frontend/playerProfile/playerHeatmap').CupHeatmap | null; // Treffer/Kanten je Becherposition
    };

    type PlayerEloSummary = {
        rank: number | null;       // null = nicht in der Liste
        inactive: boolean;         // genug Spiele, aber laenger nicht gespielt
        rating: number;
        ratingChange: number;      // seit ELO_HISTORY_DAYS Tagen, passend zur Sparkline
        peak: number;
        games: number;
        historyRatings: number[];  // Verlauf seit ELO_HISTORY_DAYS Tagen
    };

    type PlayerBadgeGroup = 'title' | 'record' | 'performance' | 'milestone';

    type PlayerBadge = {
        id: string;
        group: PlayerBadgeGroup;
        // Stufen einer Reihe (z.B. 'matches'): angezeigt werden die hoechste erreichte und die naechste offene Stufe
        tier?: string;
        icon: string;
        emoji: string;         // Symbol in den Erfolgen im Profil
        label: string;
        caption: string;       // kurze Zeile unter dem Namen
        description: string;   // Detail-Dialog
        date: string | null;
        time: number;          // Sortierung, 0 = unbekannt
        locked?: boolean;
        // Rekorde: frueher gehalten, inzwischen von jemand anderem uebertroffen
        former?: boolean;
        progress?: { current: number; target: number };
        // Rekorde: eigener Bestwert im Vergleich zum Rekord (Abschnitt "Rekorde" im Profil)
        record?: {
            own: number; best: number; holders: string[]; unit: string;
            total?: number;                                              // wie viele es insgesamt gibt, z.B. Orte
            rank: number | null;                                         // Platz unter allen Spielern, null = noch nicht gewertet
            negative?: boolean;                                          // Negativ-Rekord, zaehlt nicht als Erfolg
            note?: string;                                               // Zusatz hinter dem Namen, z.B. "an einem Abend"
            minimum?: { count: number; target: number; unit: string };   // Quoten zaehlen erst ab so vielen Spielen/Wuerfen
        };
        // Hinweis nach dem Eintragen eines Spiels (nur freigeschaltete Badges), highlight wird im Text fett
        award?: { title: string; text: string; highlight?: string };
    };
}

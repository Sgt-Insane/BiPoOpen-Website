import LiveGame from "../models/LiveGame";
import { gamePlayerNames, notify } from "./notify";

// Push zu laufenden Spielen: "Spiel ist live" mit dem ersten Wurf (nicht schon beim Anlegen, das bricht man oft wieder ab)
// und "Livestream laeuft", sobald ein Handy sendet. Abschaltbar unter /Benachrichtigungen, standardmaessig aus.

// Kommt der Push erst spaeter an, ist das Spiel meist vorbei
const LIVE_TTL_SECONDS = 15 * 60;

const PUSHES = {
    liveGames: { field: 'livePushedAt', icon: '🔴', body: 'Spiel läuft · Jetzt live verfolgen' },
    livestreams: { field: 'streamPushedAt', icon: '🎥', body: 'Livestream läuft · Jetzt zuschauen' },
} as const;

const label = (team: any) => (team?.players ?? []).map((player: any) => player?.name).filter(Boolean).join(' & ');

export const hasThrow = (actions: unknown) => Array.isArray(actions) && actions.some((action: any) => action?.type === 'throw');

// Wirft nie: am Push darf weder ein Wurf noch der Livestream scheitern
export const pushLive = async (category: keyof typeof PUSHES, game: any, excludeEndpoint?: string) => {
    const { field, icon, body } = PUSHES[category];
    if (!game || game[field]) return;
    try {
        // Erst vermerken, dann senden: tragen zwei Handys gleichzeitig ein, verschickt nur eines
        const claimed = await LiveGame.updateOne({ _id: game._id, [field]: null }, { $set: { [field]: Date.now() } });
        if (!claimed.modifiedCount) return;
        const { team1, team2 } = game.match;
        await notify(category, {
            title: `${icon} ${label(team1)} gegen ${label(team2)}`,
            body,
            url: `/Live/${game._id}`,
            // Gleicher tag: der Livestream ersetzt "Spiel laeuft" statt sich zu stapeln
            tag: `live-${game._id}`,
        }, gamePlayerNames(team1, team2), excludeEndpoint, { ttlSeconds: LIVE_TTL_SECONDS });
    } catch (error) {
        console.log('Live push error:', error);
    }
};

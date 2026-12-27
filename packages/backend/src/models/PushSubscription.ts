import mongoose, { InferSchemaType, Schema } from 'mongoose';

export type IPushSubscriptionModel = InferSchemaType<typeof PushSubscriptionSchema>;

export const NOTIFICATION_CATEGORIES = ['openGames', 'leagueGames', 'tournamentResults', 'liveGames', 'livestreams', 'appUpdates'] as const;
export type NotificationCategory = typeof NOTIFICATION_CATEGORIES[number];

export const FOLLOW_MODES = ['all', 'followed'] as const;

const PushSubscriptionSchema = new Schema(
    {
        endpoint: { type: String, required: true, unique: true },
        keys: {
            p256dh: { type: String, required: true },
            auth: { type: String, required: true }
        },
        preferences: {
            openGames: { type: Boolean, default: true },
            leagueGames: { type: Boolean, default: true },
            tournamentResults: { type: Boolean, default: true },
            // Laufende Spiele: erst auf Wunsch, sonst kaemen zu jedem Spiel zwei Pushes
            liveGames: { type: Boolean, default: false },
            livestreams: { type: Boolean, default: false },
            appUpdates: { type: Boolean, default: true }     // neue Version der Webseite (Release-Push)
        },
        // Je Kategorie: 'all' = alle Spiele, 'followed' = nur Spiele mit followedPlayers.
        // Eigenes Feld, damit die Liste beim Zurueckschalten auf 'all' erhalten bleibt.
        followModes: {
            openGames: { type: String, enum: FOLLOW_MODES, default: 'all' },
            leagueGames: { type: String, enum: FOLLOW_MODES, default: 'all' },
            tournamentResults: { type: String, enum: FOLLOW_MODES, default: 'all' },
            liveGames: { type: String, enum: FOLLOW_MODES, default: 'all' },
            livestreams: { type: String, enum: FOLLOW_MODES, default: 'all' }
        },
        // lowercase gespeichert
        followedPlayers: { type: [String], default: [] }
    },
    { versionKey: false, timestamps: true }
);

export default mongoose.model<IPushSubscriptionModel>('PushSubscription', PushSubscriptionSchema, 'pushSubscriptions');

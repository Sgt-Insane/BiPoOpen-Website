import {
  DEFAULT_PUSH_PREFERENCES,
  pushPreferencesSchema,
  type PushCategory,
  type PushMessage,
  type PushPreferences,
  type PushSettings,
  type PushSubscribe,
} from "@bipo/shared";
import type { Db } from "@bipo/db";
import webpush from "web-push";
import { ApiError } from "../errors";
import { playerSelect } from "../players/service";

export type PushConfig = {
  publicKey: string;
  privateKey: string;
  subject: string;
};
type Target = { endpoint: string; p256dh: string; auth: string };
type SendOptions = { isUrgent: boolean; ttlSeconds?: number };
// Gibt false zurueck, wenn es das Geraet nicht mehr gibt
export type SendPush = (
  target: Target,
  message: PushMessage,
  options: SendOptions,
) => Promise<boolean>;
export type GameMessage = {
  category: PushCategory;
  playerIds: string[];
  message: PushMessage;
  ttlSeconds?: number;
};

// Laenger als einen Tag offline: Ein Ergebnis ist dann keine Neuigkeit mehr
const TTL_SECONDS = 24 * 60 * 60;
const TIMEOUT_MS = 10_000;
const PARALLEL = 20;

const createSender =
  (config: PushConfig): SendPush =>
  async (
    { endpoint, p256dh, auth },
    message,
    { isUrgent, ttlSeconds = TTL_SECONDS },
  ) => {
    try {
      // "high" weckt Android auch im Stromsparmodus, sonst kaeme die Nachricht teils Stunden spaeter
      await webpush.sendNotification(
        { endpoint, keys: { p256dh, auth } },
        JSON.stringify(message),
        {
          vapidDetails: config,
          TTL: ttlSeconds,
          urgency: isUrgent ? "high" : "normal",
          timeout: TIMEOUT_MS,
        },
      );
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) return false;
      console.error("Push nicht zugestellt:", status ?? error);
    }
    return true;
  };

// Fehlt nach einer Erweiterung eine Kategorie, gilt dort die Voreinstellung
const parsePreferences = (value: unknown): PushPreferences =>
  pushPreferencesSchema.safeParse({
    ...DEFAULT_PUSH_PREFERENCES,
    ...(value as object),
  }).data ?? DEFAULT_PUSH_PREFERENCES;

export const createPush = (
  db: Db,
  config?: PushConfig,
  send: SendPush | undefined = config && createSender(config),
) => {
  const sendTo = async (
    targets: Target[],
    message: PushMessage,
    options: SendOptions,
  ) => {
    if (!send) return;
    for (let index = 0; index < targets.length; index += PARALLEL)
      await Promise.all(
        targets.slice(index, index + PARALLEL).map(async (target) => {
          if (!(await send(target, message, options)))
            await db.pushSubscription.deleteMany({
              where: { endpoint: target.endpoint },
            });
        }),
      );
  };
  const getSettings = async (endpoint: string): Promise<PushSettings> => {
    const { preferences, follows } =
      await db.pushSubscription.findUniqueOrThrow({
        where: { endpoint },
        include: { follows: { include: { player: { select: playerSelect } } } },
      });
    return {
      preferences: parsePreferences(preferences),
      followedPlayers: follows
        .map(({ player }) => player)
        .sort((a, b) => a.name.localeCompare(b.name, "de")),
    };
  };

  return {
    publicKey: config?.publicKey ?? null,
    // Meldet ein Geraet an oder aendert seine Einstellungen
    save: async ({
      subscription: { endpoint, keys },
      settings,
    }: PushSubscribe) => {
      await db.$transaction(async (tx) => {
        const { id } = await tx.pushSubscription.upsert({
          where: { endpoint },
          create: {
            endpoint,
            ...keys,
            preferences: settings?.preferences ?? DEFAULT_PUSH_PREFERENCES,
          },
          update: {
            ...keys,
            ...(settings && { preferences: settings.preferences }),
          },
          select: { id: true },
        });
        if (!settings) return;
        // Zwischendurch geloeschte Spieler fallen weg
        const players = await tx.player.findMany({
          where: { id: { in: settings.followedPlayerIds } },
          select: { id: true },
        });
        await tx.pushFollow.deleteMany({ where: { subscriptionId: id } });
        await tx.pushFollow.createMany({
          data: players.map((player) => ({
            subscriptionId: id,
            playerId: player.id,
          })),
        });
      });
      return getSettings(endpoint);
    },
    remove: (endpoint: string) =>
      db.pushSubscription.deleteMany({ where: { endpoint } }),
    sendTest: async (endpoint: string, message: PushMessage) => {
      const target = await db.pushSubscription.findUnique({
        where: { endpoint },
      });
      if (!target) throw new ApiError(404, "Dieses Gerät ist nicht angemeldet");
      await sendTo([target], message, { isUrgent: true });
    },
    notifyGame: async (
      { category, playerIds, message, ttlSeconds }: GameMessage,
      senderEndpoint?: string,
    ) => {
      if (!send) return;
      const subscriptions = await db.pushSubscription.findMany({
        include: { follows: true },
      });
      await sendTo(
        subscriptions.filter(({ endpoint, preferences, follows }) => {
          const mode = parsePreferences(preferences)[category];
          return (
            endpoint !== senderEndpoint &&
            mode !== "off" &&
            (mode === "all" ||
              follows.some(({ playerId }) => playerIds.includes(playerId)))
          );
        }),
        message,
        { isUrgent: true, ttlSeconds },
      );
    },
    // Einmalige Nachricht an alle. Der Eintrag zuerst: Ein zweiter Versuch mit demselben key scheitert daran
    announce: async (key: string, message: PushMessage) => {
      if (!send) return;
      const { count } = await db.announcement.createMany({
        data: { key },
        skipDuplicates: true,
      });
      if (!count) return;
      const targets = (await db.pushSubscription.findMany()).filter(
        ({ preferences }) => parsePreferences(preferences).appUpdates !== "off",
      );
      await sendTo(targets, message, { isUrgent: false });
      await db.announcement.update({
        where: { key },
        data: { recipients: targets.length },
      });
    },
  };
};
export type Push = ReturnType<typeof createPush>;

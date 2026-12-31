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
import {
  findPresentPlayerIds,
  getPlayerIds,
  type PushedGame,
} from "./attendance";

export type PushConfig = {
  publicKey: string;
  privateKey: string;
  subject: string;
};
type Target = { endpoint: string; p256dh: string; auth: string };
// topic: Eine neuere Nachricht mit demselben Namen ersetzt eine, die noch auf ein ausgeschaltetes Handy wartet
type SendOptions = { isUrgent: boolean; ttlSeconds?: number; topic?: string };
// Gibt false zurueck, wenn es das Geraet nicht mehr gibt
export type SendPush = (
  target: Target,
  message: PushMessage,
  options: SendOptions,
) => Promise<boolean>;
export type GameMessage = {
  category: PushCategory;
  game: PushedGame;
  startedAt: Date;
  message: Omit<PushMessage, "tag">;
  ttlSeconds?: number;
  // Wer die Nachrichten dieser Art bekommt, hat zu diesem Spiel schon Besseres bekommen
  coveredBy?: PushCategory;
  // Auch an alle, die mitspielen oder am Ort sind. Steht als eigene Nachricht neben dem Ergebnis
  isForEveryone?: boolean;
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
    { isUrgent, ttlSeconds = TTL_SECONDS, topic },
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
          topic,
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
    // Meldet ein Geraet an oder aendert seine Einstellungen. userId: wer darauf gerade angemeldet ist
    save: async (
      { subscription: { endpoint, keys }, settings }: PushSubscribe,
      userId: string | null = null,
    ) => {
      await db.$transaction(async (tx) => {
        const { id } = await tx.pushSubscription.upsert({
          where: { endpoint },
          create: {
            endpoint,
            ...keys,
            userId,
            preferences: settings?.preferences ?? DEFAULT_PUSH_PREFERENCES,
          },
          update: {
            ...keys,
            userId,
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
      {
        category,
        game,
        startedAt,
        message,
        ttlSeconds,
        coveredBy,
        isForEveryone = false,
      }: GameMessage,
      senderEndpoint?: string,
    ) => {
      if (!send) return;
      const subscriptions = await db.pushSubscription.findMany({
        include: {
          follows: true,
          user: { select: { playerId: true, playerRequest: true } },
        },
      });
      const playerIds = getPlayerIds(game);
      // Wer selbst mitspielt oder schon am Ort ist, weiss Bescheid. Gilt fuer alle Geraete des Kontos, auch vor der Bestaetigung
      const presentIds = new Set([
        ...playerIds,
        ...(await findPresentPlayerIds(db, game, startedAt)),
      ]);
      const isPresent = (user: (typeof subscriptions)[number]["user"]) => {
        const playerId = user?.playerId ?? user?.playerRequest?.playerId;
        return !!playerId && presentIds.has(playerId);
      };
      await sendTo(
        subscriptions.filter(({ endpoint, preferences, follows, user }) => {
          const wants = (kind: PushCategory) => {
            const mode = parsePreferences(preferences)[kind];
            return (
              mode === "all" ||
              (mode === "followed" &&
                follows.some(({ playerId }) => playerIds.includes(playerId)))
            );
          };
          return (
            endpoint !== senderEndpoint &&
            (isForEveryone || !isPresent(user)) &&
            wants(category) &&
            !(coveredBy && wants(coveredBy))
          );
        }),
        // Je Spiel steht nur die neueste Nachricht auf dem Handy, am Ende das Ergebnis
        {
          ...message,
          tag: `${isForEveryone ? category : "game"}-${game.id}`,
        },
        {
          isUrgent: true,
          ttlSeconds,
          // Hoechstens 32 Zeichen
          topic: isForEveryone
            ? `${category.slice(0, 4)}${game.id.replaceAll("-", "").slice(4)}`
            : game.id.replaceAll("-", ""),
        },
      );
    },
    // Persoenliche Nachricht an alle Geraete dieser Konten, unabhaengig von den Einstellungen
    notifyUsers: async (userIds: string[], message: PushMessage) => {
      if (!send || !userIds.length) return;
      await sendTo(
        await db.pushSubscription.findMany({
          where: { userId: { in: userIds } },
        }),
        message,
        { isUrgent: true },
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

import { z } from "zod";
import { dateTimeSchema } from "./date";

// Wuerfe und Ereignisse aus dem BiPo Knecht. Je Art ein eigenes Schema fuer "data".

const cup = z.number().int().min(0).max(9);

// Position auf dem Tisch in Becherdurchmessern: Ursprung Becher 1, x nach rechts, y nach hinten, aus Sicht des Werfers
export const spotSchema = z.strictObject({ x: z.number(), y: z.number() });

const edgeContactSchema = z.strictObject({ cup, angle: z.number() });

// Ball an der Becherkante. angle: Stelle am Rand in Grad (0 = vorne zum Werfer, positiv = rechts)
export const edgeSchema = z.strictObject({
  cup,
  side: z.enum([
    "vorne",
    "vorne-rechts",
    "rechts",
    "hinten-rechts",
    "hinten",
    "hinten-links",
    "links",
    "vorne-links",
  ]),
  angle: z.number().optional(),
  double: z.boolean().optional(),
  second: edgeContactSchema.optional(),
  contacts: z.array(edgeContactSchema).optional(),
  count: z.number().int().optional(),
  spinOut: z.boolean().optional(), // war im Becher und ist wieder rausgeflogen
});

// Alle Beruehrungen der Reihe nach: Kante (Becher, Winkel) oder Tisch (Stelle)
export const touchesSchema = z
  .array(z.union([edgeContactSchema, spotSchema]))
  .max(20);
export type BallTouch = z.infer<typeof touchesSchema>[number];
// Airball aus Sicht des Werfers, bezogen auf die stehenden Becher
export const airballSideSchema = z.enum(["links", "rechts"]);

// Zugzeit eines Wurfs in Millisekunden, ohne Pausen. hold: Ball in der Hand bis zum Wurf, gap: Abstand zum Wurf davor.
// Estimated: nur geschaetzt (Spieler nicht angetippt, anderes Handy, nachgetragen)
const duration = z.number().min(0).max(3_600_000);
export const timingSchema = z.strictObject({
  hold: duration.optional(),
  holdEstimated: z.boolean().optional(),
  gap: duration.optional(),
  gapEstimated: z.boolean().optional(),
});
export type ThrowTiming = z.infer<typeof timingSchema>;

const timing = timingSchema.optional();
const touches = touchesSchema.optional();
const edge = edgeSchema.optional();
const bounceSpot = spotSchema.optional(); // wo der Ball vor dem Treffer auf dem Tisch aufkam
const bouncer = z.boolean().optional();
const nothing = z.strictObject({});

const throwSchemas = [
  z.object({
    type: z.literal("hit"),
    data: z.strictObject({ cupIndex: cup, edge, touches, timing }),
  }),
  // cupIndex: nur in einem alten Eintrag
  z.object({
    type: z.literal("miss"),
    data: z.strictObject({
      // "Vom Tisch": nach Kante oder Tisch (oder beim Trickshot) ueber den Tisch hinaus. Nullwurf, kein Airball
      offTable: z.literal(true).optional(),
      spot: spotSchema.optional(),
      edge,
      cupIndex: cup.optional(),
      touches,
      timing,
    }),
  }),
  z.object({
    type: z.literal("airball"),
    data: z.strictObject({ side: airballSideSchema.optional(), timing }),
  }),
  z.object({
    type: z.literal("bomb"),
    data: z.strictObject({
      cupIndex1: cup,
      cupIndex2: cup.optional(),
      cupIndex3: cup.optional(),
      cupIndex4: cup.optional(),
      bouncer,
      bounceSpot,
      edge,
      touches,
      timing,
    }),
  }),
  z.object({
    type: z.literal("bouncer"),
    data: z.strictObject({
      cupIndex1: cup,
      cupIndex2: cup.optional(),
      bounceSpot,
      edge,
      touches,
      timing,
    }),
  }),
  z.object({
    type: z.literal("trickshot"),
    data: z.strictObject({
      catcherIndex: z.number().int().optional(),
      spot: spotSchema.optional(),
      edge,
      touches,
      timing,
    }),
  }),
  z.object({
    type: z.literal("onfire"),
    data: z.strictObject({
      cupIndex: cup,
      cupIndex2: cup.optional(),
      bouncer,
      bounceSpot,
      edge,
      touches,
      timing,
    }),
  }),
  z.object({
    type: z.literal("ballsback"),
    data: z.strictObject({
      cupIndex1: cup,
      cupIndex2: cup.optional(),
      bouncer,
      bounceSpot,
      edge,
      touches,
      timing,
    }),
  }),
  // cupIndex fehlt in einem alten Eintrag
  z.object({
    type: z.literal("lastCup"),
    data: z.strictObject({
      cupIndex: cup.optional(),
      double: z.boolean().optional(),
      bouncer,
      bounceSpot,
      edge,
      touches,
      timing,
    }),
  }),
  z.object({
    type: z.literal("deathcup"),
    data: z.strictObject({ cups: z.array(cup), timing }),
  }),
  z.object({
    type: z.literal("owncup"),
    data: z.strictObject({ cups: z.array(cup) }),
  }),
  z.object({
    type: z.literal("penalty"),
    data: z.strictObject({
      card: z.enum(["yellow", "red"]),
      cups: z.array(cup),
      reason: z.string().optional(),
    }),
  }),
] as const;

// Ereignisse ohne Wurf: Sie gehoeren zu einer Seite, aber zu keinem Spieler
const markerSchemas = [
  z.object({ type: z.literal("turnStart"), data: nothing }),
  z.object({ type: z.literal("reRack"), data: nothing }),
  z.object({ type: z.literal("nachwurf"), data: nothing }),
  z.object({ type: z.literal("overtime"), data: nothing }),
] as const;

export const gameEventSchema = z
  .discriminatedUnion("type", [...throwSchemas, ...markerSchemas])
  .and(
    z.object({
      side: z.union([z.literal(0), z.literal(1)]),
      position: z.number().int().min(0).nullable(), // Platz des Werfers im Team, null bei Ereignissen ohne Wurf
      time: dateTimeSchema.nullable(),
    }),
  );

export type GameEvent = z.infer<typeof gameEventSchema>;
export type GameEventType = GameEvent["type"];

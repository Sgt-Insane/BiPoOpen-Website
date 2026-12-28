import { findPlace, normalize, type PlaceInput } from "@bipo/shared";
import type { Db, Prisma } from "@bipo/db";
import { ApiError } from "../errors";

type Tx = Prisma.TransactionClient;

const getPlace = async (tx: Tx, id: string) => {
  const place = await tx.location.findUnique({ where: { id } });
  if (!place) throw new ApiError(404, "Diesen Ort gibt es nicht");
  return place;
};
const toData = ({ address, radius, isFixed, ...place }: PlaceInput) => ({
  ...place,
  isFixed,
  address: address || null,
  radius: isFixed ? (radius ?? null) : null,
});

const requireFreeName = async (tx: Tx, name: string, ownId?: string) => {
  const others = await tx.location.findMany({
    where: { isFixed: true, id: { not: ownId } },
  });
  if (others.some((other) => normalize(other.name) === normalize(name)))
    throw new ApiError(409, `${name} gibt es schon`);
};

const movePlace = async (tx: Tx, fromId: string, intoId: string) => {
  const move = { where: { locationId: fromId }, data: { locationId: intoId } };
  await tx.game.updateMany(move);
  await tx.competition.updateMany(move);
  await tx.location.delete({ where: { id: fromId } });
};
// Genaue Orte im Umkreis gehen in den bekannten Orten auf. Liegen mehrere bekannte nah beieinander, zaehlt der naechste
const absorbNearby = async (tx: Tx) => {
  const places = await tx.location.findMany({ where: { approx: false } });
  const fixed = places.filter(({ isFixed }) => isFixed);
  for (const place of places) {
    const into = place.isFixed ? undefined : findPlace(place, fixed);
    if (into) await movePlace(tx, place.id, into.id);
  }
};

export const createPlace = (db: Db, input: PlaceInput) =>
  db.$transaction(async (tx) => {
    if (input.isFixed) await requireFreeName(tx, input.name);
    const { id } = await tx.location.create({ data: toData(input) });
    if (input.isFixed) await absorbNearby(tx);
    return id;
  });

export const updatePlace = (db: Db, id: string, input: PlaceInput) =>
  db.$transaction(async (tx) => {
    const place = await getPlace(tx, id);
    if (place.approx && input.isFixed)
      throw new ApiError(400, "Von diesem Ort ist nur der Ortsteil bekannt");
    if (input.isFixed) await requireFreeName(tx, input.name, id);
    await tx.location.update({ where: { id }, data: toData(input) });
    if (input.isFixed) await absorbNearby(tx);
    return id;
  });

// Alle Spiele wandern zum anderen Ort. Laesst sich nicht rueckgaengig machen
export const mergePlaces = (db: Db, fromId: string, intoId: string) =>
  db.$transaction(async (tx) => {
    if (fromId === intoId) throw new ApiError(400, "Das ist derselbe Ort");
    await getPlace(tx, fromId);
    await getPlace(tx, intoId);
    await movePlace(tx, fromId, intoId);
    return intoId;
  });

export const deletePlace = (db: Db, id: string) =>
  db.$transaction(async (tx) => {
    await getPlace(tx, id);
    // Auch ausgeblendete Spiele zaehlen, sie lassen sich wiederherstellen
    if (await tx.game.count({ where: { locationId: id } }))
      throw new ApiError(
        409,
        "Hier wurde schon gespielt, führe den Ort mit einem anderen zusammen",
      );
    if (await tx.competition.count({ where: { locationId: id } }))
      throw new ApiError(409, "Hier findet ein Turnier statt");
    await tx.location.delete({ where: { id } });
    return id;
  });

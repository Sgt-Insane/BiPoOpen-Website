// Mehrere Handys in einem Knecht-Spiel: wer traegt wofuer ein?
//
// Jedes Handy hat eine Bindung:
// - side null: ganzer Tisch / "Fuer alle eintragen" (auch Schiri-Modus). Allein: das eine Handy. Mit anderen Handys:
//   hoechstens eines, die anderen sehen dann, dass es fuer alle eintraegt, und tragen selbst nichts ein.
// - side gesetzt, position null: Tischende dieses Teams (alle Spieler des Teams)
// - side und position gesetzt: genau dieser Spieler
// Spieler, die kein Handy abdeckt (z.B. ohne eigenes Handy), traegt jedes Handy mit ein, bevorzugt das eigene Team.

type Side = 0 | 1;
export type LiveDeviceBinding = { side: Side | null; position: number | null };
export type LiveDevice = LiveDeviceBinding & {
  id: string;
  name: string | null;
  joinedAt: Date;
};

// Ein Spieler, ein Tischende und "fuer alle" gehoeren hoechstens einem Handy
export const isBindingTaken = (
  devices: (LiveDeviceBinding & { id: string })[],
  binding: LiveDeviceBinding,
  exceptId?: string,
) =>
  devices.some(
    (device) =>
      device.id !== exceptId &&
      device.side === binding.side &&
      (binding.side === null || device.position === binding.position),
  );

// Ein weiteres Handy kommt dazu: hatte bisher ein einzelnes Handy den ganzen Tisch, steht es jetzt am anderen Tischende.
// Traegt in einer Runde mit mehreren Handys eines fuer alle ein, bleibt das so.
export const withJoinedDevice = <T extends LiveDeviceBinding>(
  devices: T[],
  joined: T,
): T[] => [
  ...devices.map((device) =>
    device.side === null && devices.length === 1
      ? {
          ...device,
          side: joined.side === null ? null : joined.side ? 0 : 1,
          position: null,
        }
      : device,
  ),
  joined,
];

// Handy, das (mit anderen Handys im Spiel) gerade fuer alle eintraegt
export const getTrackerDevice = <T extends LiveDeviceBinding>(devices: T[]) =>
  devices.length > 1
    ? (devices.find((device) => device.side === null) ?? null)
    : null;

// Deckt ein Handy diesen Spieler ab?
const covers = (device: LiveDeviceBinding, side: number, position: number) =>
  device.side === null ||
  (device.side === side &&
    (device.position === null || device.position === position));

// Darf dieses Handy fuer den Spieler eintragen? Mit nur einem Handy immer.
export const canDeviceEnter = (
  devices: LiveDevice[],
  deviceId: string | null,
  side: number,
  position: number,
) => {
  const me = devices.find((device) => device.id === deviceId);
  if (!me || devices.length < 2) return true;
  // Ein anderes Handy traegt fuer alle ein: dieses traegt nichts ein
  if (devices.some((device) => device.side === null && device.id !== me.id))
    return false;
  if (covers(me, side, position)) return true;
  if (devices.some((device) => covers(device, side, position))) return false;
  // Niemand deckt den Spieler ab (kein eigenes Handy): die Handys seines Teams, hat das Team keins, jedes Handy
  return me.side === side || !devices.some((device) => device.side === side);
};

// Fuer Hinweise, die nur ein Handy zeigen soll (z.B. "Shot-Zeit"): das erste Handy des Teams, sonst das erste ueberhaupt
export const getTeamDevice = (devices: LiveDevice[], side: number) => {
  const sorted = [...devices].sort(
    (a, b) => a.joinedAt.getTime() - b.joinedAt.getTime(),
  );
  return sorted.find((device) => device.side === side) ?? sorted[0] ?? null;
};

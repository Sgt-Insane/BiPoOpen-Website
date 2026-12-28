import { describe, expect, it } from "vitest";
import {
  canDeviceEnter,
  getTeamDevice,
  getTrackerDevice,
  isBindingTaken,
  withJoinedDevice,
  type LiveDevice,
} from "../../src/knecht/devices";

const device = (
  id: string,
  side: 0 | 1 | null,
  position: number | null,
  joinedAt = 0,
): LiveDevice => ({
  id,
  name: id,
  side,
  position,
  joinedAt: new Date(joinedAt),
});

describe("Mehrere Handys: wer traegt wofuer ein", () => {
  it("ein einzelnes Handy traegt alles ein", () => {
    const devices = [device("a", 0, 0)];
    expect(canDeviceEnter(devices, "a", 1, 0)).toBe(true);
  });

  it("jeder Spieler traegt mit seinem Handy nur selbst ein", () => {
    const devices = [
      device("a", 0, 0),
      device("b", 0, 1),
      device("c", 1, 0),
      device("d", 1, 1),
    ];
    expect(canDeviceEnter(devices, "a", 0, 0)).toBe(true);
    expect(canDeviceEnter(devices, "a", 0, 1)).toBe(false);
    expect(canDeviceEnter(devices, "a", 1, 0)).toBe(false);
  });

  it("Spieler ohne Handy traegt ein Handy seines Teams mit ein", () => {
    // 2 gegen 2, Spieler 1 von Team 0 hat kein Handy
    const devices = [device("a", 0, 0), device("c", 1, 0), device("d", 1, 1)];
    expect(canDeviceEnter(devices, "a", 0, 1)).toBe(true);
    expect(canDeviceEnter(devices, "c", 0, 1)).toBe(false);
    expect(canDeviceEnter(devices, "c", 0, 0)).toBe(false);
  });

  it("hat ein Team gar kein Handy, traegt jedes Handy fuer es ein", () => {
    const devices = [device("a", 0, 0), device("b", 0, 1)];
    expect(canDeviceEnter(devices, "a", 1, 0)).toBe(true);
    expect(canDeviceEnter(devices, "b", 1, 0)).toBe(true);
  });

  it("ein Tischende deckt alle Spieler seines Teams ab", () => {
    const devices = [device("a", 0, null), device("b", 1, null)];
    expect(canDeviceEnter(devices, "a", 0, 1)).toBe(true);
    expect(canDeviceEnter(devices, "b", 0, 1)).toBe(false);
  });

  it("ein Platz gehoert hoechstens einem Handy", () => {
    const devices = [device("a", 0, 0), device("b", 1, null)];
    expect(isBindingTaken(devices, { side: 0, position: 0 })).toBe(true);
    expect(isBindingTaken(devices, { side: 0, position: 0 }, "a")).toBe(false);
    expect(isBindingTaken(devices, { side: 1, position: null })).toBe(true);
    expect(isBindingTaken(devices, { side: 1, position: 0 })).toBe(false);
  });

  it("wer den ganzen Tisch hatte, steht nach einem Beitritt am anderen Tischende", () => {
    const joined = withJoinedDevice(
      [device("a", null, null)],
      device("b", 1, 0),
    );
    expect(
      joined.map((entry) => [entry.id, entry.side, entry.position]),
    ).toEqual([
      ["a", 0, null],
      ["b", 1, 0],
    ]);
  });

  it("traegt ein Handy fuer alle ein, tragen die anderen nichts ein", () => {
    const devices = [
      device("a", null, null),
      device("b", 0, 0),
      device("c", 1, 0),
    ];
    expect(canDeviceEnter(devices, "a", 0, 0)).toBe(true);
    expect(canDeviceEnter(devices, "a", 1, 0)).toBe(true);
    expect(canDeviceEnter(devices, "b", 0, 0)).toBe(false);
    expect(canDeviceEnter(devices, "c", 1, 0)).toBe(false);
    expect(getTrackerDevice(devices)?.id).toBe("a");
    // allein ist es kein "fuer alle"
    expect(getTrackerDevice([device("a", null, null)])).toBeNull();
  });

  it("fuer alle eintragen kann nur ein Handy", () => {
    const devices = [device("a", null, null), device("b", 0, 0)];
    expect(isBindingTaken(devices, { side: null, position: null }, "b")).toBe(
      true,
    );
    expect(isBindingTaken(devices, { side: null, position: null }, "a")).toBe(
      false,
    );
  });

  it("wer in einer Runde fuer alle eintraegt, bleibt dabei, wenn ein Handy dazukommt", () => {
    const joined = withJoinedDevice(
      [device("a", null, null), device("b", 0, 0)],
      device("c", 1, 0),
    );
    expect(joined.map((entry) => [entry.id, entry.side])).toEqual([
      ["a", null],
      ["b", 0],
      ["c", 1],
    ]);
  });

  it('Hinweise wie "Shot-Zeit" zeigt nur das erste Handy des Teams', () => {
    const devices = [
      device("b", 1, 0, 2),
      device("a", 0, 0, 1),
      device("c", 1, 1, 3),
    ];
    expect(getTeamDevice(devices, 1)?.id).toBe("b");
    // Team ohne Handy: das erste Handy ueberhaupt
    expect(
      getTeamDevice([device("b", 1, 0, 2), device("c", 1, 1, 3)], 0)?.id,
    ).toBe("b");
  });
});

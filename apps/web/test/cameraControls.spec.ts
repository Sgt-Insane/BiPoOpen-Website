import { describe, expect, it } from "vitest";
import { readControls, toConstraints } from "../app/utils/cameraControls";

const trackWith = (capabilities: object, settings: object = {}) =>
  ({
    getCapabilities: () => capabilities,
    getSettings: () => settings,
  }) as unknown as MediaStreamTrack;

describe("Kamera-Einstellungen", () => {
  it("zeigt nur, was die Kamera kann", () => {
    const { controls, values } = readControls(
      trackWith({
        zoom: { min: 1, max: 1 },
        exposureMode: ["continuous"],
        exposureTime: { min: 1, max: 500 },
      }),
    );
    expect(controls).toEqual({
      zoom: null,
      exposureTimes: [],
      iso: null,
      focusLock: false,
    });
    expect(toConstraints(controls, values, {})).toEqual({});
  });

  it("kann ohne getCapabilities umgehen", () => {
    expect(
      readControls({ getSettings: () => ({}) } as unknown as MediaStreamTrack)
        .controls.zoom,
    ).toBeNull();
  });

  it("stellt Weitwinkel, kurze Belichtung und festen Fokus zusammen ein", () => {
    const settings = { zoom: 1, iso: 200, focusDistance: 2.5 };
    const { controls, values } = readControls(
      trackWith(
        {
          zoom: { min: 0.5, max: 8, step: 0.1 },
          exposureMode: ["continuous", "manual"],
          exposureTime: { min: 5, max: 100, step: 1 },
          iso: { min: 50, max: 3200, step: 1 },
          focusMode: ["continuous", "manual"],
        },
        settings,
      ),
    );
    expect(controls.exposureTimes).toEqual([80, 40, 20, 10]);
    expect(toConstraints(controls, values, settings)).toEqual({
      zoom: 1,
      exposureMode: "continuous",
      focusMode: "continuous",
    });
    expect(
      toConstraints(
        controls,
        { zoom: 0.5, exposureTime: 20, iso: 800, focusLocked: true },
        settings,
      ),
    ).toEqual({
      zoom: 0.5,
      exposureMode: "manual",
      exposureTime: 20,
      iso: 800,
      focusMode: "manual",
      focusDistance: 2.5,
    });
  });
});

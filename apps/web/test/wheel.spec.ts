import { expect, it } from "vitest";
import {
  drawWeighted,
  getSpinRotation,
  getWheelSlices,
  getWheelWeights,
} from "../app/utils/wheel";

it("gibt dem Team mit den wenigsten Spielen das groesste Feld", () => {
  expect(getWheelWeights([5, 3, 0])).toEqual([1, 3, 6]);
  expect(getWheelWeights([4, 4])).toEqual([1, 1]);
  expect(getWheelWeights([])).toEqual([]);
});

it("verteilt die Felder lueckenlos auf 360 Grad", () => {
  expect(getWheelSlices([1, 3, 6])).toEqual([
    { start: 0, size: 36 },
    { start: 36, size: 108 },
    { start: 144, size: 216 },
  ]);
});

it("zieht nach Gewicht", () => {
  const weights = [1, 3, 6];
  expect(
    [0, 0.099, 0.1, 0.399, 0.4, 0.999].map((random) =>
      drawWeighted(weights, random),
    ),
  ).toEqual([0, 0, 1, 1, 2, 2]);
  const counts = [0, 0, 0];
  for (let i = 0; i < 1000; i++) counts[drawWeighted(weights, i / 1000)]!++;
  expect(counts).toEqual([100, 300, 600]);
});

it("haelt mit dem gezogenen Feld unter dem Zeiger", () => {
  let rotation = 0;
  for (const slice of getWheelSlices(getWheelWeights([6, 5, 2, 0])))
    for (const random of [0, 0.5, 0.999]) {
      const next = getSpinRotation(rotation, slice, 5, random);
      const underPointer = (360 - (next % 360)) % 360;
      expect(underPointer).toBeGreaterThan(slice.start);
      expect(underPointer).toBeLessThan(slice.start + slice.size);
      expect(next - rotation).toBeGreaterThanOrEqual(5 * 360);
      rotation = next;
    }
});

import { describe, expect, it } from "vitest";
import { isSamePushKey } from "../app/utils/pushKey";

describe("isSamePushKey", () => {
  const bytes = new Uint8Array([4, 251, 255, 191, 62]);
  const key = Buffer.from(bytes).toString("base64url");

  it("erkennt denselben Schluessel in beiden Schreibweisen", () => {
    expect(key).toMatch(/[-_]/);
    expect(isSamePushKey(bytes.buffer, key)).toBe(true);
  });
  it("erkennt einen neuen Schluessel", () => {
    expect(isSamePushKey(new Uint8Array([4, 1, 2, 3, 4]).buffer, key)).toBe(
      false,
    );
  });
});

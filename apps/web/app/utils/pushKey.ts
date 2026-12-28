// Der Browser liefert den Schluessel als Bytes, der Server als Base64 (URL-Schreibweise)
export const isSamePushKey = (current: ArrayBuffer, publicKey: string) =>
  btoa(String.fromCharCode(...new Uint8Array(current)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "") === publicKey.replace(/=+$/, "");

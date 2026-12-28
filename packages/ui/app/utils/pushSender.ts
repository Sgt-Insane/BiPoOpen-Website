import { PUSH_ENDPOINT_HEADER } from "@bipo/shared";

// Adresse dieses Geraets beim Push-Dienst. Beim Eintragen mitgeschickt, damit es fuer sein eigenes Spiel keine Nachricht bekommt.
// Gesetzt nur im Browser (apps/web/app/composables/usePush.ts)
export const pushSender = { endpoint: "" };
export const getPushSenderHeaders = () => ({
  [PUSH_ENDPOINT_HEADER]: pushSender.endpoint || undefined,
});

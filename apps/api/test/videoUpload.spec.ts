import { afterAll, beforeAll, expect, it } from "vitest";
import { startApi, type Api } from "./server";

let api: Api;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.stop());

it("nimmt ein fertiges Video fuer ein Spiel an, aber nur einmal", async () => {
  const { data: game } = await api.admin.games.post({
    playedAt: new Date(),
    cupColors: [],
    sides: [
      { score: 10, players: [{ name: "Anna", score: null }] },
      { score: 7, players: [{ name: "Ben", score: null }] },
    ],
  });
  const id = game!.id;
  const body = (start = "....ftyp") => ({
    video: new File([`${start}isom video`], "a.mp4", { type: "video/mp4" }),
    poster: new File([new Uint8Array(20).fill(0xd8).fill(0xff, 0, 1)], "a.jpg"),
    seconds: 65.5,
  });
  const upload = (client: Api["admin"], gameId = id, start?: string) =>
    client.manage.videos({ id: gameId }).upload.post(body(start));
  expect((await upload(api.guest)).error?.status).toBe(401);
  expect((await upload(api.admin, crypto.randomUUID())).error?.status).toBe(
    404,
  );
  expect((await upload(api.admin, id, "<html>..")).error?.status).toBe(400);
  expect((await upload(api.admin)).error).toBeNull();
  expect((await upload(api.admin)).error?.status).toBe(409);
  const video = await fetch(`${api.baseUrl}/api/games/${id}/video`);
  expect(await video.text()).toBe("....ftypisom video");
  expect((await api.guest.games({ id }).get()).data?.hasVideo).toBe(true);
});

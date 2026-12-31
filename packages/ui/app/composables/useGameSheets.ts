import type { Game } from "@bipo/shared";

// Eintragen, Bearbeiten, Uebertragen und Ausblenden in der Verwaltung. Die Masken stehen einmal in deren Layout (GameSheets.vue)
type Done = () => unknown;
const entry = shallowRef<{ value: GameEntry; done: Done }>();
const transfer = shallowRef<{ game: Game; done: Done }>();

export const useGameSheets = () => {
  const api = useApi();
  const ask = useAsk();
  const { run } = useAction();
  return {
    entry,
    transfer,
    openEntry: (value: GameEntry, done: Done) => {
      entry.value = { value, done };
    },
    openTransfer: (game: Game, done: Done) => {
      transfer.value = { game, done };
    },
    hideGame: async (game: Game, done: Done) => {
      if (
        !(await ask(
          "Spiel löschen?",
          "Es verschwindet überall aus Tabellen, Statistik und Elo. Unter „Gelöscht“ lässt es sich wiederherstellen.",
          "Löschen",
        ))
      )
        return;
      if (
        await run(
          () => unwrap(api.games({ id: game.id }).delete()),
          "Spiel gelöscht",
        )
      )
        await done();
    },
    restoreGame: async (game: Game, done: Done) => {
      if (
        await run(
          () => unwrap(api.games({ id: game.id }).restore.post()),
          "Spiel wiederhergestellt",
        )
      )
        await done();
    },
  };
};

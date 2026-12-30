<script setup lang="ts">
import type { GameDetail, LiveGame } from "@bipo/shared";

// Ein Spiel live verfolgen. Das eingetragene Spiel hat spaeter dieselbe Kennung: Geteilte Links zeigen dann das Ergebnis
definePageMeta({ isGray: true, key: (route) => route.path });

const RETRY_MS = 3000;

const api = useApi();
const id = String(useRoute().params.id);
function orNull<T>(request: Promise<T>) {
  return request.catch((error) => {
    if (
      error instanceof ApiRequestError &&
      (error.status === 404 || error.status === 422)
    )
      return null;
    throw error;
  });
}
const loadGame = (): Promise<GameDetail | null> =>
  orNull(unwrap(api.games({ id }).get()));
const { data, error } = await useAsyncData(
  `live-${id}`,
  async (): Promise<{ live: LiveGame | null; game: GameDetail | null }> => {
    const live = await orNull(
      unwrap(api.live({ id }).get({ query: {} })).then(
        (response) => response.live,
      ),
    );
    return {
      live,
      game: live && live.status !== "done" ? null : await loadGame(),
    };
  },
);
if (!data.value || (!data.value.live && !data.value.game))
  throw createError({
    statusCode: error.value ? 500 : 404,
    message: error.value ? undefined : "Dieses Live-Spiel gibt es nicht mehr.",
    fatal: true,
  });

const live = computed(() => data.value!.live);
useServerClock();
const now = useState(`live-now-${id}`, Date.now);
const view = computed(() =>
  live.value ? getLiveView(live.value, now.value) : null,
);
const game = computed(() => data.value!.game ?? view.value!.game);
const isRunning = computed(
  () =>
    !data.value!.game &&
    (live.value?.status === "live" || live.value?.status === "saving"),
);

const title = computed(() => {
  if (!isRunning.value)
    return live.value?.status === "aborted" ? "Abgebrochen" : "Endstand";
  return live.value!.state.isPaused && !view.value!.isOver
    ? "Pausiert"
    : "Live";
});

// ─── Neue Wuerfe: Jede Anfrage wartet beim Server, bis sich etwas aendert ───
const { showFor } = useNewAchievements();
let isActive = false;
let timer: ReturnType<typeof setInterval> | undefined;
const watchGame = async () => {
  while (isActive && isRunning.value) {
    const pause = (ms: number) =>
      new Promise((resolve) => setTimeout(resolve, ms));
    if (document.hidden) {
      await pause(500);
      continue;
    }
    try {
      const { live: next } = await unwrap(
        api.live({ id }).get({
          query: {
            since: live.value!.version,
            viewerCount: live.value!.stream?.viewerCount ?? 0,
          },
        }),
      );
      if (next)
        data.value = {
          live: next,
          game: next.status === "done" ? await loadGame() : null,
        };
    } catch (reason) {
      // Weggeraeumt: Dann gibt es nur noch das eingetragene Spiel
      if (reason instanceof ApiRequestError && reason.status === 404) {
        const finished = await loadGame().catch(() => null);
        if (finished) data.value = { live: null, game: finished };
        return;
      }
      await pause(RETRY_MS);
    }
  }
};
const isFilming = ref(false);
onMounted(() => {
  isActive = true;
  isFilming.value = isFilmingEnabled();
  now.value = serverNow();
  timer = setInterval(() => {
    now.value = serverNow();
  }, 10_000);
  void watchGame();
  // Vom Knecht hierher: Was ist durch die Spiele neu dazugekommen?
  void showFor(takeNewGames());
});
onBeforeUnmount(() => {
  isActive = false;
  clearInterval(timer);
});

// Passt ein neuer Stand nicht zum angezeigten Feld, wird es neu aufgebaut
const fieldKey = ref(0);

const names = computed(() => game.value.sides.map(getSideName));
const score = computed(() =>
  game.value.sides.map((side) => formatScore(side.score)).join(" : "),
);
usePageMeta(
  () => `${title.value}: ${names.value.join(" gegen ")}`,
  () =>
    isRunning.value
      ? `Es steht ${score.value}. Hier live verfolgen`
      : `Ergebnis: ${score.value}`,
  () => ({
    kicker: isRunning.value ? "Live verfolgen" : title.value,
    versus: game.value.sides.map(({ team, players }) =>
      team
        ? { name: team.name, imageId: team.logoId, isTeam: !!team.logoId }
        : {
            name: players.map(({ player }) => player?.name ?? "?").join(" & "),
            imageId: players.length === 1 ? players[0]!.player?.imageId : null,
          },
    ) as [PreviewFace, PreviewFace],
  }),
);
</script>

<template>
  <div class="live">
    <PageHeader :title="title"
      ><template #actions
        ><span v-if="view?.minute != null && isRunning" class="minute"
          >{{ view.minute }}'</span
        ></template
      ></PageHeader
    >
    <MatchElement
      :match="{ ...game, hasEvents: false }"
      :is-live="isRunning && !view?.isOver"
      show-chip
      :timestamp="isRunning ? undefined : 'date'"
    >
      <template v-if="isRunning" #bottom
        ><p class="phase">
          <b>{{ view!.phase }}</b>{{
            live!.status === "saving"
              ? "wird gerade eingetragen"
              : view!.lastThrow
          }}
        </p></template
      >
    </MatchElement>
    <template v-if="isRunning && live!.state.startSide !== null">
      <ClientOnly
        ><LiveField :key="fieldKey" :live="live!" @reset="fieldKey++"
      /></ClientOnly>
      <LiveWinChance
        v-if="game.events.length > 1 && !view!.isOver"
        :game="game"
        :next-side="view!.nextSide"
      />
    </template>
    <NuxtLink
      v-if="live?.nextId"
      :to="getLivePath(live.nextId)"
      class="bp-btn bp-btn--wide next"
      >Zur Revanche <i class="pi pi-angle-right"
    /></NuxtLink>
    <!-- Bleibt nach dem Ende noch kurz, die Kamera filmt den Jubel mit -->
    <ClientOnly v-if="live"><LiveStream :live="live" /></ClientOnly>
    <!-- Dieses Handy als Kamera fuer genau dieses Spiel -->
    <NuxtLink
      v-if="isFilming && isRunning && !view!.isOver"
      :to="getFilmingPath(live!.id)"
      class="bp-btn bp-btn--wide"
      ><i class="pi pi-video" /> Dieses Spiel filmen</NuxtLink
    >
    <section v-if="game.events.length" class="bp-card">
      <MatchProgress :game="game" :is-live="isRunning" />
    </section>
    <p v-else class="bp-empty">
      {{
        isRunning
          ? "Noch kein Wurf. Der Spielverlauf erscheint hier von selbst."
          : "Zu diesem Spiel gibt es keinen Spielverlauf."
      }}
    </p>
  </div>
</template>

<style scoped>
.live {
  max-width: 760px;
  margin: 0 auto;
  padding-top: 8px;
}
.live > :not(:first-child, .bp-empty) {
  margin-top: 12px;
}
.minute {
  margin-left: auto;
  color: var(--bp-text-muted);
  font-weight: 700;
}
.phase {
  margin: 0;
  color: var(--bp-text-muted);
  font-size: 13px;
}
.phase b {
  display: block;
  color: var(--bp-text-strong);
  font-size: 14px;
}
.bp-card {
  padding: 4px 14px 14px;
}
</style>

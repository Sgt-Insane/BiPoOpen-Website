<script setup lang="ts">
import {
  KNECHT_PATH,
  LOBBY_PATH,
  type Competition,
  type CompetitionDetail,
} from "@bipo/shared";

type Mode = "open" | "league" | "cup";
type OpenPairing = {
  id: string;
  stage: Stage;
  matchup: Matchup;
  names: [string, string];
  wins: [number, number];
};

const { isAddGameOpen, shownCompetition } = useSheets();
const api = useApi();
const { run } = useAction();
const { storedCode } = useLobby();

const mode = ref<Mode>("open");
const divisionId = ref("");
const pairingId = ref<string>();
const divisions = shallowRef<CompetitionDetail[]>([]);
const cup = shallowRef<{
  detail: CompetitionDetail;
  pairings: OpenPairing[];
}>();
const isLoaded = ref(false);
const runningGame = ref<string>();

// Eingetragen wird immer in der neuesten Saison
const getCurrentSeason = (competitions: Competition[]) => {
  const season = competitions
    .flatMap(({ season }) => season ?? [])
    .sort()
    .at(-1);
  return competitions.filter((competition) => competition.season === season);
};
const loadCup = async (slug: string) => {
  const [detail, standings] = await Promise.all([
    unwrap(api.competitions({ slug }).get()),
    unwrap(api.competitions({ slug }).standings.get()),
  ]);
  const getName = (id: string) =>
    detail.teams.find((team) => team.id === id)?.name ?? "";
  const pairings = detail.stages.flatMap((stage) =>
    stage.matchups.flatMap((matchup): OpenPairing[] => {
      const result = standings.matchups.find(
        ({ matchupId }) => matchupId === matchup.id,
      );
      const { id, team1Id, team2Id, isBye } = matchup;
      return isBye || !team1Id || !team2Id || result?.winnerTeamId
        ? []
        : [
            {
              id,
              stage,
              matchup,
              names: [getName(team1Id), getName(team2Id)],
              wins: result?.wins ?? [0, 0],
            },
          ];
    }),
  );
  return { detail, pairings };
};
// Bei jedem Oeffnen neu, damit Runde und offene Paarungen stimmen
watch(isAddGameOpen, async (isOpen) => {
  if (!isOpen) return;
  const stored = loadKnechtGame();
  runningGame.value = stored ? getKnechtTitle(stored) : undefined;
  const { id: shownId, type: shownType } = shownCompetition.value ?? {};
  mode.value =
    shownType === "league" || shownType === "cup" ? shownType : "open";
  pairingId.value = undefined;
  isLoaded.value = false;
  await run(async () => {
    const current = getCurrentSeason(await unwrap(api.competitions.get()));
    const leagues = current
      .filter(({ type }) => type === "league")
      .sort((a, b) => (a.division ?? 0) - (b.division ?? 0));
    const cupSlug = current.find(({ type }) => type === "cup")?.slug;
    [divisions.value, cup.value] = await Promise.all([
      Promise.all(
        leagues.map(({ slug }) => unwrap(api.competitions({ slug }).get())),
      ),
      cupSlug ? loadCup(cupSlug) : undefined,
    ]);
    if (divisions.value.some(({ competition }) => competition.id === shownId))
      divisionId.value = shownId!;
    else divisionId.value ||= divisions.value[0]?.competition.id ?? "";
  });
  isLoaded.value = true;
});

const MODES = computed(() => [
  { value: "open" as const, label: "Offen", color: "var(--bp-text-secondary)" },
  ...(!isLoaded.value || divisions.value.length
    ? [{ value: "league" as const, label: "Liga", color: "#2AA3B8" }]
    : []),
  ...(!isLoaded.value || cup.value
    ? [{ value: "cup" as const, label: "Cup", color: "#EA5160" }]
    : []),
]);
const divisionTabs = computed(() =>
  divisions.value.map(({ competition }) => ({
    value: competition.id,
    label: `${competition.division}. Liga`,
  })),
);

const entry = computed((): GameEntry => {
  if (mode.value === "league") {
    const detail = divisions.value.find(
      ({ competition }) => competition.id === divisionId.value,
    );
    return {
      detail,
      stage: detail?.stages.find(({ type }) => type === "season"),
    };
  }
  if (mode.value === "cup") {
    const pairing = cup.value?.pairings.find(
      ({ id }) => id === pairingId.value,
    );
    return {
      detail: cup.value?.detail,
      stage: pairing?.stage,
      matchup: pairing?.matchup,
    };
  }
  return {};
});
// Ist eine gewaehlt, macht die Liste Platz fuer das Ergebnis
const shownPairings = computed(
  () =>
    cup.value?.pairings.filter(
      ({ id }) => !pairingId.value || id === pairingId.value,
    ) ?? [],
);

// Beim Antippen gleich nach dem Bewegungssensor fragen, auf dem iPhone geht das nur so
const goToLobby = (path: string) => {
  void requestBumpPermission();
  isAddGameOpen.value = false;
  return navigateTo(path);
};
const { showFor } = useNewAchievements();
const onSaved = (gameId: string) => {
  void refreshNuxtData();
  void showFor([gameId]);
};
const waitingFor = computed(() => {
  if (mode.value === "cup" && !entry.value.matchup)
    return cup.value?.pairings.length || !isLoaded.value
      ? "Paarung wählen"
      : "Keine Paarung offen";
  return mode.value === "league" && !entry.value.detail ? "Liga wählen" : "";
});
</script>

<template>
  <GameEntrySheet
    v-model:visible="isAddGameOpen"
    :entry="entry"
    :waiting-for="waitingFor"
    can-track
    @saved="onSaved"
  >
    <template #top>
      <div v-if="runningGame || storedCode" class="phones">
        <a
          v-if="runningGame"
          :href="KNECHT_PATH"
          class="bp-btn bp-btn--wide running"
          ><i class="pi pi-play" /><span
            ><b>Laufendes Spiel fortsetzen</b
            ><small>{{ runningGame }}</small></span
          ></a
        >
        <button
          v-if="storedCode"
          type="button"
          class="bp-btn bp-btn--wide"
          @click="goToLobby(`${LOBBY_PATH}/${storedCode}`)"
        >
          <i class="pi pi-arrow-right" />Zurück in die Lobby {{ storedCode }}
        </button>
      </div>
      <SegmentTabs v-model="mode" :options="MODES" label="Spielart" />
      <p v-if="mode !== 'open' && !isLoaded" class="bp-empty">Wird geladen …</p>
      <SegmentTabs
        v-else-if="mode === 'league' && divisions.length > 1"
        v-model="divisionId"
        :options="divisionTabs"
        label="Liga"
      />
      <template v-else-if="mode === 'cup'">
        <p v-if="!cup?.pairings.length" class="bp-empty">
          Im League Cup ist gerade keine Paarung offen.
        </p>
        <template v-else>
          <span class="bp-label"
            >Paarung{{ pairingId ? " (antippen zum Ändern)" : "" }}</span
          >
          <div class="pairings">
            <button
              v-for="{ id, names, wins, stage } in shownPairings"
              :key="id"
              type="button"
              class="pairing"
              :aria-pressed="id === pairingId"
              @click="pairingId = pairingId ? undefined : id"
            >
              <span>{{ names[0] }}</span><b>{{
                stage.bestOf > 1 ? `${wins[0]}:${wins[1]}` : "–"
              }}</b
              ><span>{{ names[1] }}</span>
            </button>
          </div>
        </template>
      </template>
    </template>
    <!-- Handys verbinden oder per PIN beitreten: Die Teams waehlt man dort in der Lobby -->
    <template #footer>
      <button
        type="button"
        class="bp-btn bp-btn--wide"
        @click="goToLobby(`${LOBBY_PATH}?neu`)"
      >
        <span aria-hidden="true">🍻</span> Mit anderen spielen
      </button>
    </template>
  </GameEntrySheet>
</template>

<style scoped>
.phones {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.running {
  height: auto;
  padding-block: 8px;
  border-color: var(--main-color);
}
.running span {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.running small {
  color: var(--bp-text-muted);
  font-weight: 500;
}
.pairings {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.pairing {
  display: grid;
  grid-template-columns: 1fr 36px 1fr;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 6px 12px;
  border: 1px solid var(--bp-border-strong);
  border-radius: 12px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.2;
}
.pairing:hover {
  background: var(--bp-fill-soft);
}
.pairing[aria-pressed="true"] {
  border-color: var(--main-color);
  background: var(--bp-primary-faint);
}
.pairing b {
  color: var(--bp-text-muted);
}
</style>

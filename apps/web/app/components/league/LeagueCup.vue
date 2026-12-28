<script setup lang="ts">
const props = defineProps<{ data: CompetitionData }>();
const emit = defineEmits<{ changed: [] }>();

const stages = computed(() => props.data.detail.stages);
const rounds = computed(() =>
  getCupRounds(getActiveTeams(props.data.detail.teams).length),
);
// Anfangs die zuletzt ausgeloste Runde
const roundIndex = ref(String(Math.max(0, stages.value.length - 1)));
const index = computed(() => Number(roundIndex.value));
const roundOptions = computed(() =>
  rounds.value.map(({ name }, position) => ({
    value: String(position),
    label: name,
  })),
);
const change = (step: number) => {
  roundIndex.value = String(index.value + step);
};

const stage = computed(() => stages.value[index.value]);
const getTeam = (id: string | null | undefined) =>
  props.data.detail.teams.find((team) => team.id === id);
const byes = computed(
  () =>
    stage.value?.matchups.flatMap(({ isBye, team1Id }) =>
      isBye ? (getTeam(team1Id) ?? []) : [],
    ) ?? [],
);
const pairings = computed(
  () =>
    stage.value?.matchups
      .filter(({ isBye }) => !isBye)
      .map((matchup) =>
        getSeries(props.data, stage.value!, matchup, stage.value!.name),
      ) ?? [],
);
const isSeries = computed(() => (stage.value?.bestOf ?? 1) > 1);
const played = computed(() =>
  pairings.value
    .filter(({ winner }) => winner !== null)
    .sort(
      (a, b) =>
        (a.games[0]?.playedAt?.getTime() ?? 0) -
        (b.games[0]?.playedAt?.getTime() ?? 0),
    ),
);
const open = computed(() =>
  pairings.value.filter(({ winner }) => winner === null),
);

const isFinal = computed(() => index.value === rounds.value.length - 1);
const winner = computed(() =>
  isFinal.value && played.value[0]
    ? played.value[0].teams[played.value[0].winner!]
    : undefined,
);
// Fuer die naechste Runde liegen die Sieger und Freilose der laufenden schon im Lostopf
const pot = computed(() => {
  if (index.value !== stages.value.length) return [];
  return (
    stages.value
      .at(-1)
      ?.matchups.flatMap(
        ({ id }) =>
          getTeam(
            props.data.standings.matchups.find(
              ({ matchupId }) => matchupId === id,
            )?.winnerTeamId,
          ) ?? [],
      ) ?? []
  );
});
const teamLists = computed(() =>
  [
    {
      title: "Im Lostopf",
      count: `${pot.value.length}/${rounds.value[index.value]?.teamCount}`,
      teams: pot.value,
    },
    { title: "Freilose", count: byes.value.length, teams: byes.value },
  ].filter(({ teams }) => teams.length),
);
const seriesLists = computed(() =>
  [
    { title: "Gespielt", series: played.value },
    { title: "Ausstehend", series: open.value },
  ].filter(({ series }) => series.length),
);

const openId = ref<string>();
const isSheetOpen = ref(false);
const openSeries = computed(() =>
  pairings.value.find(({ id }) => id === openId.value),
);
const show = (id: string) => {
  openId.value = id;
  isSheetOpen.value = true;
};
</script>

<template>
  <p v-if="!rounds.length" class="bp-empty">Der League Cup startet in Kürze.</p>
  <div v-else class="LeagueCup">
    <div class="round-nav">
      <button
        type="button"
        aria-label="Vorherige Runde"
        :disabled="index <= 0"
        @click="change(-1)"
      >
        <i class="pi pi-chevron-left" />
      </button>
      <PillSelect
        v-model="roundIndex"
        :options="roundOptions"
        label="Runde"
        class="round-select"
      />
      <button
        type="button"
        aria-label="Nächste Runde"
        :disabled="index >= rounds.length - 1"
        @click="change(1)"
      >
        <i class="pi pi-chevron-right" />
      </button>
    </div>

    <div v-if="winner" class="winner">
      <PlayerAvatar is-team :name="winner.name" :image-id="winner.logoId" />
      <div>
        <p class="bp-subtitle">Pokalsieger</p>
        <h2 class="sheet-title">{{ winner.name }}</h2>
      </div>
    </div>
    <p v-if="!stage" class="bp-empty">
      Die Begegnungen dieser Runde stehen noch nicht fest.
    </p>

    <section v-for="{ title, count, teams } in teamLists" :key="title">
      <h2 class="group-title">
        {{ title }}<span>{{ count }}</span>
      </h2>
      <div class="teams">
        <div v-for="team in teams" :key="team.id" class="team">
          <PlayerAvatar
            is-team
            :name="team.name"
            :image-id="team.logoId"
          /><span v-fit-text>{{ team.name }}</span>
        </div>
      </div>
    </section>
    <section v-for="{ title, series } in seriesLists" :key="title">
      <h2 class="group-title">
        {{ title }}<span>{{ series.length }}</span>
      </h2>
      <div v-if="isSeries" class="teams">
        <LeagueSeriesCard
          v-for="entry in series"
          :key="entry.id"
          :series="entry"
          :is-final="isFinal"
          @open="show(entry.id)"
        />
      </div>
      <template v-for="{ id, games, match } in series" v-else :key="id">
        <GameCard v-if="games[0]" :game="games[0]" @changed="emit('changed')" />
        <MatchElement v-else :match="match" compact />
      </template>
    </section>
    <LeagueSeriesSheet
      v-model:visible="isSheetOpen"
      :series="openSeries"
      @changed="emit('changed')"
    />
  </div>
</template>

<style scoped>
.round-nav {
  position: sticky;
  z-index: 3;
  top: calc(var(--app-header-height) + var(--league-bar-height));
  display: flex;
  gap: 8px;
  padding: 12px 0;
  background: var(--bp-bg);
}
.round-nav button {
  width: 40px;
  height: 36px;
  padding: 0;
  border: 1px solid var(--bp-border-strong);
  border-radius: 999px;
  background: var(--bp-surface);
  color: var(--main-color);
}
.round-nav button:disabled {
  opacity: 0.3;
}
.round-select {
  flex: 1;
}
.round-select :deep(select) {
  color: var(--main-color);
  text-align: center;
  text-align-last: center;
}
section {
  margin-bottom: 20px;
}
.group-title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
  color: var(--main-color);
  font-size: 16px;
}
.group-title span {
  min-width: 20px;
  padding: 0 6px;
  border-radius: 10px;
  background: var(--main-color);
  color: white;
  font-size: 12px;
  line-height: 20px;
  text-align: center;
}
.teams {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 6px;
}
.team {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 5px 8px;
  border: 1px solid var(--bp-border);
  border-radius: 10px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font-size: 14px;
  font-weight: 600;
  --avatar-size: 30px;
}
.team > span:last-child {
  overflow: hidden;
  white-space: nowrap;
}
.winner {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-bottom: 16px;
  padding: 15px;
  border: 1.5px solid #e2b93b;
  border-radius: 14px;
  background: var(--bp-gold-card);
  --avatar-size: 60px;
}
@media (width <= 900px) {
  .teams {
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  }
  .team {
    font-size: 12px;
  }
}
</style>

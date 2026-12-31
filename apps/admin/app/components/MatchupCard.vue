<script setup lang="ts">
// Eine Paarung: ihre Spiele und, solange sie nicht entschieden ist, der Knopf zum Eintragen
const props = defineProps<{
  data: CompetitionData;
  stage: Stage;
  matchup: Matchup;
  canChange?: boolean;
}>();
const emit = defineEmits<{ changed: []; change: [] }>();
const { openEntry } = useGameSheets();

const games = computed(() =>
  props.data.games
    .filter(({ matchupId }) => matchupId === props.matchup.id)
    .reverse(),
);
const result = computed(() =>
  props.data.standings.matchups.find(
    ({ matchupId }) => matchupId === props.matchup.id,
  ),
);
const getName = (id: string | null) =>
  props.data.detail.teams.find((team) => team.id === id)?.name;
const isReady = computed(
  () => !!props.matchup.team1Id && !!props.matchup.team2Id,
);
const series = computed(() => {
  if (props.stage.bestOf < 2 || !games.value.length || !result.value) return "";
  const winner = getName(result.value.winnerTeamId);
  return `${getName(props.matchup.team1Id)} ${result.value.wins.join(" : ")} ${getName(props.matchup.team2Id)}${winner ? ` · ${winner} ist weiter` : ""}`;
});
</script>

<template>
  <div v-if="matchup.isBye" class="bye bp-help">
    Freilos: <b>{{ getName(matchup.team1Id) }}</b>
  </div>
  <div v-else>
    <p v-if="series" class="bp-help series">{{ series }}</p>
    <GameCard
      v-for="game in games"
      :key="game.id"
      :game="game"
      editable
      @changed="emit('changed')"
    />
    <MatchElement
      v-if="!result?.winnerTeamId"
      :match="toOpenMatch(data.detail, matchup)"
      compact
    >
      <template #bottom>
        <div class="actions">
          <button
            v-if="canChange && !games.length"
            type="button"
            class="bp-btn bp-btn--small"
            @click="emit('change')"
          >
            Paarung ändern
          </button>
          <button
            v-if="isReady"
            type="button"
            class="bp-btn bp-btn--small bp-btn--primary"
            @click="
              openEntry({ detail: data.detail, stage, matchup }, () =>
                emit('changed'),
              )
            "
          >
            Eintragen
          </button>
        </div>
      </template>
    </MatchElement>
  </div>
</template>

<style scoped>
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  margin-top: 4px;
}
.actions:empty {
  display: none;
}
.bye {
  margin-bottom: 6px;
  padding: 9px 12px;
  border: 1px dashed var(--bp-border-strong);
  border-radius: 10px;
}
.series {
  margin: 0 2px 4px;
}
</style>

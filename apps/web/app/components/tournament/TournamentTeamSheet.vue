<script setup lang="ts">
const visible = defineModel<boolean>("visible", { required: true });
const props = defineProps<{ data: CompetitionData; teamId?: string }>();
const emit = defineEmits<{ changed: [] }>();

const team = computed(() =>
  props.data.detail.teams.find(({ id }) => id === props.teamId),
);
// In der Reihenfolge des Spielplans, erst die Gruppe, dann K.o.
const matchups = computed(() =>
  props.data.detail.stages.flatMap((stage) =>
    stage.matchups
      .filter(
        ({ team1Id, team2Id }) =>
          team1Id === props.teamId || team2Id === props.teamId,
      )
      .map((matchup) => ({ stage, matchup })),
  ),
);
</script>

<template>
  <BottomSheet v-model:visible="visible">
    <template #header>
      <TeamSheetHead v-if="team" :team="team">
        <template v-for="(player, index) in team.players" :key="player.id"
          >{{ index ? " & " : ""
          }}<NuxtLink
            :to="getPlayerPath(player)"
            class="player"
            @pointerdown.stop
            >{{ player.name }}</NuxtLink
          ></template
        >
      </TeamSheetHead>
    </template>
    <p v-if="!matchups.length" class="bp-empty">Noch keine Spiele.</p>
    <div v-for="{ stage, matchup } in matchups" :key="matchup.id">
      <p class="bp-label">{{ stage.name }}</p>
      <TournamentMatch
        :data="data"
        :matchup="matchup"
        @changed="emit('changed')"
      />
    </div>
  </BottomSheet>
</template>

<style scoped>
.player {
  color: var(--main-color);
  font-weight: 600;
}
.bp-label {
  margin: 6px 0 4px;
}
</style>

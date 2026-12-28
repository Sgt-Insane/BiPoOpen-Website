<script setup lang="ts">
const props = defineProps<{ data: CompetitionData }>();
const emit = defineEmits<{ changed: [] }>();

const ko = computed(() => getKoRounds(props.data.detail));
// Je zwei Paarungen fuehren in dieselbe der naechsten Runde
const getPairs = (matches: KoMatch[]) =>
  Array.from({ length: Math.ceil(matches.length / 2) }, (_, index) =>
    matches.slice(index * 2, index * 2 + 2),
  );
</script>

<template>
  <p v-if="!ko.rounds.length" class="bp-empty">
    Die K.o.-Phase steht noch nicht fest.
  </p>
  <div v-else class="TournamentBracket">
    <section
      v-for="({ stage, matches }, round) in ko.rounds"
      :key="stage.id"
      class="round"
    >
      <h2>{{ stage.name }}</h2>
      <div v-if="round < ko.rounds.length - 1" class="matches">
        <div
          v-for="(pair, index) in getPairs(matches)"
          :key="index"
          class="pair"
        >
          <div
            v-for="{ matchup, placeholders } in pair"
            :key="matchup.id"
            class="slot"
            :class="{ 'has-previous': round }"
          >
            <TournamentMatch
              :data="data"
              :matchup="matchup"
              :placeholders="placeholders"
              @changed="emit('changed')"
            />
          </div>
        </div>
      </div>
      <div v-else class="matches final">
        <div
          v-for="{ matchup, placeholders } in matches"
          :key="matchup.id"
          class="slot is-last"
          :class="{ 'has-previous': round }"
        >
          <TournamentMatch
            :data="data"
            :matchup="matchup"
            :placeholders="placeholders"
            @changed="emit('changed')"
          />
        </div>
        <!-- Unter dem Finale, das genau zwischen den Halbfinals bleibt -->
        <div v-if="ko.thirdPlace" class="third-place">
          <h2>{{ ko.thirdPlace.stage.name }}</h2>
          <TournamentMatch
            v-for="{ matchup, placeholders } in ko.thirdPlace.matches"
            :key="matchup.id"
            :data="data"
            :matchup="matchup"
            :placeholders="placeholders"
            @changed="emit('changed')"
          />
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.TournamentBracket {
  display: flex;
  gap: calc(2 * var(--line-length));
  padding: 16px 0 8px;
  overflow-x: auto;
  --line-length: 15px;
}
.round {
  display: flex;
  flex: 1 0 350px;
  flex-direction: column;
}
h2 {
  margin-bottom: 8px;
  color: var(--main-color);
  font-size: 13px;
  text-align: center;
}
.matches {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: center;
}
/* Oben so viel Platz wie unten beim Spiel um Platz 3 */
.final {
  display: grid;
  grid-template-rows: 1fr auto 1fr;
}
.final > .slot {
  grid-row: 2;
}
.pair {
  display: flex;
  flex: 1;
  flex-direction: column;
}
.slot {
  position: relative;
  display: flex;
  flex: 1;
  align-items: center;
  padding: 4px 0;
}
.slot > * {
  flex: 1;
  min-width: 0;
}
.slot.is-last {
  flex: none;
}
.third-place {
  grid-row: 3;
  padding-top: 24px;
}
.TournamentBracket :deep(.Match) {
  margin-bottom: 0;
}
/* Linien: aus der Paarung heraus, senkrecht zur Nachbarin und in die naechste Runde hinein */
.slot:not(.is-last)::after,
.pair .slot:not(:only-child)::before,
.has-previous > :first-child::before {
  content: "";
  position: absolute;
  background: var(--bp-border-strong);
}
.slot:not(.is-last)::after {
  top: 50%;
  right: calc(-1 * var(--line-length));
  width: var(--line-length);
  height: 2px;
}
.pair .slot:not(:only-child)::before {
  right: calc(-1 * var(--line-length));
  width: 2px;
}
.pair .slot:first-child::before {
  top: 50%;
  bottom: 0;
}
.pair .slot:last-child::before {
  top: 0;
  bottom: 50%;
}
.has-previous > :first-child::before {
  top: 50%;
  left: calc(-1 * var(--line-length));
  width: var(--line-length);
  height: 2px;
}
@media (width <= 900px) {
  .TournamentBracket {
    --line-length: 12px;
  }
  .round {
    flex-basis: 220px;
  }
}
</style>

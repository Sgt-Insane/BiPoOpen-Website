<script setup lang="ts">
import {
  getAccuracy,
  getThrowStats,
  type GameDetail,
  type Pair,
} from "@bipo/shared";

// Diagramm, Trefferquoten und Wuerfe eines mit dem BiPo Knecht gezaehlten Spiels
const props = defineProps<{ game: GameDetail; isLive?: boolean }>();

const colors = computed(
  () =>
    ([0, 1] as const).map((side) =>
      getSideColor(props.game.cupColors, side),
    ) as Pair<string>,
);
const stats = computed(() => getThrowStats(props.game.events, props.game));
const accuracies = computed(() =>
  stats.value.map((players, side) => {
    const hits = players.reduce((sum, entry) => sum + entry.hits, 0);
    const throws = players.reduce((sum, entry) => sum + entry.throws, 0);
    return {
      side: side as 0 | 1,
      hits,
      throws,
      accuracy: getAccuracy({ hits, throws }),
    };
  }),
);
const info = computed(() => {
  const { referee, playedAt, endedAt } = props.game;
  return [
    referee && `Schiri: ${referee}`,
    playedAt &&
      endedAt &&
      `${formatGameClock((endedAt.getTime() - playedAt.getTime()) / 1000)} min`,
  ]
    .filter(Boolean)
    .join(" · ");
});

// Im 1 gegen 1 nur die Wuerfe: Elo und Treffer stehen dort schon oben in der Teamzeile
const isTeamGame = computed(() =>
  props.game.sides.some(({ players }) => players.length > 1),
);
const rows = computed(() => getThrowLog(props.game));
const tab = ref<"players" | "throws">("players");
const TABS = computed(() => [
  {
    value: "players" as const,
    label: "Spieler",
    note: String(props.game.sides.flatMap(({ players }) => players).length),
  },
  {
    value: "throws" as const,
    label: "Würfe",
    note: String(rows.value.filter(({ kind }) => kind === "throw").length),
  },
]);
const wasStoryOpened = ref(false);
const isStoryOpen = ref(false);
const openStory = () => {
  wasStoryOpened.value = isStoryOpen.value = true;
};

const throwList = useTemplateRef("throwList");
const showThrow = async (index: number) => {
  tab.value = "throws";
  await nextTick();
  throwList.value?.show(index);
};
</script>

<template>
  <div class="MatchProgress">
    <header>
      <h3>Spielverlauf</h3>
      <span v-if="info"
        ><i v-if="game.referee" class="pi pi-flag" /> {{ info }}</span
      >
      <button v-if="!isLive" type="button" class="story" @click="openStory">
        <i class="pi pi-share-alt" /> Story-Overlay
      </button>
    </header>
    <BottomSheet v-if="wasStoryOpened" v-model:visible="isStoryOpen">
      <template #header><h2 class="sheet-title">Story-Overlay</h2></template>
      <MatchStory v-if="isStoryOpen" :game="game" />
    </BottomSheet>
    <MatchCupChart :game="game" :colors="colors" @select="showThrow" />

    <div v-if="accuracies.some(({ throws }) => throws)" class="accuracy">
      <div
        v-for="{ side, hits, throws, accuracy } in accuracies"
        :key="side"
        class="accuracy-side"
        :style="{ '--side-color': colors[side] }"
      >
        <b>{{ accuracy }} %</b><small>{{ hits }} von {{ throws }}</small>
        <span class="bar"><span :style="{ width: `${accuracy}%` }" /></span>
      </div>
      <span class="accuracy-title">Trefferquote</span>
    </div>

    <SegmentTabs
      v-if="isTeamGame"
      v-model="tab"
      :options="TABS"
      label="Spielverlauf"
    />
    <MatchPlayers
      v-if="isTeamGame && tab === 'players'"
      :game="game"
      :stats="stats"
      :colors="colors"
    />
    <MatchThrows
      v-else
      ref="throwList"
      :game="game"
      :rows="rows"
      :colors="colors"
    />
  </div>
</template>

<style scoped>
.MatchProgress {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 10px 0 4px;
}
header {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
  font-size: 12px;
  color: var(--bp-text-muted);
  font-variant-numeric: tabular-nums;
}
.story {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  margin: -6px 0 -6px auto;
  padding: 0 10px;
  border: 1px solid var(--bp-border);
  border-radius: 10px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font-size: 12px;
  font-weight: 700;
}
h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
  color: var(--bp-text-strong);
}
/* Team 1 links, Team 2 rechts, die Balken wachsen von der Mitte nach aussen */
.accuracy {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
}
.accuracy-side {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.25;
}
.accuracy-side b {
  font-size: 18px;
  font-weight: 900;
  color: var(--side-color);
}
.accuracy-side small {
  font-size: 12px;
  color: var(--bp-text-muted);
}
.bar {
  display: flex;
  justify-content: flex-end;
  width: 100%;
  height: 6px;
  margin-top: 6px;
  overflow: hidden;
  border-radius: 3px;
  background: var(--bp-fill);
}
.bar span {
  border-radius: 3px;
  background: var(--side-color);
}
.accuracy-side + .accuracy-side {
  align-items: flex-end;
}
.accuracy-side + .accuracy-side .bar {
  justify-content: flex-start;
}
.accuracy-title {
  position: absolute;
  top: 3px;
  left: 50%;
  font-size: 13px;
  font-weight: 700;
  color: var(--bp-text-strong);
  transform: translateX(-50%);
}
</style>

<script setup lang="ts">
const { slides } = useWrapped();
const tournament = computed(() => slides.value.tournament!);

// Bis zu drei Runden nebeneinander, das Viertelfinale blass
const BOX_HALF = 23;
const COLUMN_LAYOUT = [
  { x: 0, width: 88 },
  { x: 104, width: 112 },
  { x: 232, width: 114 },
];
const columns = computed(() => {
  const { rounds } = tournament.value;
  let centers: number[] = [];
  return rounds.map(({ name, matches }, index) => {
    // Erste Spalte gleichmaessig verteilt, danach in der Mitte der beiden Vorgaenger
    centers = matches.map((_, match) => {
      if (!index) return 49 + (match * 58 * 4) / matches.length;
      const top = centers[match * 2] ?? 136;
      return (top + (centers[match * 2 + 1] ?? top)) / 2;
    });
    return {
      ...COLUMN_LAYOUT[index + COLUMN_LAYOUT.length - rounds.length]!,
      name,
      matches,
      centers,
      faded: rounds.length === 3 && !index,
      final: index === rounds.length - 1,
    };
  });
});
const finalColumn = computed(() => columns.value.at(-1));
const fitGroups = computed(() => columns.value.map(() => createFitTextGroup()));

// Verbindungslinien von zwei Spielen zum naechsten
const connectors = computed(() =>
  columns.value.slice(1).flatMap((column, index) => {
    const previous = columns.value[index]!;
    const right = previous.x + previous.width;
    const middle = right + (column.x - right) / 2;
    return column.centers.map((center, match) => ({
      d: `M${right} ${previous.centers[match * 2] ?? center} H${middle} V${previous.centers[match * 2 + 1] ?? center} H${right} M${middle} ${center} H${column.x}`,
      gold: column.final,
    }));
  }),
);

const ROTATIONS = [-4, 3, -2];
const SPARE_PHOTOS = 3;
const photoIds = ref<string[]>([]);
onMounted(async () => {
  photoIds.value = shuffle(await loadPhotoIds(tournament.value.slug)).slice(
    0,
    ROTATIONS.length + SPARE_PHOTOS,
  );
});
// Laedt ein Foto nicht, rueckt das naechste nach
const dropPhoto = (id: string) => {
  photoIds.value = photoIds.value.filter((other) => other !== id);
};
</script>

<template>
  <span class="wr-kick wr-a1 st-kick">{{
    tournament.name.replace(/^Weck /, "").toUpperCase()
  }}</span>
  <h2 class="wr-big wr-a1 st-title">
    {{ tournament.champion.name }}<br />holt den Pott.
  </h2>
  <p class="wr-a1 st-sub">
    {{ tournament.teams }} Teams · {{ tournament.games }} Spiele · ein Sieger
  </p>

  <div class="st-bracket wr-a2">
    <svg
      width="346"
      height="262"
      viewBox="0 0 346 262"
      class="st-lines"
      aria-hidden="true"
    >
      <path
        v-for="(line, lineIndex) in connectors"
        :key="lineIndex"
        :d="line.d"
        :stroke="line.gold ? 'rgba(243,207,107,0.7)' : 'rgba(255,255,255,0.25)'"
        stroke-width="1.5"
        fill="none"
      />
    </svg>
    <div
      v-for="(column, columnIndex) in columns"
      :key="column.name"
      class="st-column"
      :class="{ 'st-column--faded': column.faded }"
    >
      <span
        class="wr-label st-round"
        :class="{ 'st-round--final': column.final }"
        :style="{ left: `${column.x}px` }"
        >{{ column.name.toUpperCase() }}</span
      >
      <div
        v-for="(match, matchIndex) in column.matches"
        :key="matchIndex"
        class="st-box"
        :class="{ 'st-box--final': column.final }"
        :style="{
          left: `${column.x}px`,
          top: `${column.centers[matchIndex]! - BOX_HALF}px`,
          width: `${column.width}px`,
        }"
      >
        <span
          v-for="(team, teamIndex) in match"
          :key="teamIndex"
          class="st-team"
          :class="{ 'st-team--won': team.hasWon }"
        >
          <span v-if="column.faded" class="st-team-name st-team-name--faded">{{
            team.name
          }}</span>
          <span
            v-else
            v-fit-text="fitGroups[columnIndex]"
            class="st-team-name"
            >{{ team.name }}</span
          >
          <b>{{ team.score }}</b>
        </span>
      </div>
    </div>
    <span
      v-if="tournament.final && finalColumn"
      class="st-final-info"
      :style="{
        left: `${finalColumn.x}px`,
        top: `${finalColumn.centers[0]! + 25}px`,
        width: `${finalColumn.width}px`,
      }"
    >
      {{ tournament.final.score
      }}<template v-if="tournament.final.minutes">
        · {{ tournament.final.minutes }} Min.</template
      >
    </span>
  </div>

  <div class="wr-tile wr-a3 st-champion">
    <span class="st-trophy">
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path
          d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3M12 13v4M9 20h6"
        />
      </svg>
    </span>
    <span class="st-champion-text">
      <span class="wr-kick" style="font-size: 10.5px; opacity: 0.85"
        >TURNIERSIEGER</span
      >
      <b v-fit-text>{{ tournament.champion.name }}</b>
      <span>{{
        tournament.champion.players.map(({ name }) => name).join(" & ")
      }}</span>
    </span>
    <span class="st-avatars">
      <WrappedAvatar
        v-for="(player, playerIndex) in tournament.champion.players"
        :key="player.id"
        :name="player.name"
        :image-id="player.imageId"
        :size="34"
        ring="#F7CF5E"
        :style="{ marginLeft: playerIndex ? '-10px' : '0' }"
      />
    </span>
  </div>

  <div v-if="photoIds.length" class="st-photos wr-a4">
    <span class="wr-label">TURNIERFOTOS</span>
    <div class="st-photo-row">
      <div
        v-for="(id, photoIndex) in photoIds.slice(0, ROTATIONS.length)"
        :key="id"
        class="st-photo"
        :style="{
          transform: `rotate(${ROTATIONS[photoIndex]}deg)`,
          marginLeft: photoIndex ? '-6px' : '0',
        }"
      >
        <img :src="getPhotoUrl(id, 300)" alt="" @error="dropPhoto(id)" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.st-kick {
  margin-top: 18px;
  color: #f3cf6b;
}
.st-title {
  margin: 10px 0 6px;
  font-size: 38px;
}
.st-sub {
  margin: 0 0 14px;
  font-size: 14px;
  opacity: 0.8;
}
.st-bracket {
  position: relative;
  flex-shrink: 0;
  width: 346px;
  height: 262px;
}
.st-lines {
  position: absolute;
  top: 0;
  left: 0;
}
.st-column--faded {
  position: absolute;
  inset: 0 auto 0 0;
  width: 96px;
  opacity: 0.5;
  -webkit-mask-image: linear-gradient(90deg, transparent 0%, #000 75%);
  mask-image: linear-gradient(90deg, transparent 0%, #000 75%);

  .st-round {
    left: 10px !important;
  }
}
.st-round {
  position: absolute;
  top: 0;
}
.st-round--final {
  color: #f3cf6b;
  opacity: 1;
}
.st-box {
  position: absolute;
  box-sizing: border-box;
  padding: 3px 8px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.08);
  font-size: 11px;
}
.st-box--final {
  border: 1.5px solid #f3cf6b;
  background: rgba(243, 207, 107, 0.16);
}
.st-team {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 19px;
  opacity: 0.55;
}
.st-team--won {
  font-weight: 800;
  opacity: 1;
}
.st-team-name {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
}
/* Blasse Viertelfinal-Spalte (wie im Design halb ausgeblendet): lange Namen laufen nach rechts aus */
.st-team-name--faded {
  overflow: hidden;
  -webkit-mask-image: linear-gradient(90deg, #000 70%, transparent 100%);
  mask-image: linear-gradient(90deg, #000 70%, transparent 100%);
}
.st-final-info {
  position: absolute;
  font-size: 10.5px;
  text-align: center;
  opacity: 0.7;
}
.st-champion {
  flex-direction: row;
  align-items: center;
  gap: 12px;
  margin-top: 4px;
  padding: 12px 14px;
  background: linear-gradient(135deg, #f7cf5e, #c99016);
  color: #3d2c05;
}
.st-trophy {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.3);
}
.st-champion-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 1px;
  min-width: 0;

  b {
    font-size: 21px;
    white-space: nowrap;
  }
  span:last-child {
    font-size: 12.5px;
    opacity: 0.85;
  }
}
.st-avatars {
  display: flex;
}
.st-photos {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 16px;
}
.st-photo-row {
  display: flex;
  padding: 0 4px;
}
.st-photo {
  flex: 1;
  padding: 5px 5px 14px;
  border-radius: 6px;
  background: #ffffff;
  box-shadow: 0 8px 18px rgba(0, 0, 0, 0.35);

  img {
    display: block;
    width: 100%;
    height: 104px;
    border-radius: 3px;
    background: linear-gradient(135deg, #6b7fb8, #2a3a70);
    object-fit: cover;
  }
}
</style>

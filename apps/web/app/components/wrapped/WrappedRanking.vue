<script setup lang="ts">
const { year, slides } = useWrapped();
const ranking = computed(() => slides.value.ranking!);
const headline = computed(() => {
  const { player, januaryRank } = ranking.value.top[0]!;
  const name = getFirstName(player.name);
  return januaryRank === 1
    ? [`${name} bleibt`, "die Nummer 1."]
    : januaryRank
      ? [`${name} zieht an`, "allen vorbei."]
      : [`${name} steht`, "ganz oben."];
});
const monthLabel = computed(() =>
  new Date(year.value, ranking.value.lastMonth)
    .toLocaleDateString("de-DE", { month: "long" })
    .toUpperCase(),
);
const monthShort = computed(() =>
  WRAPPED_MONTHS[ranking.value.lastMonth]!.toUpperCase(),
);

// Platz je Monat als Linie: Platz 1 oben, ab Platz 14 unten
const rows = computed(() =>
  ranking.value.top.map((row) => {
    const points = row.ranks.flatMap((rank, month) =>
      rank === null
        ? []
        : [{ x: 3 + (month * 74) / 11, y: 4 + (Math.min(rank, 14) - 1) * 2 }],
    );
    const move = row.januaryRank ? row.januaryRank - row.rank : null;
    return {
      ...row,
      points,
      path: points
        .map(
          ({ x, y }, index) =>
            `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`,
        )
        .join(" "),
      color:
        row.rank === 1 ? "#F3CF6B" : (move ?? 0) < 0 ? "#FF8A96" : "#6EE7A0",
      move:
        move === null
          ? { label: "neu", name: "new" }
          : move > 0
            ? { label: `▲ ${move}`, name: "up" }
            : move < 0
              ? { label: `▼ ${-move}`, name: "down" }
              : { label: "=", name: "same" },
    };
  }),
);
</script>

<template>
  <span class="wr-kick wr-a1 sr-kick">WELTRANGLISTE {{ year }}</span>
  <h2 class="wr-big wr-a1 sr-title">
    {{ headline[0] }}<br />{{ headline[1] }}
  </h2>

  <div class="sr-box wr-a2">
    <span class="sr-box-head"
      ><span class="wr-label">TOP 5 IM {{ monthLabel }}</span
      ><span class="wr-label">VERLAUF JAN BIS {{ monthShort }}</span></span
    >
    <div v-for="row in rows" :key="row.player.id" class="sr-row">
      <b
        class="wr-big sr-rank"
        :style="{ color: row.rank === 1 ? '#F3CF6B' : '#FFFFFF' }"
        >{{ row.rank }}</b
      >
      <WrappedAvatar
        :name="row.player.name"
        :image-id="row.player.imageId"
        :size="34"
        :ring="row.rank === 1 ? '#F3CF6B' : 'rgba(255,255,255,0.6)'"
      />
      <span class="sr-name">
        <b v-fit-text>{{ row.player.name }}</b>
        <EloChip :rating="row.rating" />
        <span class="sr-january"
          >Januar:
          {{ row.januaryRank ? `Platz ${row.januaryRank}` : "–" }}</span
        >
      </span>
      <svg
        width="80"
        height="34"
        viewBox="0 0 80 34"
        class="sr-spark"
        aria-hidden="true"
      >
        <path
          d="M3 4 H77"
          stroke="rgba(255,255,255,0.15)"
          stroke-dasharray="2 3"
        />
        <path
          :d="row.path"
          fill="none"
          :stroke="row.color"
          stroke-width="2.2"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
        <template v-if="row.points.length">
          <circle
            :cx="row.points[0]!.x"
            :cy="row.points[0]!.y"
            r="3"
            fill="rgba(255,255,255,0.5)"
          />
          <circle
            :cx="row.points.at(-1)!.x"
            :cy="row.points.at(-1)!.y"
            r="3.5"
            :fill="row.color"
          />
        </template>
      </svg>
      <span class="sr-move" :class="`sr-move--${row.move.name}`">{{
        row.move.label
      }}</span>
    </div>
  </div>

  <div v-if="ranking.riser || ranking.jump" class="sr-tiles wr-a3">
    <div v-if="ranking.riser" class="wr-tile sr-tile">
      <span aria-hidden="true" style="font-size: 16px">🚀</span>
      <b v-fit-text>{{ ranking.riser.player.name }}</b>
      <span
        >Aufstieg des Jahres · +{{ ranking.riser.gain }}
        {{ ranking.riser.gain === 1 ? "Platz" : "Plätze" }}</span
      >
    </div>
    <div v-if="ranking.jump" class="wr-tile sr-tile">
      <span aria-hidden="true" style="font-size: 16px">📈</span>
      <b>+{{ formatNumber(ranking.jump.gain) }} Elo</b>
      <span>größter Sprung · {{ ranking.jump.player.name }}</span>
    </div>
  </div>
  <div v-if="ranking.longestLeader" class="wr-tile wr-a4 sr-leader">
    <span aria-hidden="true" style="font-size: 20px">👑</span>
    <span
      ><b
        >{{ ranking.longestLeader.player.name }}:
        {{ ranking.longestLeader.weeks }}
        {{ ranking.longestLeader.weeks === 1 ? "Woche" : "Wochen" }}</b
      >
      auf Platz 1, so lange wie niemand sonst {{ year }}</span
    >
  </div>
</template>

<style scoped>
.sr-kick {
  margin-top: 18px;
  color: #ff8a96;
}
.sr-title {
  margin: 10px 0 14px;
  font-size: 38px;
}
.sr-box {
  display: flex;
  flex-direction: column;
  padding: 10px 10px 6px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.06);
}
.sr-box-head {
  display: flex;
  justify-content: space-between;
  padding: 0 4px 6px;
}
.sr-row {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 60px;
  padding: 0 4px;

  & + & {
    border-top: 1px solid rgba(255, 255, 255, 0.08);
  }
}
.sr-rank {
  width: 18px;
  font-size: 22px;
  text-align: center;
}
.sr-name {
  --bp-fill: rgba(255, 255, 255, 0.12);
  --bp-text: white;
  --bp-text-subtle: rgba(255, 255, 255, 0.65);

  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;

  b {
    font-size: 14px;
    white-space: nowrap;
  }
}
.sr-january {
  font-size: 11.5px;
  line-height: 1.3;
  opacity: 0.7;
}
.sr-spark {
  flex-shrink: 0;
}
.sr-move {
  width: 40px;
  padding: 3px 0;
  border-radius: 8px;
  font-size: 11.5px;
  font-weight: 800;
  text-align: center;
}
.sr-move--up {
  background: rgba(110, 231, 160, 0.18);
  color: #6ee7a0;
}
.sr-move--down {
  background: rgba(242, 92, 107, 0.18);
  color: #ff8a96;
}
.sr-move--same,
.sr-move--new {
  background: rgba(255, 255, 255, 0.1);
  color: rgba(255, 255, 255, 0.8);
}
.sr-tiles {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}
.sr-tile {
  flex: 1;
  gap: 1px;
  min-width: 0;
  padding: 11px 12px;
  background: rgba(255, 255, 255, 0.08);

  b {
    font-size: 17px;
    white-space: nowrap;
  }
  span:last-child {
    font-size: 11.5px;
    line-height: 1.25;
    opacity: 0.8;
  }
}
.sr-leader {
  flex-direction: row;
  align-items: center;
  gap: 10px;
  margin-top: 8px;
  padding: 11px 14px;
  background: rgba(255, 255, 255, 0.08);
  font-size: 13px;
  line-height: 1.3;
}
</style>

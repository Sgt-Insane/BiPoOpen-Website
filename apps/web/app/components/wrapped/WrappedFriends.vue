<script setup lang="ts">
const { year, player: chosen } = useWrapped();
const player = computed(() => chosen.value!);

const rows = computed(() => {
  const { partner, favoriteOpponent, nemesis } = player.value;
  return [
    ...(partner
      ? [
          {
            label: "DEIN LIEBLINGSPARTNER",
            color: "#6EE7A0",
            players: [partner.player],
            text: `${partner.games} ${partner.games === 1 ? "Spiel" : "Spiele"} zusammen`,
            value: `${partner.wins} S`,
          },
        ]
      : []),
    ...(favoriteOpponent
      ? [
          {
            label: "DEIN LIEBLINGSGEGNER",
            color: "#51C4EB",
            players: favoriteOpponent.players,
            value: `${favoriteOpponent.wins}:${favoriteOpponent.losses}`,
            text:
              favoriteOpponent.wins >= favoriteOpponent.losses * 3
                ? "du gewinnst fast immer"
                : `${favoriteOpponent.wins} Siege in ${favoriteOpponent.wins + favoriteOpponent.losses} Spielen`,
          },
        ]
      : []),
    ...(nemesis
      ? [
          {
            label: "DEIN ANGSTGEGNER",
            color: "#FF8F99",
            players: nemesis.players,
            text: `Revanche ${year.value + 1}?`,
            value: `${nemesis.wins}:${nemesis.losses}`,
          },
        ]
      : []),
  ];
});
</script>

<template>
  <span class="wr-kick wr-a1 sf-kick">FREUND &amp; FEIND</span>
  <h2 class="wr-big wr-a1 sf-title">
    Mit wem du<br />gewinnst und<br />gegen wen nicht.
  </h2>
  <div class="sf-list">
    <div
      v-for="({ label, color, players, text, value }, index) in rows"
      :key="label"
      class="wr-tile sf-tile"
      :class="`wr-a${index + 2}`"
    >
      <span class="wr-kick sf-label" :style="{ color }">{{ label }}</span>
      <span class="sf-row">
        <span class="sf-avatars"
          ><WrappedAvatar
            v-for="({ id, name, imageId }, position) in players"
            :key="id"
            :name="name"
            :image-id="imageId"
            :size="44"
            ring="#0C1E47"
            :style="{ marginLeft: position ? '-12px' : '0' }"
        /></span>
        <span class="sf-who"
          ><b v-fit-text>{{ getFirstNames(players) }}</b
          ><span>{{ text }}</span></span
        >
        <b class="wr-big sf-value" :style="{ color }">{{ value }}</b>
      </span>
    </div>
    <p v-if="!rows.length" class="sf-empty wr-a2">
      Noch zu wenige Spiele mit denselben Leuten. Mindestens 3 Spiele gegen
      dieselben Gegner, dann steht hier mehr.
    </p>
  </div>
</template>

<style scoped>
.sf-kick {
  margin-top: 18px;
  color: #51c4eb;
}
.sf-title {
  margin: 10px 0 22px;
  font-size: 40px;
}
.sf-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.sf-tile {
  gap: 10px;
  padding: 16px;
  background: rgba(255, 255, 255, 0.08);
}
.sf-label {
  font-size: 11px;
}
.sf-row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.sf-avatars {
  display: flex;
}
.sf-who {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;

  b {
    font-size: 19px;
    white-space: nowrap;
  }
  span {
    font-size: 13px;
    opacity: 0.8;
  }
}
.sf-value {
  font-size: 30px;
  white-space: nowrap;
}
.sf-empty {
  margin: 0;
  font-size: 15px;
  line-height: 1.4;
  opacity: 0.85;
}
</style>

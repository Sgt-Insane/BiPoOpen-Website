<script setup lang="ts">
const { year, player: chosen, restart } = useWrapped();
const { isBusy, run } = useAction();
const player = computed(() => chosen.value!);
const type = computed(
  () => player.value.type && WRAPPED_TYPES[player.value.type.key],
);
const HEAT = ["rgba(255,255,255,0.13)", "#FF9AA4", "#FFFFFF"];

const canShare = ref(false);
onMounted(() => {
  canShare.value = canShareFiles();
});
const send = (mode: "share" | "download") =>
  run(async () =>
    shareWrappedImage(
      await renderYearCard(player.value, year.value),
      `bipo-wrapped-${year.value}-${player.value.player.slug}-jahr.png`,
      mode,
    ),
  );
</script>

<template>
  <span class="wr-kick wr-a1 ss-kick">DEIN BILD ZUM TEILEN</span>

  <div class="ss-stage wr-a2">
    <div class="ss-card">
      <span class="ss-brand"
        ><img src="/favicon.png" alt="" class="ss-logo" />BIPO WRAPPED
        {{ year }}</span
      >
      <div class="ss-person">
        <WrappedAvatar
          :name="player.player.name"
          :image-id="player.player.imageId"
          :size="62"
          ring="#FFFFFF"
          :ring-width="2.5"
        />
        <span class="ss-person-text">
          <b v-fit-text>{{ player.player.name }}</b>
          <span
            v-if="type"
            class="ss-pill"
            :style="{ background: type.color, color: type.ink }"
            >{{ type.icon }} {{ type.label }}</span
          >
        </span>
      </div>
      <div class="ss-stats">
        <div class="ss-stat">
          <b>{{ player.games }}</b><span>SPIELE</span>
        </div>
        <div class="ss-stat">
          <b>{{ Math.round((player.wins / player.games) * 100) }} %</b
          ><span>SIEGQUOTE</span>
        </div>
        <div class="ss-stat">
          <b>{{ player.rank ? `#${player.rank}` : "–" }}</b><span
            >WELTRANGLISTE</span
          >
        </div>
      </div>
      <div class="ss-days">
        <span class="ss-days-head"
          ><span>SPIELTAGE {{ year }}</span
          ><span
            >{{ player.days }} {{ player.days === 1 ? "TAG" : "TAGE" }} AM
            TISCH</span
          ></span
        >
        <WrappedHeatmap
          :cells="player.heatmap"
          :palette="HEAT"
          :gap="1.1"
          :radius="1.2"
          :month-size="8"
        />
      </div>
      <div v-if="player.partner" class="ss-section">
        <span class="ss-small">LIEBLINGSPARTNER</span>
        <span class="ss-partner">
          <WrappedAvatar
            :name="player.partner.player.name"
            :image-id="player.partner.player.imageId"
            :size="30"
            ring="#FFFFFF"
          />
          <span class="ss-partner-text">
            <b v-fit-text>{{ player.partner.player.name }}</b>
            <span class="ss-dim"
              >{{ player.partner.games }}
              {{ player.partner.games === 1 ? "Spiel" : "Spiele" }} zusammen ·
              {{ player.partner.wins }}
              {{ player.partner.wins === 1 ? "Sieg" : "Siege" }}</span
            >
          </span>
        </span>
      </div>
      <div v-if="player.achievements.length" class="ss-section">
        <span class="ss-small">ERFOLGE</span>
        <span
          v-for="achievement in player.achievements"
          :key="achievement.text"
          class="ss-achievement"
          :class="{ 'ss-achievement--gold': achievement.isGold }"
        >
          <span class="ss-achievement-icon" aria-hidden="true">{{
            achievement.icon
          }}</span>
          <span v-fit-text class="ss-achievement-text">{{
            achievement.text
          }}</span>
        </span>
      </div>
      <div class="ss-footer">
        <span class="ss-url">BIPOOPEN.DE/WRAPPED</span>
      </div>
    </div>
  </div>

  <div style="height: 14px"></div>
  <div class="ss-buttons wr-a3">
    <button
      v-if="canShare"
      type="button"
      class="wr-btn"
      style="background: #ffffff; color: #c93848"
      :disabled="isBusy"
      @click="send('share')"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.4"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path
          d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"
        /></svg
      >Teilen
    </button>
    <button
      type="button"
      class="wr-btn"
      :class="{ 'ss-full': !canShare }"
      style="background: rgba(255, 255, 255, 0.14); color: #ffffff"
      :disabled="isBusy"
      @click="send('download')"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.4"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg
      >Speichern
    </button>
  </div>
  <button type="button" class="ss-again" @click="restart">
    Nochmal ansehen ↺
  </button>
</template>

<style scoped>
.ss-kick {
  margin-top: 4px;
  color: #ff9aa4;
  text-align: center;
}
.ss-stage {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: 0;
}
.ss-card {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: 306px;
  height: 544px;
  overflow: hidden;
  padding: 20px 20px 16px;
  border-radius: 18px;
  background: linear-gradient(170deg, #f25c6b 0%, #c93848 26%, #0c1e47 70%);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45);
}
.ss-brand {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 10.5px;
  font-weight: 900;
  letter-spacing: 0.6px;
}
.ss-logo {
  width: 24px;
  height: 24px;
  margin: -6px -2px -6px -3px;
  object-fit: contain;
}
.ss-person {
  display: flex;
  align-items: center;
  gap: 14px;
}
.ss-person-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 7px;
  min-width: 0;

  b {
    font-size: 23px;
    line-height: 1;
    white-space: nowrap;
  }
}
.ss-pill {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  height: 22px;
  padding: 0 10px;
  border-radius: 11px;
  font-size: 11px;
  font-weight: 800;
}
.ss-stats {
  display: flex;
  padding: 2px 0;
}
.ss-stat {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  gap: 2px;

  & + & {
    border-left: 1px solid rgba(255, 255, 255, 0.18);
  }
  b {
    font-size: 24px;
    letter-spacing: -0.6px;
  }
  span {
    font-size: 8.5px;
    font-weight: 800;
    letter-spacing: 0.9px;
    opacity: 0.7;
  }
}
.ss-days {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ss-days-head {
  display: flex;
  justify-content: space-between;
  font-size: 8.5px;
  font-weight: 800;
  letter-spacing: 0.9px;

  span:first-child {
    opacity: 0.7;
  }
  span:last-child {
    opacity: 0.95;
  }
}
.ss-section {
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.ss-small {
  font-size: 8.5px;
  font-weight: 800;
  letter-spacing: 0.9px;
  opacity: 0.7;
}
.ss-achievement {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  font-weight: 700;
}
.ss-achievement--gold {
  color: #f7cf5e;
}
.ss-achievement-icon {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 13px;
  background: rgba(255, 255, 255, 0.1);
  font-size: 14px;
}
.ss-achievement--gold .ss-achievement-icon {
  background: rgba(247, 207, 94, 0.22);
}
.ss-achievement-text {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
}
.ss-footer {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.15);
}
.ss-partner {
  display: flex;
  align-items: center;
  gap: 10px;
}
.ss-partner-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 1px;
  min-width: 0;

  b {
    font-size: 14px;
    white-space: nowrap;
  }
  span {
    font-size: 11px;
  }
}
.ss-dim {
  opacity: 0.7;
}
.ss-url {
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 1.2px;
  opacity: 0.7;
}
.ss-buttons {
  position: relative;
  z-index: 4;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.ss-full {
  grid-column: 1 / -1;
}
.ss-again {
  all: unset;
  position: relative;
  z-index: 4;
  margin-top: 12px;
  color: #ffffff;
  font-size: 13px;
  text-align: center;
  opacity: 0.7;
  cursor: pointer;
}
.ss-again:focus-visible {
  outline: 2px solid #ffffff;
  outline-offset: 2px;
}
</style>

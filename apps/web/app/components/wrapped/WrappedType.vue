<script setup lang="ts">
const { year, player: chosen } = useWrapped();
const { isBusy, run } = useAction();
const player = computed(() => chosen.value!);
const result = computed(() => player.value.type!);
const type = computed(() => WRAPPED_TYPES[result.value.key]);
const share = () =>
  run(async () =>
    shareWrappedImage(
      await renderTypeCard(player.value, year.value),
      `bipo-wrapped-${year.value}-${player.value.player.slug}-spielertyp.png`,
      "share",
    ),
  );
</script>

<template>
  <span class="wr-kick wr-a1 st-kick" :style="{ color: type.color }">{{
    type.isRare ? "DEIN SELTENER SPIELERTYP" : "DEIN SPIELERTYP"
  }}</span>

  <div class="st-card wr-a2" :class="{ 'st-card--rare': type.isRare }">
    <div class="st-shield" :style="{ background: type.rim }"></div>
    <div
      class="st-shield st-shield--inner"
      :style="{ background: type.fill }"
    ></div>
    <div v-if="type.isRare" class="st-shield st-shield--inner st-shine"></div>
    <span v-if="type.isRare" class="st-rare" :style="{ color: type.color }"
      >★ SELTEN</span
    >
    <div class="st-content" :style="{ color: type.ink }">
      <span class="st-icon" aria-hidden="true">{{ type.icon }}</span>
      <span class="st-article">{{ type.article }}</span>
      <span
        class="wr-big st-name"
        :style="{ fontSize: `${type.titleSize}px` }"
        >{{ type.title }}</span
      >
      <span v-fit-text class="st-player">{{
        player.player.name.toUpperCase()
      }}</span>
      <div class="st-stats">
        <span
          v-for="stat in WRAPPED_CARD_STATS"
          :key="stat.key"
          class="st-stat"
          :class="{ 'st-stat--highlight': type.highlight === stat.key }"
        >
          <b>{{ result.card[stat.key] }}</b><span>{{ stat.label }}</span>
        </span>
      </div>
      <span class="st-footer">BIPO WRAPPED {{ year }}</span>
    </div>
  </div>

  <p class="wr-a3 st-sentence">
    <template v-for="(part, partIndex) in result.sentence" :key="partIndex"
      ><b v-if="part.isBold">{{ part.text }}</b
      ><template v-else>{{ part.text }}</template></template
    >
  </p>

  <div class="wr-a3 st-icons" aria-hidden="true">
    <span
      v-for="(other, key) in WRAPPED_TYPES"
      :key="key"
      class="st-icon-dot"
      :style="{
        background: key === result.key ? other.color : 'rgba(255,255,255,0.1)',
        boxShadow:
          other.isRare && key !== result.key
            ? 'inset 0 0 0 1.5px #F3CF6B'
            : 'none',
      }"
      >{{ other.icon }}</span
    >
  </div>

  <div class="wr-a4 st-rule">
    <span class="st-rule-label" :style="{ color: type.color }"
      >SO WIRD MAN<br />{{ type.plainTitle.toUpperCase() }}</span
    >
    <span class="st-rule-text">{{ type.rule }}</span>
  </div>

  <div style="flex: 1"></div>
  <button
    type="button"
    class="wr-btn wr-a4"
    :style="{ background: type.color, color: type.ink }"
    :disabled="isBusy"
    @click="share"
  >
    Karte teilen
  </button>
</template>

<style scoped>
.st-kick {
  margin-top: 14px;
  text-align: center;
}
.st-card {
  position: relative;
  flex-shrink: 0;
  align-self: center;
  width: 262px;
  height: 392px;
  margin-top: 14px;
  filter: drop-shadow(0 16px 30px rgba(0, 0, 0, 0.45));
}
.st-card--rare {
  margin-top: 20px;
}
.st-shield {
  position: absolute;
  inset: 0;
  clip-path: polygon(50% 0, 100% 8%, 100% 88%, 50% 100%, 0 88%, 0 8%);
}
.st-shield--inner {
  inset: 7px;
}
/* Glanz der seltenen Karten, laeuft langsam ueber die Karte */
.st-shine {
  background: linear-gradient(
    115deg,
    transparent 18%,
    rgba(255, 255, 255, 0.7) 32%,
    transparent 44%,
    rgba(255, 255, 255, 0.45) 62%,
    transparent 74%
  );
  background-size: 250% 100%;
  mix-blend-mode: overlay;
  animation: st-shine 4s ease-in-out infinite alternate;
}
@keyframes st-shine {
  from {
    background-position: 100% 0;
  }
  to {
    background-position: 0 0;
  }
}
.st-rare {
  position: absolute;
  top: -9px;
  left: 50%;
  z-index: 3;
  padding: 3px 11px;
  border-radius: 999px;
  background: #141414;
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 1.4px;
  white-space: nowrap;
  transform: translateX(-50%);
}
.st-content {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 32px 22px 0;
}
.st-icon {
  font-size: 54px;
  line-height: 1;
}
.st-article {
  min-height: 15px;
  margin-top: 6px;
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 1.2px;
  opacity: 0.8;
}
.st-name {
  text-align: center;
  hyphens: manual;
}
.st-player {
  box-sizing: border-box;
  width: 100%;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1.5px solid rgba(0, 0, 0, 0.2);
  font-size: 15px;
  font-weight: 900;
  letter-spacing: 1px;
  text-align: center;
  white-space: nowrap;
}
.st-stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 5px 18px;
  padding: 8px 8px 0;
}
.st-stat {
  display: flex;
  align-items: baseline;
  gap: 6px;

  b {
    font-size: 19px;
  }
  span {
    font-size: 12.5px;
    font-weight: 800;
    letter-spacing: 0.5px;
    opacity: 0.85;
  }
}
.st-stat--highlight {
  margin: 0 -6px;
  padding: 0 6px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.45);
}
.st-footer {
  margin-top: 8px;
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 1.2px;
  opacity: 0.7;
}
.st-sentence {
  margin: 16px 4px 0;
  font-size: 15px;
  line-height: 1.4;
  text-align: center;
  opacity: 0.92;
}
.st-icons {
  display: flex;
  justify-content: center;
  gap: 3px;
  margin-top: 12px;
}
.st-icon-dot {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 12px;
  font-size: 12.5px;
}
.st-rule {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.07);
  font-size: 12px;
  line-height: 1.35;
}
.st-rule-label {
  padding-top: 1px;
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 1px;
  white-space: nowrap;
}
.st-rule-text {
  opacity: 0.85;
}

@media (prefers-reduced-motion: reduce) {
  .st-shine {
    animation: none;
  }
}
</style>

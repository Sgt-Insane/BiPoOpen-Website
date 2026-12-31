<script setup lang="ts">
const route = useRoute();
const { isTournamentsOpen, isAddGameOpen } = useSheets();
const { storedCode } = useLobby();
// Punkt am Plus: Ein Spiel im Knecht laeuft noch oder man ist in einer Lobby. Er fuehrt ueber "Spiel eintragen" zurueck
const isKnechtRunning = ref(false);
onMounted(() => {
  isKnechtRunning.value = !!loadKnechtGame();
});
</script>

<template>
  <nav class="AppBottomNav" aria-label="Hauptnavigation">
    <template v-for="(item, index) in MAIN_NAV_ITEMS" :key="item.label">
      <button
        v-if="index === MAIN_NAV_ITEMS.length / 2"
        type="button"
        class="item add"
        aria-label="Spiel eintragen"
        @click="isAddGameOpen = true"
      >
        <span
          class="plus"
          :class="{ 'is-running': isKnechtRunning || storedCode }"
          ><i class="pi pi-plus" /></span
        >Spiel
      </button>
      <NuxtLink
        v-if="item.to"
        :to="item.to"
        class="item"
        :class="{
          'is-active': isNavItemActive(item, route, isTournamentsOpen),
        }"
        ><img :src="item.icon" alt="" />{{ item.label }}</NuxtLink
      >
      <button
        v-else
        type="button"
        class="item"
        :class="{
          'is-active': isNavItemActive(item, route, isTournamentsOpen),
        }"
        @click="isTournamentsOpen = true"
      >
        <img :src="item.icon" alt="" />{{ item.label }}
      </button>
    </template>
  </nav>
</template>

<style scoped>
.is-running {
  position: relative;
}
.is-running::after {
  content: "";
  position: absolute;
  top: -2px;
  right: -2px;
  width: 12px;
  height: 12px;
  border: 2px solid var(--bp-surface);
  border-radius: 50%;
  background: #1f9d55;
}
.AppBottomNav {
  display: none;
}
@media (width <= 900px) {
  .AppBottomNav {
    position: fixed;
    z-index: 99;
    right: 0;
    bottom: 0;
    left: 0;
    display: flex;
    height: calc(var(--app-bottom-nav-height) + env(safe-area-inset-bottom));
    padding-bottom: env(safe-area-inset-bottom);
    border-top: 1px solid var(--bp-border-strong);
    background: var(--bp-surface);
    box-shadow: 0 -4px 16px rgba(0, 0, 0, 0.12);
  }
}
.item {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  background: none;
  color: var(--bp-text-secondary);
  font-size: 11px;
  line-height: 1.2;
  text-decoration: none;
  white-space: nowrap;
  -webkit-tap-highlight-color: transparent;
}
img {
  width: 38px;
  height: 38px;
  object-fit: contain;
  filter: grayscale(1) contrast(1.3) brightness(0.85);
  opacity: 0.8;
  transition:
    filter 0.2s ease,
    opacity 0.2s ease;
}
.is-active {
  color: var(--main-color);
}
.is-active img {
  filter: none;
  opacity: 1;
}
/* Roter Kreis, ragt ueber die Leiste, Beschriftung auf Hoehe der anderen */
.add {
  justify-content: flex-end;
  padding-bottom: 6px;
  color: var(--main-color);
  font-weight: 700;
}
.plus {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  margin-bottom: 3px;
  border-radius: 50%;
  background: var(--main-color);
  box-shadow:
    0 0 0 4px var(--bp-surface),
    0 4px 12px rgba(234, 81, 96, 0.4);
  color: white;
  transition: transform 0.15s ease;
}
.plus .pi {
  font-size: 16px;
  font-weight: 700;
}
.add:active .plus {
  transform: scale(0.94);
}
</style>

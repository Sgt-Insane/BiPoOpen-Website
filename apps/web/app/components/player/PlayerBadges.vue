<script setup lang="ts">
import type { PlayerAchievements } from "@bipo/shared";
import Dialog from "primevue/dialog";

const props = defineProps<{ achievements: PlayerAchievements }>();
const titles = computed(() => getTitleEntries(props.achievements));
const groups = computed(() => [
  {
    key: "milestone",
    label: "Meilensteine",
    entries: getBadgeEntries(props.achievements, "milestone"),
  },
  {
    key: "performance",
    label: "Leistung",
    entries: getBadgeEntries(props.achievements, "performance"),
  },
]);

const isOpen = ref(false);
const selected = shallowRef<AchievementEntry>();
const open = (entry: AchievementEntry) => {
  selected.value = entry;
  isOpen.value = true;
};
const dateFormat = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
});
</script>

<template>
  <div class="PlayerBadges">
    <h3 class="is-title">Titel</h3>
    <button
      v-for="entry in titles"
      :key="entry.id"
      type="button"
      class="title"
      :class="{ 'is-locked': !entry.isUnlocked }"
      @click="open(entry)"
    >
      <span class="title-icon"
        ><i class="pi" :class="entry.isUnlocked ? 'pi-trophy' : 'pi-lock'"
      /></span>
      <span class="main"
        ><b>{{ entry.label }}</b
        ><small>{{ entry.caption }}</small></span
      >
    </button>
    <template v-for="{ key, label, entries } in groups" :key="key">
      <h3 :class="`is-${key}`">{{ label }}</h3>
      <div class="bp-card">
        <button
          v-for="entry in entries"
          :key="entry.id"
          type="button"
          class="row"
          :class="{ 'is-locked': !entry.isUnlocked }"
          @click="open(entry)"
        >
          <span class="icon" :class="`icon--${key}`"
            ><template v-if="entry.isUnlocked">{{ entry.emoji }}</template
            ><i v-else class="pi pi-lock"
          /></span>
          <span class="main"
            ><b>{{ entry.label }}</b
            ><small>{{ entry.caption }}</small></span
          >
          <span v-if="entry.percent !== null" class="bar"
            ><span :style="{ width: `${entry.percent}%` }"
          /></span>
        </button>
      </div>
    </template>

    <Dialog
      v-model:visible="isOpen"
      modal
      dismissable-mask
      :show-header="false"
      :style="{ width: '340px', maxWidth: 'calc(100vw - 32px)' }"
      :aria-label="selected?.label"
    >
      <div v-if="selected" class="detail">
        <span
          class="detail-icon"
          :class="{ 'is-gray': !selected.isUnlocked }"
          >{{ selected.emoji }}</span
        >
        <b>{{ selected.label }}</b>
        <p>{{ selected.description }}</p>
        <small v-if="!selected.isUnlocked"
          >Noch nicht freigeschaltet<template v-if="selected.percent !== null">
            · {{ selected.caption }}</template
          ></small
        >
        <small v-else-if="selected.reachedAt"
          >Erhalten am {{ dateFormat.format(selected.reachedAt) }}</small
        >
        <div v-if="selected.otherCount !== null" class="others">
          <span
            >{{
              formatCount(
                selected.otherCount,
                "anderer Spieler hat",
                "andere Spieler haben",
              )
            }}
            dieses Abzeichen</span
          >
          <small v-if="selected.otherNames.length">{{
            selected.otherNames.join(", ")
          }}</small>
        </div>
      </div>
    </Dialog>
  </div>
</template>

<style scoped>
h3 {
  margin: 18px 0 8px;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
h3:first-child {
  margin-top: 0;
}
.is-title {
  color: var(--bp-gold);
}
.is-milestone {
  color: var(--bp-secondary-text);
}
.is-performance {
  color: var(--bp-primary-text);
}
button {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  border: 0;
  background: none;
  color: var(--bp-text-strong);
  text-align: left;
}
.main {
  flex: 1;
  min-width: 0;
}
.main b,
.main small {
  display: block;
}
.main b {
  font-size: 14px;
  line-height: 1.25;
}
.main small {
  color: var(--bp-text-muted);
  font-size: 12px;
}
.title {
  margin-bottom: 8px;
  padding: 12px 14px;
  border-radius: 14px;
  background: linear-gradient(110deg, #f6c95a 0%, #cb8f22 100%);
  color: #3a2905;
}
.title small {
  color: inherit;
}
.title-icon {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.35);
}
.title.is-locked {
  border: 1px dashed var(--bp-border-strong);
  background: none;
  color: var(--bp-text-muted);
}
.title.is-locked .title-icon {
  background: var(--bp-fill);
  color: var(--bp-text-faint);
}
.row {
  min-height: 58px;
  padding: 9px 12px;
}
.row + .row {
  border-top: 1px solid var(--bp-border);
}
.row:hover {
  background: var(--bp-surface-soft);
}
.row.is-locked b {
  color: var(--bp-text-muted);
}
.icon {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  font-size: 17px;
}
.icon--milestone {
  background: var(--secondary-color-weak);
}
.icon--performance {
  background: var(--bp-primary-weak);
}
.is-locked .icon {
  background: var(--bp-fill);
  color: var(--bp-text-faint);
}
.icon .pi {
  font-size: 15px;
}
.bar {
  flex-shrink: 0;
  width: 72px;
  height: 4px;
  overflow: hidden;
  border-radius: 2px;
  background: var(--bp-fill-strong);
}
.bar span {
  display: block;
  height: 100%;
  border-radius: 2px;
  background: var(--bp-text-subtle);
}
.detail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding-top: 20px;
  text-align: center;
}
.detail b {
  color: var(--bp-text-strong);
  font-size: 17px;
  font-weight: 800;
}
.detail p {
  margin: 0;
  font-size: 13px;
}
.detail small {
  display: block;
  color: var(--bp-text-muted);
  font-size: 12px;
}
.detail-icon {
  display: grid;
  place-items: center;
  width: 60px;
  height: 60px;
  margin-bottom: 4px;
  border-radius: 50%;
  background: var(--bp-fill);
  font-size: 28px;
}
.is-gray {
  filter: grayscale(1);
}
.others {
  width: 100%;
  margin-top: 10px;
  padding-top: 12px;
  border-top: 1px solid var(--bp-border);
  font-size: 13px;
  font-weight: 600;
}
</style>

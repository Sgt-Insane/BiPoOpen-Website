<script setup lang="ts">
import type { PlayerAchievements } from "@bipo/shared";

const props = defineProps<{ achievements: PlayerAchievements }>();
const visible = defineModel<boolean>("visible", { required: true });
const tab = defineModel<AchievementTab>("tab", { required: true });

const counts = computed(() => getAchievementCounts(props.achievements));
const options = computed(() =>
  (
    [
      ["records", "Rekorde"],
      ["badges", "Abzeichen"],
      ["formations", "Stellungen"],
    ] as const
  ).map(([value, label]) => ({
    value,
    label,
    note: `${counts.value[value].unlocked}/${counts.value[value].total}`,
  })),
);
// Jeder Reiter beginnt oben
const tabs = useTemplateRef<HTMLElement>("tabs");
watch(tab, () => tabs.value?.closest(".bs-content")?.scrollTo({ top: 0 }));
</script>

<template>
  <BottomSheet v-model:visible="visible">
    <template #header><h2 class="sheet-title">Erfolge</h2></template>
    <div ref="tabs" class="tabs">
      <SegmentTabs v-model="tab" :options="options" label="Erfolge" />
    </div>
    <PlayerBadges v-if="tab === 'badges'" :achievements="achievements" />
    <PlayerFormations
      v-else-if="tab === 'formations'"
      :formations="achievements.formations"
    />
    <PlayerRecords v-else :achievements="achievements" />
  </BottomSheet>
</template>

<style scoped>
/* Bleibt beim Scrollen oben. 2px hoeher, sonst scheint beim Runden ein Streifen Inhalt darueber durch */
.tabs {
  position: sticky;
  top: -2px;
  z-index: 2;
  margin: -2px -1.25rem 0;
  padding: 2px 1.25rem 12px;
  background: var(--p-drawer-background);
}
</style>

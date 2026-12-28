<script setup lang="ts">
import { getRecordDefinition, type PlayerAchievements } from "@bipo/shared";

// Erfolge kurz zusammengefasst, alles Weitere im Fenster
const props = defineProps<{ achievements: PlayerAchievements }>();

const TILES: { tab: AchievementTab; label: string; color: string }[] = [
  { tab: "records", label: "Rekorde", color: "var(--bp-gold-icon)" },
  { tab: "badges", label: "Abzeichen", color: "var(--bp-secondary-text)" },
  { tab: "formations", label: "Stellungen", color: "var(--main-color)" },
];
const counts = computed(() => getAchievementCounts(props.achievements));
const unlockedCount = computed(() =>
  Object.values(counts.value).reduce((sum, { unlocked }) => sum + unlocked, 0),
);
const titles = computed(() =>
  getTitleEntries(props.achievements).filter(({ isUnlocked }) => isUnlocked),
);
const heldRecords = computed(() =>
  [
    ...getRecordList(props.achievements, false),
    ...getRecordList(props.achievements, true),
  ]
    .filter(({ isHolder }) => isHolder)
    .map((record) => ({ ...record, ...getRecordDefinition(record.key) })),
);

const tab = ref<AchievementTab>("records");
const isOpen = ref(false);
const wasOpened = ref(false);
const open = (next: AchievementTab) => {
  tab.value = next;
  isOpen.value = wasOpened.value = true;
};
</script>

<template>
  <section>
    <div class="bp-section-head">
      <h2>Erfolge</h2>
      <span class="unlocked">{{ unlockedCount }} freigeschaltet</span>
    </div>
    <div class="card bp-card">
      <div v-if="titles.length" class="titles">
        <button
          v-for="title in titles"
          :key="title.id"
          type="button"
          class="title"
          @click="open('badges')"
        >
          <i class="pi pi-trophy mark" /><span class="title-icon"
            ><i class="pi pi-trophy" /></span
          ><b>{{ title.label }}</b
          ><span>{{ title.caption }}</span>
        </button>
      </div>
      <div class="tiles">
        <button
          v-for="{ tab: value, label, color } in TILES"
          :key="value"
          type="button"
          @click="open(value)"
        >
          <span
            ><b>{{ counts[value].unlocked }}</b> /
            {{ counts[value].total }}</span
          >
          <small>{{ label }}</small>
          <span class="bar"
            ><span
              :style="{
                width: `${counts[value].total ? (counts[value].unlocked / counts[value].total) * 100 : 0}%`,
                background: color,
              }"
          /></span>
        </button>
      </div>
      <template v-if="heldRecords.length">
        <h3>Deine Rekorde</h3>
        <div class="records">
          <button
            v-for="record in heldRecords"
            :key="record.key"
            type="button"
            :class="{ 'is-negative': record.isNegative }"
            @click="open('records')"
          >
            <span aria-hidden="true">{{ record.emoji }}</span><span
              >{{ record.label }}
              <small v-if="record.note">{{ record.note }}</small></span
            ><b>{{ formatRecordValue(record, record.own) }}</b>
          </button>
        </div>
      </template>
      <button type="button" class="all" @click="open('records')">
        Alle Erfolge <i class="pi pi-angle-right" />
      </button>
    </div>
    <LazyPlayerAchievementsSheet
      v-if="wasOpened"
      v-model:visible="isOpen"
      v-model:tab="tab"
      :achievements="achievements"
    />
  </section>
</template>

<style scoped>
button {
  border: 0;
  color: inherit;
  text-align: left;
}
.unlocked {
  color: var(--bp-text-muted);
  font-size: 13px;
}
.card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
}
.titles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 8px;
}
.title {
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 10px 12px;
  border-radius: 14px;
  background: linear-gradient(120deg, #f6c95a 0%, #cb8f22 100%);
  color: #3a2905;
  font-size: 12px;
}
.title b {
  margin-top: 8px;
  font-size: 15px;
  font-weight: 800;
  line-height: 1.2;
}
.title-icon {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.35);
}
.title-icon .pi {
  font-size: 14px;
}
.mark {
  position: absolute;
  right: -8px;
  bottom: -8px;
  font-size: 62px;
  opacity: 0.16;
}
.tiles {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.tiles button {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 9px 11px 11px;
  border-radius: 12px;
  background: var(--bp-fill-soft);
  color: var(--bp-text-muted);
  font-size: 12px;
}
.tiles b {
  color: var(--bp-text-strong);
  font-size: 18px;
  font-weight: 800;
}
.tiles small {
  margin-bottom: 7px;
  font-size: 12px;
}
.bar {
  height: 4px;
  overflow: hidden;
  border-radius: 2px;
  background: var(--bp-fill-strong);
}
.bar span {
  display: block;
  height: 100%;
  border-radius: 2px;
}
h3 {
  margin: 4px 0 -4px;
  color: var(--bp-gold);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.records {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.records button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 5px 12px;
  border-radius: 17px;
  background: var(--bp-gold-weak);
  color: var(--bp-text-strong);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.2;
}
.records .is-negative {
  background: var(--bp-primary-weak);
}
.records b {
  flex-shrink: 0;
  font-weight: 800;
}
.records small {
  color: var(--bp-text-muted);
  font-size: 11px;
  font-weight: 500;
}
.all {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-height: 48px;
  border-radius: 14px;
  background: var(--bp-text-strong);
  color: var(--bp-surface);
  font-size: 15px;
  font-weight: 800;
}
</style>

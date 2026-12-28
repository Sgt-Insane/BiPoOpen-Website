<script setup lang="ts">
import { getRecordDefinition, type PlayerAchievements } from "@bipo/shared";

// Rekordhalter mit Wert, darunter der eigene Wert und Platz. Negativ-Rekorde immer ganz unten
const props = defineProps<{ achievements: PlayerAchievements }>();
const groups = computed(() =>
  [false, true]
    .map((isNegative) => ({
      isNegative,
      records: getRecordList(props.achievements, isNegative).map((record) => ({
        ...record,
        ...getRecordDefinition(record.key),
      })),
    }))
    .filter(({ records }) => records.length),
);
</script>

<template>
  <div>
    <div
      v-for="{ isNegative, records } in groups"
      :key="String(isNegative)"
      :class="{ 'is-negative': isNegative }"
    >
      <h3 v-if="isNegative">Negativ-Rekorde</h3>
      <div class="bp-card">
        <div
          v-for="record in records"
          :key="record.key"
          class="record"
          :class="{ 'is-held': record.isHolder }"
        >
          <span class="icon" aria-hidden="true">{{ record.emoji }}</span>
          <div class="main">
            <div class="label">
              {{ record.label }}
              <small v-if="record.note">{{ record.note }}</small>
            </div>
            <div
              v-if="!record.isHolder || record.holders.length > 1"
              class="holder"
            >
              <span class="avatars"
                ><PlayerAvatar
                  v-for="holder in record.holders"
                  :key="holder.id"
                  :name="holder.name"
                  :image-id="holder.imageId"
              /></span>
              <span class="names"
                ><span v-for="holder in record.holders" :key="holder.id">{{
                  holder.name
                }}</span></span
              >
            </div>
          </div>
          <div class="value">
            <b>{{ formatRecordValue(record, record.best) }}</b>
            <small v-if="record.isHolder"
              ><span aria-hidden="true">{{ isNegative ? "🙈" : "👑" }}</span>
              dein Rekord</small
            >
            <small v-else>{{ getOwnRecordLine(record) }}</small>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
h3 {
  margin: 18px 0 8px;
  color: var(--bp-primary-text);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.record {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 58px;
  padding: 9px 12px;
}
.record + .record {
  border-top: 1px solid var(--bp-border);
}
.is-held {
  background: var(--bp-gold-faint);
}
.icon {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--bp-fill);
  font-size: 17px;
}
.is-held .icon {
  background: var(--bp-gold-weak);
}
.main {
  flex: 1;
  min-width: 0;
}
.label {
  color: var(--bp-text-strong);
  font-size: 14px;
  font-weight: 700;
  line-height: 1.25;
}
.label small {
  display: block;
  color: var(--bp-text-muted);
  font-size: 12px;
  font-weight: 500;
}
.holder {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 3px;
  color: var(--bp-text-muted);
  font-size: 12px;
}
.avatars {
  --avatar-size: 18px;
  display: flex;
  flex-shrink: 0;
}
.avatars > * + * {
  margin-left: -6px;
  box-shadow: 0 0 0 2px var(--bp-surface);
}
.names {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.3;
}
.value {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  align-items: flex-end;
  gap: 2px;
  line-height: 1.2;
  white-space: nowrap;
}
.value b {
  color: var(--bp-text-strong);
  font-size: 17px;
  font-weight: 800;
}
.value small {
  color: var(--bp-text-muted);
  font-size: 11px;
}
.is-held .value small {
  color: var(--bp-gold);
  font-weight: 700;
}
.is-negative .record {
  background: var(--bp-primary-faint);
}
.is-negative :is(.icon, .is-held) {
  background: var(--bp-primary-weak);
}
.is-negative .is-held .value small {
  color: var(--bp-primary-text);
}
</style>

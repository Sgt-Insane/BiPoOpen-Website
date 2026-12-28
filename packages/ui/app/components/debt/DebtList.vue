<script setup lang="ts" generic="T extends { player: Player; count: number }">
import type { Player } from "@bipo/shared";

// Wer wie viel schuldet, aufklappbar. singlesLabel: Spieler mit nur einer Schuld erst auf Klick zeigen
const props = defineProps<{
  debtors: T[];
  empty: string;
  singlesLabel?: string;
}>();
defineSlots<{ default: (props: { debtor: T }) => unknown }>();
const MAX_DASHES = 10;

const showAll = ref(false);
const several = computed(() => props.debtors.filter(({ count }) => count > 1));
// Gibt es nur solche, stehen sie gleich da
const visible = computed(() =>
  !props.singlesLabel || showAll.value || !several.value.length
    ? props.debtors
    : several.value,
);
const hiddenCount = computed(() => props.debtors.length - visible.value.length);

const openId = ref<string>();
const toggle = (id: string) => {
  openId.value = openId.value === id ? undefined : id;
};
</script>

<template>
  <div class="DebtList bp-card">
    <p v-if="!debtors.length" class="empty">{{ empty }}</p>
    <div v-for="debtor in visible" :key="debtor.player.id" class="entry">
      <button
        type="button"
        class="row"
        :aria-expanded="openId === debtor.player.id"
        @click="toggle(debtor.player.id)"
      >
        <PlayerAvatar
          :name="debtor.player.name"
          :image-id="debtor.player.imageId"
        />
        <span class="main">
          <span class="name">{{ debtor.player.name }}</span>
          <span class="dashes"
            ><i
              v-for="index in Math.min(debtor.count, MAX_DASHES)"
              :key="index"
          /></span>
        </span>
        <span class="count">{{ debtor.count }}</span>
        <i
          class="pi"
          :class="
            openId === debtor.player.id ? 'pi-chevron-up' : 'pi-chevron-down'
          "
        />
      </button>
      <div v-if="openId === debtor.player.id" class="content">
        <slot :debtor="debtor" />
      </div>
    </div>
    <button
      v-if="hiddenCount"
      type="button"
      class="more"
      @click="showAll = true"
    >
      + {{ hiddenCount }} Spieler mit je {{ singlesLabel }}
    </button>
  </div>
</template>

<style scoped>
.DebtList {
  overflow: hidden;
}
.empty {
  margin: 0;
  padding: 16px;
  color: var(--bp-text-muted);
  font-size: 14px;
  text-align: center;
}
.entry + .entry {
  border-top: 1px solid var(--bp-border);
}
.row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 14px;
  border: 0;
  background: none;
  color: inherit;
  text-align: left;
  --avatar-size: 36px;
}
.row:hover {
  background: var(--bp-surface-soft);
}
.row > .pi {
  color: var(--bp-text-subtle);
  font-size: 11px;
}
.main {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}
.name {
  color: var(--bp-text-strong);
  font-size: 15px;
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.dashes {
  display: flex;
  gap: 3px;
}
.dashes i {
  width: 14px;
  height: 4px;
  border-radius: 2px;
  background: var(--bp-navy);
}
.count {
  color: var(--bp-text-strong);
  font-size: 17px;
  font-weight: 800;
}
.content {
  padding: 0 12px 4px;
}
.more {
  width: 100%;
  padding: 12px 14px;
  border: 0;
  border-top: 1px solid var(--bp-border);
  background: none;
  color: var(--bp-text-muted);
  font-size: 13px;
  text-align: left;
}
.more:hover {
  background: var(--bp-surface-soft);
}
</style>

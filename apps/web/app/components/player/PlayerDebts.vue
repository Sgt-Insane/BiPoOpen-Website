<script setup lang="ts">
import type { PlayerDebts } from "@bipo/shared";

// Offene nackte Meilen und Shots als kleine Chips unter dem Namen
const props = defineProps<{ debts: PlayerDebts }>();
const chips = computed(() =>
  [
    {
      icon: "🍑",
      to: "/Nackte-Meilen",
      count: props.debts.miles,
      label: formatCount(
        props.debts.miles,
        "nackte Meile offen",
        "nackte Meilen offen",
      ),
    },
    {
      icon: "🥃",
      to: "/Offene-Shots",
      count: props.debts.shots,
      label: formatCount(props.debts.shots, "Shot offen", "Shots offen"),
    },
  ].filter(({ count }) => count),
);
</script>

<template>
  <div v-if="chips.length" class="PlayerDebts">
    <NuxtLink
      v-for="{ icon, to, count, label } in chips"
      :key="to"
      :to="to"
      :aria-label="label"
      >{{ icon }} {{ count }}{{ chips.length === 1 ? " offen" : "" }}</NuxtLink
    >
  </div>
</template>

<style scoped>
.PlayerDebts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}
.PlayerDebts a {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--bp-fill);
  color: var(--bp-text-secondary);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.3;
  text-decoration: none;
}
.PlayerDebts a:hover {
  background: var(--bp-fill-strong);
}
</style>

<script setup lang="ts">
// Zeile in den Listen des Profils: Link, Knopf oder nur Text. value steht rechts
const props = defineProps<{
  title: string;
  icon?: string;
  tone?: "red" | "blue" | "violet" | "gold" | "gray";
  text?: string;
  value?: string;
  badge?: number;
  to?: string;
  href?: string;
  isButton?: boolean;
}>();
const link = resolveComponent("NuxtLink");
const tag = computed(() =>
  props.to ? link : props.href ? "a" : props.isButton ? "button" : "div",
);
const attributes = computed(() =>
  props.to
    ? { to: props.to }
    : props.href
      ? { href: props.href }
      : props.isButton
        ? { type: "button" }
        : {},
);
</script>

<template>
  <component :is="tag" v-bind="attributes" class="bp-row AccountRow">
    <span v-if="icon" class="icon" :class="`tone-${tone ?? 'gray'}`"
      ><i class="pi" :class="icon"
    /></span>
    <span class="bp-row-main"
      ><span class="bp-row-title">{{ title }}</span
      ><span v-if="text" class="bp-row-text">{{ text }}</span></span
    >
    <span v-if="value" class="value">{{ value }}</span>
    <span v-if="badge" class="badge">{{ badge }}</span>
    <slot />
    <i v-if="tag !== 'div'" class="pi pi-chevron-right" />
  </component>
</template>

<style scoped>
.icon {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
}
.tone-gray {
  background: var(--bp-fill);
  color: var(--bp-text);
}
.tone-red {
  background: var(--bp-primary-weak);
  color: var(--main-color);
}
.tone-blue {
  background: var(--bp-info-weak);
  color: var(--bp-info);
}
.tone-violet {
  background: var(--bp-violet-weak);
  color: var(--bp-violet);
}
.tone-gold {
  background: var(--bp-gold-weak);
  color: var(--bp-gold);
}
.value {
  overflow: hidden;
  max-width: 55%;
  color: var(--bp-text-muted);
  font-size: 14px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.badge {
  min-width: 22px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--main-color);
  color: white;
  font-size: 12px;
  font-weight: 800;
  line-height: 22px;
  text-align: center;
}
</style>

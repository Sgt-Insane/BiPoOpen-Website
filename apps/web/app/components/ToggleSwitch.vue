<script setup lang="ts">
const isOn = defineModel<boolean>({ required: true });
defineProps<{ label: string }>();
</script>

<template>
  <button
    type="button"
    role="switch"
    class="ToggleSwitch"
    :aria-checked="isOn"
    :aria-label="label"
    @click="isOn = !isOn"
  />
</template>

<style scoped>
.ToggleSwitch {
  flex-shrink: 0;
  width: 48px;
  height: 28px;
  padding: 3px;
  border: 0;
  border-radius: 999px;
  background: var(--bp-border-strong);
  transition: background 0.2s ease;
}
.ToggleSwitch::after {
  content: "";
  display: block;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: white;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
  transition: transform 0.2s ease;
}
.ToggleSwitch[aria-checked="true"] {
  background: var(--main-color);
}
.ToggleSwitch[aria-checked="true"]::after {
  transform: translateX(20px);
}
</style>

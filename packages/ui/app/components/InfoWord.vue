<script setup lang="ts">
// Wort, das beim Antippen seine Erklaerung zeigt. Sieht bewusst aus wie normaler Text
const props = defineProps<{ term: GlossaryKey }>();
const { toggle } = useInfoBubble();
const entry = computed(() => GLOSSARY[props.term]);
</script>

<template>
  <button
    type="button"
    class="InfoWord"
    :aria-label="`${entry.term}: Erklärung anzeigen`"
    @click.stop="toggle($event, entry.text, entry.term)"
  >
    <slot />
  </button>
</template>

<style scoped>
.InfoWord {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  text-align: inherit;
  text-transform: inherit;
  cursor: help;
}
</style>

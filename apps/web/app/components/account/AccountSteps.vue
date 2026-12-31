<script setup lang="ts">
// Kopf der beiden Schritte beim Erstellen eines Kontos
defineProps<{ title: string; step: 1 | 2 }>();
</script>

<template>
  <div class="AccountSteps">
    <PageHeader :title="title" :subtitle="`Schritt ${step} von 2`" />
    <div class="bars" aria-hidden="true">
      <span v-for="bar in 2" :key="bar" :class="{ 'is-done': bar <= step }" />
    </div>
  </div>
</template>

<style scoped>
.AccountSteps :deep(.PageHeader) {
  margin-bottom: 10px;
}
.bars {
  display: flex;
  gap: 6px;
  margin-bottom: 20px;
}
.bars span {
  flex: 1;
  height: 4px;
  border-radius: 2px;
  background: var(--bp-fill-strong);
}
.bars .is-done {
  background: var(--main-color);
}
</style>

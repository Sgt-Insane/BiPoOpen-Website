<script setup lang="ts">
// Gefilmte Spiele liegen nur auf diesem Handy, auch ohne Konto
const count = ref(0);
onMounted(async () => {
  count.value = (await listRecordings().catch(() => [])).length;
});
</script>

<template>
  <AccountRow
    v-if="count"
    to="/Aufnahme"
    icon="pi-video"
    tone="red"
    :title="`Aufnahmen (${count})`"
    text="Gefilmte Spiele, nur auf diesem Handy"
  />
</template>

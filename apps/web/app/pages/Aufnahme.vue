<script setup lang="ts">
// Kamera-Handy fuer ein Knecht-Spiel. Der Weg hierher ist der Knopf auf der Live-Seite, live senden darf nur, wer das Recht hat
definePageMeta({ isGray: true });
usePageMeta(
  "Spiel filmen",
  "Ein Spiel mit dem BiPo Knecht filmen oder live übertragen",
  { icon: "photos" },
);
useSeoMeta({ robots: "noindex" });
</script>

<template>
  <div class="recording">
    <PageHeader
      title="Spiel filmen"
      subtitle="Ein zweites Handy auf dem Stativ filmt das Spiel im BiPo Knecht"
    />
    <ClientOnly><LiveCamera /></ClientOnly>
  </div>
</template>

<style scoped>
.recording {
  max-width: 900px;
  margin: 0 auto;
  padding-top: 8px;
}
</style>

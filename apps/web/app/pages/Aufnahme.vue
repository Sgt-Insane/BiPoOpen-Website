<script setup lang="ts">
// Kamera-Handy fuer ein Knecht-Spiel. Noch in Arbeit: Verlinkt ist die Seite nur auf Handys, die sie schon einmal offen hatten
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

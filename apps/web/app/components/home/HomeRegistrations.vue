<script setup lang="ts">
import type { Highlights } from "@bipo/shared";

// Turniere mit offener Anmeldung, direkt unter den grossen Kacheln. Laufende Spiele kommen spaeter an dieselbe Stelle
defineProps<{ registrations: Highlights["registrations"] }>();
</script>

<template>
  <section v-if="registrations.length" class="HomeRegistrations">
    <h2><span class="dot" />Anmeldung offen</h2>
    <NuxtLink
      v-for="{ name, slug, startsAt, place } in registrations"
      :key="slug"
      :to="`${getTournamentPath(slug)}/Anmeldung`"
      class="bp-card card"
    >
      <span class="text"
        ><b>{{ name }}</b
        ><span>{{
          [startsAt && formatTournamentStart(startsAt), place]
            .filter(Boolean)
            .join(" · ")
        }}</span></span
      >
      <span class="button">Team anmelden</span>
    </NuxtLink>
  </section>
</template>

<style scoped>
.HomeRegistrations {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: var(--bp-text-strong);
  font-size: 20px;
  font-weight: 800;
}
.dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--bp-success);
  animation: pulse 1.6s infinite;
}
@keyframes pulse {
  0% {
    box-shadow: 0 0 0 0 rgba(31, 157, 85, 0.5);
  }
  70% {
    box-shadow: 0 0 0 8px rgba(31, 157, 85, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(31, 157, 85, 0);
  }
}
@media (prefers-reduced-motion: reduce) {
  .dot {
    animation: none;
  }
}
.card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 16px;
  border: 1px solid var(--main-color);
  color: var(--bp-text-muted);
  text-decoration: none;
}
.card:hover {
  background: var(--bp-surface-soft);
}
.text {
  display: flex;
  flex: 1 1 200px;
  flex-direction: column;
  gap: 2px;
  font-size: 14px;
  line-height: 1.35;
}
.text b {
  color: var(--bp-text-strong);
  font-size: 18px;
}
.button {
  padding: 10px 18px;
  border-radius: 999px;
  background: var(--main-color);
  color: white;
  font-size: 14px;
  font-weight: 700;
}
</style>

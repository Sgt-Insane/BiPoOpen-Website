<script setup lang="ts">
const { version } = RELEASES[0]!;
</script>

<template>
  <section>
    <h2 class="bp-section-title">Über</h2>
    <div class="bp-card">
      <AccountRow to="/Neuigkeiten" title="Version" :value="version" />
      <AccountRow to="/Impressum" title="Impressum" />
      <AccountRow to="/Datenschutz" title="Datenschutz" />
    </div>
  </section>
</template>

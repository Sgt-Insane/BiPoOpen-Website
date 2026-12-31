<script setup lang="ts">
definePageMeta({ isGray: true });
usePageMeta("Entwickler", "Unfertige Funktionen ausprobieren", {
  icon: "profile",
});
const { user } = useSignedIn("developer.use");
const { isFeatureOn, setFeature } = useFeatureFlags();
</script>

<template>
  <div class="developer">
    <PageHeader
      title="Entwickler"
      subtitle="Gilt nur auf diesem Gerät, andere sehen davon nichts"
    />
    <div v-if="!user" class="bp-skeleton" style="height: 160px" />
    <section v-else>
      <h2 class="bp-section-title">Unfertige Funktionen</h2>
      <div class="bp-card">
        <AccountRow
          v-for="{ key, title, text } in FEATURE_FLAGS"
          :key="key"
          :title="title"
          :text="text"
        >
          <ToggleSwitch
            :model-value="isFeatureOn(key)"
            :label="title"
            @update:model-value="setFeature(key, $event)"
          />
        </AccountRow>
        <p v-if="!FEATURE_FLAGS.length" class="bp-empty">
          Gerade gibt es keine unfertigen Funktionen.
        </p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.developer {
  max-width: 480px;
  margin: 0 auto;
}
</style>

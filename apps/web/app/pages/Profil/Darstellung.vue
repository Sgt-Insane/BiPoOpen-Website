<script setup lang="ts">
// Gilt nur auf diesem Geraet, deshalb geht die Seite auch ohne Konto
definePageMeta({ isGray: true });
usePageMeta("Darstellung", "Helles oder dunkles Design und Feiertags-Design", {
  icon: "profile",
});
const { choice, setColorScheme } = useColorScheme();
const { isAllowed, setAllowed } = useWinter();
const OPTIONS: { value: ColorSchemeChoice; label: string }[] = [
  { value: "light", label: "Hell" },
  { value: "dark", label: "Dunkel" },
  { value: "system", label: "System" },
];
</script>

<template>
  <div class="appearance">
    <PageHeader title="Darstellung" subtitle="Gilt nur auf diesem Gerät" />
    <div class="bp-card">
      <AccountRow title="Design">
        <SegmentTabs
          :model-value="choice"
          :options="OPTIONS"
          label="Design"
          @update:model-value="setColorScheme"
        />
      </AccountRow>
      <AccountRow title="Feiertags-Design" text="Lichterkette und Schnee">
        <ToggleSwitch
          :model-value="isAllowed"
          label="Feiertags-Design"
          @update:model-value="setAllowed"
        />
      </AccountRow>
    </div>
  </div>
</template>

<style scoped>
.appearance {
  max-width: 480px;
  margin: 0 auto;
}
.SegmentTabs :deep(button) {
  min-height: 32px;
  font-size: 13px;
}
</style>

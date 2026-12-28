<script setup lang="ts">
const props = defineProps<{ data: CompetitionData }>();
const emit = defineEmits<{ changed: [] }>();
const isOpen = ref(false);
const selected = shallowRef<Team>();
const open = (team?: Team) => {
  selected.value = team;
  isOpen.value = true;
};
const teams = computed(() =>
  [...props.data.detail.teams].sort(
    (a, b) =>
      Number(a.withdrawn) - Number(b.withdrawn) ||
      a.name.localeCompare(b.name, "de"),
  ),
);
</script>

<template>
  <div class="TeamsTab">
    <button
      type="button"
      class="bp-btn bp-btn--primary bp-btn--wide"
      @click="open()"
    >
      <i class="pi pi-plus" />Team hinzufügen
    </button>
    <p v-if="!teams.length" class="bp-empty">Noch keine Teams</p>
    <div v-else class="bp-card">
      <button
        v-for="team in teams"
        :key="team.id"
        type="button"
        class="bp-row"
        @click="open(team)"
      >
        <PlayerAvatar
          is-team
          :name="team.name"
          :image-id="team.logoId"
          :grayscale="team.withdrawn"
        />
        <span class="bp-row-main">
          <span class="bp-row-title">{{ team.name }}</span>
          <span class="bp-row-text">{{
            team.players.map(({ name }) => name).join(" & ")
          }}</span>
        </span>
        <span v-if="team.withdrawn" class="bp-tag">zurückgezogen</span>
        <i class="pi pi-chevron-right" />
      </button>
    </div>
    <TeamSheet
      v-model:visible="isOpen"
      :detail="data.detail"
      :team="selected"
      @changed="emit('changed')"
    />
  </div>
</template>

<style scoped>
.TeamsTab {
  --avatar-size: 40px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
</style>

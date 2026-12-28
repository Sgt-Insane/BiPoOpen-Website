<script setup lang="ts">
const { data: competitions, status, refresh } = useCompetitions();
const isCreating = ref(false);

const GROUPS = [
  { type: "league", title: "Liga", icon: "pi-list" },
  { type: "cup", title: "Pokal", icon: "pi-trophy" },
  { type: "tournament", title: "Turniere", icon: "pi-sitemap" },
] as const;
// Neueste zuerst. Turniere ohne Datum tragen ihr Jahr im Namen
const getSortKey = ({
  season,
  division,
  startsAt,
  name,
}: (typeof competitions.value)[number]) =>
  season
    ? `${season}${9 - (division ?? 0)}`
    : (startsAt?.toISOString() ?? name.match(/\d{4}/)?.[0] ?? "");
const groups = computed(() =>
  GROUPS.map((group) => ({
    ...group,
    entries: competitions.value
      .filter(({ type }) => type === group.type)
      .sort((a, b) => getSortKey(b).localeCompare(getSortKey(a))),
  })).filter(({ entries }) => entries.length),
);
const created = async (slug: string) => {
  await refresh();
  await navigateTo(`/wettbewerbe/${slug}`);
};
</script>

<template>
  <div class="competitions">
    <header class="page-head">
      <h1 class="bp-title">Wettbewerbe</h1>
      <button
        type="button"
        class="bp-btn bp-btn--primary"
        @click="isCreating = true"
      >
        <i class="pi pi-plus" />Neu
      </button>
    </header>
    <div
      v-if="!competitions.length && status !== 'error'"
      class="bp-skeleton"
      style="height: 420px"
      aria-busy="true"
    />
    <section v-for="{ type, title, icon, entries } in groups" :key="type">
      <h2 class="bp-section-title">{{ title }}</h2>
      <div class="bp-card">
        <NuxtLink
          v-for="entry in entries"
          :key="entry.id"
          :to="`/wettbewerbe/${entry.slug}`"
          class="bp-row"
        >
          <i class="pi icon" :class="icon" />
          <span class="bp-row-main">
            <span class="bp-row-title">{{ entry.name }}</span>
            <span v-if="entry.startsAt" class="bp-row-text">{{
              entry.startsAt.toLocaleDateString("de-DE", {
                dateStyle: "medium",
              })
            }}</span>
          </span>
          <span v-if="entry.isRegistrationOpen" class="bp-tag"
            >Anmeldung offen</span
          >
          <span v-if="entry.isNext" class="bp-tag">nächstes</span>
          <span v-if="!entry.isRanked" class="bp-tag">ohne Elo</span>
          <i class="pi pi-chevron-right" />
        </NuxtLink>
      </div>
    </section>
    <CreateSheet v-model:visible="isCreating" @created="created" />
  </div>
</template>

<style scoped>
.competitions {
  display: flex;
  flex-direction: column;
  gap: 22px;
}
.icon {
  width: 24px;
  color: var(--bp-text-subtle);
  text-align: center;
}
</style>

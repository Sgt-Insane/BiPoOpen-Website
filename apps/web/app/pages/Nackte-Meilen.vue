<script setup lang="ts">
definePageMeta({ isGray: true });

const RECENT_COUNT = 3;

const api = useApi();
const { data: miles, refresh } = await useAsyncData("miles", () =>
  unwrap(api.miles.get()),
);
if (!miles.value) throw createError({ statusCode: 500, fatal: true });
const debtors = computed(() =>
  miles.value!.open.map(({ player, gameIds }) => ({
    player,
    count: gameIds.length,
    entries: gameIds.map((id) => ({ id, gameId: id })),
  })),
);
const openCount = computed(() =>
  debtors.value.reduce((sum, { count }) => sum + count, 0),
);
const runs = computed(() => miles.value!.runs);
const showAll = ref(false);
const visibleRuns = computed(() =>
  showAll.value ? runs.value : runs.value.slice(0, RECENT_COUNT),
);

usePageMeta(
  "Nackte Meilen",
  () =>
    `${formatCount(openCount.value, "Meile", "Meilen")} noch offen, ${runs.value.length} schon gelaufen`,
  { icon: "mile" },
);
</script>

<template>
  <div class="debts">
    <PageHeader title="Nackte Meilen" />
    <DebtStats
      :open="openCount"
      :done="runs.length"
      done-label="schon gelaufen"
    />
    <p class="hint">
      Wer ein Spiel mit 0 Treffern beendet, schuldet eine nackte Meile.
      Turnierspiele zählen nicht.<br /><NuxtLink to="/Offene-Shots"
        >Offene Shots 🥃 <i class="pi pi-angle-right"
      /></NuxtLink>
    </p>
    <section>
      <div class="bp-section-head"><h2>Wer noch läuft</h2></div>
      <DebtList
        :debtors="debtors"
        empty="Alle Meilen sind gelaufen."
        singles-label="1 Meile"
      >
        <template #default="{ debtor }">
          <Suspense>
            <DebtGames
              :name="`miles-${debtor.player.id}`"
              :entries="debtor.entries"
              @changed="refresh()"
            />
            <template #fallback
              ><div aria-busy="true" class="bp-skeleton bp-skeleton-match"
            /></template>
          </Suspense>
        </template>
      </DebtList>
    </section>
    <section v-if="runs.length">
      <div class="bp-section-head">
        <h2>Zuletzt gelaufen</h2>
        <button
          v-if="runs.length > RECENT_COUNT"
          type="button"
          @click="showAll = !showAll"
        >
          {{ showAll ? "Weniger" : `Alle ${runs.length}`
          }}<i class="pi" :class="showAll ? 'pi-angle-up' : 'pi-angle-right'" />
        </button>
      </div>
      <div class="bp-card done">
        <DebtGames name="runs" :entries="visibleRuns" @changed="refresh()">
          <template #default="{ entry }"
            ><DebtDone
              :player="entry.player"
              :date="formatShortDate(entry.completedAt)"
          /></template>
        </DebtGames>
      </div>
    </section>
  </div>
</template>

<style scoped src="../assets/debts.css"></style>

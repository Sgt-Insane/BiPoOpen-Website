<script setup lang="ts">
import { getPlayerKey, type MileRun, type MileRunCreate } from "@bipo/shared";

const api = useApi();
const ask = useAsk();
const { isBusy, run } = useAction();
const { data: players } = usePlayers();
const {
  data: miles,
  status,
  refresh,
} = useAsyncData("miles", () => unwrap(api.miles.get()));
const debtors = computed(() =>
  (miles.value?.open ?? []).map(({ player, gameIds }) => ({
    player,
    count: gameIds.length,
    entries: gameIds.map((id) => ({ id, gameId: id })),
  })),
);
const openCount = computed(() =>
  debtors.value.reduce((sum, { count }) => sum + count, 0),
);

const getToday = () => new Date().toLocaleDateString("sv-SE");
const date = ref(getToday());
const add = (input: Omit<MileRunCreate, "completedAt">, name: string) =>
  run(async () => {
    miles.value = await unwrap(
      api.manage.miles.post({ ...input, completedAt: date.value }),
    );
  }, `${name} ist gelaufen`);
const remove = async ({ id, player, completedAt }: MileRun) => {
  if (
    !(await ask(
      "Meile zurücknehmen?",
      `Die Meile von ${player.name} vom ${formatShortDate(completedAt)} gilt dann nicht mehr als gelaufen.`,
      "Zurücknehmen",
    ))
  )
    return;
  await run(async () => {
    miles.value = await unwrap(api.manage.miles({ id }).delete());
  }, "Meile zurückgenommen");
};

// Aeltere Meilen, deren Spiel niemand eingetragen hat
const name = ref("");
const player = computed(() =>
  players.value.find(
    (entry) => getPlayerKey(entry.name) === getPlayerKey(name.value),
  ),
);
const addWithoutGame = async () => {
  if (
    player.value &&
    (await add({ playerId: player.value.id }, player.value.name))
  )
    name.value = "";
};
</script>

<template>
  <div class="miles">
    <header>
      <h1 class="bp-title">Nackte Meilen</h1>
      <p class="bp-subtitle">
        {{
          miles
            ? `${openCount} offen · ${miles.runs.length} gelaufen`
            : "Meilen werden geladen"
        }}
      </p>
    </header>
    <div
      v-if="!miles && status !== 'error'"
      aria-busy="true"
      class="bp-skeleton"
      style="height: 420px"
    />
    <template v-if="miles">
      <label class="bp-field"
        ><span class="bp-label">Gelaufen am</span
        ><input
          v-model="date"
          type="date"
          :max="getToday()"
          required
          class="bp-input"
      /></label>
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
              editable
              @changed="refresh()"
            >
              <template #default="{ entry }">
                <button
                  type="button"
                  class="bp-btn bp-btn--small run"
                  :disabled="isBusy || !date"
                  @click="
                    add(
                      { playerId: debtor.player.id, gameId: entry.gameId },
                      debtor.player.name,
                    )
                  "
                >
                  <i class="pi pi-check" /> Gelaufen
                </button>
              </template>
            </DebtGames>
            <template #fallback
              ><div aria-busy="true" class="bp-skeleton bp-skeleton-match"
            /></template>
          </Suspense>
        </template>
      </DebtList>
      <form class="bp-field" @submit.prevent="addWithoutGame">
        <span class="bp-label">Gelaufene Meile ohne Spiel</span>
        <div class="line">
          <PlayerInput
            v-model="name"
            class="grow"
            only-existing
            label="Spieler"
          />
          <button class="bp-btn" :disabled="isBusy || !player || !date">
            Eintragen
          </button>
        </div>
      </form>
      <section v-if="miles.runs.length">
        <h2 class="title">Gelaufen</h2>
        <div class="bp-card">
          <button
            v-for="entry in miles.runs"
            :key="entry.id"
            type="button"
            class="bp-row"
            :disabled="isBusy"
            :aria-label="`Meile von ${entry.player.name} zurücknehmen`"
            @click="remove(entry)"
          >
            <PlayerAvatar
              :name="entry.player.name"
              :image-id="entry.player.imageId"
            />
            <span class="bp-row-main">
              <span class="bp-row-title">{{ entry.player.name }}</span>
              <span class="bp-row-text"
                >{{ formatShortDate(entry.completedAt)
                }}{{ entry.gameId ? "" : " · ohne Spiel" }}</span
              >
            </span>
            <i class="pi pi-undo" />
          </button>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.miles {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.run {
  margin: 6px 0;
}
.line {
  display: flex;
  gap: 8px;
}
.grow {
  flex: 1;
  min-width: 0;
}
.title {
  margin: 6px 0 8px;
  color: var(--bp-text-strong);
  font-size: 16px;
  font-weight: 800;
}
</style>

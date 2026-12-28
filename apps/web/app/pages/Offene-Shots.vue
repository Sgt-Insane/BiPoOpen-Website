<script setup lang="ts">
import type { Player, Shot } from "@bipo/shared";

definePageMeta({ isGray: true });

const RECENT_COUNT = 5;

const api = useApi();
const { isBusy, run } = useAction();
const { data: shots, refresh } = await useAsyncData("shots", () =>
  unwrap(api.shots.get({ query: {} })),
);
if (!shots.value) throw createError({ statusCode: 500, fatal: true });
const open = computed(() => shots.value!.filter(({ drunkAt }) => !drunkAt));
const drunk = computed(() =>
  shots
    .value!.filter(({ drunkAt }) => drunkAt)
    .sort((a, b) => b.drunkAt!.getTime() - a.drunkAt!.getTime()),
);
// Meiste zuerst, bei Gleichstand der neueste zuerst: So kommen die Shots schon vom Server
const debtors = computed(() => {
  const byPlayer = new Map<
    string,
    { player: Player; count: number; entries: Shot[] }
  >();
  for (const shot of open.value) {
    const debtor = byPlayer.get(shot.player.id) ?? {
      player: shot.player,
      count: 0,
      entries: [],
    };
    debtor.count++;
    debtor.entries.push(shot);
    byPlayer.set(shot.player.id, debtor);
  }
  return [...byPlayer.values()].sort((a, b) => b.count - a.count);
});
const showAll = ref(false);
const visibleDrunk = computed(() =>
  showAll.value ? drunk.value : drunk.value.slice(0, RECENT_COUNT),
);

const setDrunk = ({ id, player }: Shot, isDrunk: boolean) =>
  run(
    async () => {
      await unwrap(api.shots({ id }).patch({ isDrunk }));
      await refresh();
    },
    isDrunk ? `${player.name} hat getrunken 🥃` : "Shot ist wieder offen",
  );

usePageMeta(
  "Offene Shots",
  () =>
    `${formatCount(open.value.length, "Shot", "Shots")} noch offen, ${drunk.value.length} schon getrunken`,
  { icon: "shot" },
);
</script>

<template>
  <div class="debts">
    <PageHeader title="Offene Shots" />
    <DebtStats
      :open="open.length"
      :done="drunk.length"
      done-label="schon getrunken"
    />
    <p class="hint">
      Je 3 <InfoWord term="airball"><u>Airballs</u></InfoWord> eines Teams
      trinkt jede Person des Teams einen Shot.<br /><NuxtLink
        to="/Nackte-Meilen"
        >Nackte Meilen 🍑 <i class="pi pi-angle-right"
      /></NuxtLink>
    </p>
    <section>
      <div class="bp-section-head"><h2>Wer noch trinken muss</h2></div>
      <DebtList :debtors="debtors" empty="Alle Shots sind getrunken. Prost! 🥃">
        <template #default="{ debtor }">
          <Suspense>
            <DebtGames
              :name="`shots-${debtor.player.id}`"
              :entries="debtor.entries"
              @changed="refresh()"
            >
              <template #default="{ entry }">
                <div class="shot">
                  <span>Shot vom {{ formatShortDate(entry.createdAt) }}</span>
                  <button
                    type="button"
                    class="drink"
                    :disabled="isBusy"
                    @click="setDrunk(entry, true)"
                  >
                    <i class="pi pi-check" /> Getrunken
                  </button>
                </div>
              </template>
            </DebtGames>
            <template #fallback
              ><div aria-busy="true" class="bp-skeleton bp-skeleton-match"
            /></template>
          </Suspense>
        </template>
      </DebtList>
    </section>
    <section v-if="drunk.length">
      <div class="bp-section-head">
        <h2>Zuletzt getrunken</h2>
        <button
          v-if="drunk.length > RECENT_COUNT"
          type="button"
          @click="showAll = !showAll"
        >
          {{ showAll ? "Weniger" : `Alle ${drunk.length}`
          }}<i class="pi" :class="showAll ? 'pi-angle-up' : 'pi-angle-right'" />
        </button>
      </div>
      <div class="bp-card done">
        <DebtGames name="drunk" :entries="visibleDrunk" @changed="refresh()">
          <template #default="{ entry }">
            <DebtDone
              :player="entry.player"
              :date="formatShortDate(entry.drunkAt!)"
            >
              <button
                type="button"
                class="undo"
                :disabled="isBusy"
                title="Zurücknehmen"
                :aria-label="`${entry.player.name}: Shot zurücknehmen`"
                @click="setDrunk(entry, false)"
              >
                {{ formatShortDate(entry.drunkAt!) }} ✓
              </button>
            </DebtDone>
          </template>
        </DebtGames>
      </div>
    </section>
  </div>
</template>

<style scoped src="../assets/debts.css"></style>
<style scoped>
.shot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 6px 2px;
  color: var(--bp-text-muted);
  font-size: 13px;
}
.drink {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 36px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  background: #1a7c90;
  color: white;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
}
.drink:disabled,
.undo:disabled {
  opacity: 0.5;
}
.undo {
  flex-shrink: 0;
  min-height: 36px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--bp-secondary-text);
  font-size: 13px;
  font-weight: 700;
}
</style>

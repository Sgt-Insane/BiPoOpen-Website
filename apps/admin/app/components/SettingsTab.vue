<script setup lang="ts">
import type { CompetitionUpdate } from "@bipo/shared";
import type { TournamentFields } from "./TournamentFields.vue";

const props = defineProps<{ data: CompetitionData }>();
const emit = defineEmits<{ changed: [] }>();
const api = useApi();
const ask = useAsk();
const { isBusy, run } = useAction();
const { refresh: reloadCompetitions } = useCompetitions();
const competition = computed(() => props.data.detail.competition);
const manage = computed(() =>
  api.manage.competitions({ id: competition.value.id }),
);

const name = ref("");
const fields = ref<TournamentFields>({
  startsAt: null,
  locationId: null,
  isNext: false,
  isRegistrationOpen: false,
  info: null,
});
const isRanked = ref(true);
const trackPlayerShots = ref(true);
const slots = reactive({
  highlightTopSlots: 0,
  promotionSlots: 0,
  relegationSlots: 0,
});
watch(
  competition,
  (value) => {
    name.value = value.name;
    const { startsAt, locationId, isNext, isRegistrationOpen, info } = value;
    fields.value = { startsAt, locationId, isNext, isRegistrationOpen, info };
    isRanked.value = value.isRanked;
    if (value.type === "tournament")
      trackPlayerShots.value = value.settings.trackPlayerShots;
    if (value.type === "league") {
      const { highlightTopSlots, promotionSlots, relegationSlots } =
        value.settings;
      Object.assign(slots, {
        highlightTopSlots,
        promotionSlots,
        relegationSlots,
      });
    }
  },
  { immediate: true },
);
const SLOTS = [
  { key: "highlightTopSlots", label: "Hervorgehobene Plätze oben" },
  { key: "promotionSlots", label: "Aufstiegsplätze" },
  { key: "relegationSlots", label: "Abstiegsplätze" },
] as const;

const save = async () => {
  const input: CompetitionUpdate = {
    name: name.value,
    isRanked: isRanked.value,
  };
  if (competition.value.type === "tournament") {
    Object.assign(input, fields.value);
    input.settings = {
      ...competition.value.settings,
      trackPlayerShots: trackPlayerShots.value,
    };
  }
  if (competition.value.type === "league")
    input.settings = { ...competition.value.settings, ...slots };
  if (!(await run(() => unwrap(manage.value.patch(input)), "Gespeichert")))
    return;
  void reloadCompetitions();
  emit("changed");
};
const remove = async () => {
  if (
    !(await ask(
      "Wettbewerb löschen?",
      `„${competition.value.name}“ wird mit Teams und Spielplan gelöscht. Das lässt sich nicht rückgängig machen.`,
      "Löschen",
    ))
  )
    return;
  if (!(await run(() => unwrap(manage.value.delete()), "Wettbewerb gelöscht")))
    return;
  await reloadCompetitions();
  await navigateTo("/wettbewerbe");
};
</script>

<template>
  <form class="SettingsTab" @submit.prevent="save">
    <div class="bp-card box">
      <label class="bp-field"
        ><span class="bp-label">Name</span
        ><input v-model="name" class="bp-input" required maxlength="80"
      /></label>
      <TournamentFields
        v-if="competition.type === 'tournament'"
        v-model="fields"
        :can-register="!data.detail.stages.length"
      />
      <template v-if="competition.type === 'league'">
        <label v-for="{ key, label } in SLOTS" :key="key" class="bp-field"
          ><span class="bp-label">{{ label }}</span
          ><input
            v-model.number="slots[key]"
            type="number"
            min="0"
            max="20"
            required
            class="bp-input"
        /></label>
      </template>
      <label v-if="competition.type === 'tournament'" class="check"
        ><input v-model="trackPlayerShots" type="checkbox" /> Treffer je Spieler
        erfassen</label
      >
      <label class="check"
        ><input v-model="isRanked" type="checkbox" /> Zählt für Elo, Profile und
        Rekorde</label
      >
      <button class="bp-btn bp-btn--primary bp-btn--wide" :disabled="isBusy">
        Speichern
      </button>
    </div>
    <button
      type="button"
      class="bp-btn bp-btn--danger bp-btn--wide"
      :disabled="isBusy || data.games.length > 0"
      @click="remove"
    >
      Wettbewerb löschen
    </button>
    <p v-if="data.games.length" class="bp-help">
      Löschen geht nur, solange es keine Spiele gibt.
    </p>
  </form>
</template>

<style scoped>
.SettingsTab {
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-width: 520px;
}
.box {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
}
</style>

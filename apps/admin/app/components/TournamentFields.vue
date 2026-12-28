<script setup lang="ts">
import type { CompetitionUpdate } from "@bipo/shared";

// Angaben, die es nur bei Turnieren gibt. canRegister: solange die Gruppen nicht ausgelost sind
export type TournamentFields = Required<
  Pick<
    CompetitionUpdate,
    "startsAt" | "locationId" | "isNext" | "isRegistrationOpen" | "info"
  >
>;
const fields = defineModel<TournamentFields>({ required: true });
const props = defineProps<{ canRegister: boolean }>();

const { data: allPlaces } = usePlaces();
// Bekannte Orte, dazu der jetzige, falls er keiner mehr ist
const places = computed(() =>
  allPlaces.value.filter(
    ({ id, isFixed }) => isFixed || id === fields.value.locationId,
  ),
);
const set = (changes: Partial<TournamentFields>) => {
  fields.value = { ...fields.value, ...changes };
};
const startsAt = computed({
  get: () => toLocalInput(fields.value.startsAt ?? null),
  set: (value) => set({ startsAt: value ? new Date(value) : null }),
});
const locationId = computed({
  get: () => fields.value.locationId ?? "",
  set: (value) => set({ locationId: value || null }),
});
const isNext = computed({
  get: () => !!fields.value.isNext,
  set: (value) => set({ isNext: value }),
});
const isRegistrationOpen = computed({
  get: () => !!fields.value.isRegistrationOpen,
  set: (value) => set({ isRegistrationOpen: value }),
});
const info = computed({
  get: () => fields.value.info ?? "",
  set: (value) => set({ info: value || null }),
});
</script>

<template>
  <label class="bp-field"
    ><span class="bp-label">Beginn</span
    ><input
      v-model="startsAt"
      type="datetime-local"
      class="bp-input"
      :required="isNext"
    /><span class="bp-help"
      >Gilt auch für alle Spiele des Turniers ohne eigene Uhrzeit.</span
    ></label
  >
  <label class="bp-field"
    ><span class="bp-label">Ort</span>
    <select v-model="locationId" class="bp-input">
      <option value="">Kein Ort</option>
      <option v-for="place in places" :key="place.id" :value="place.id">
        {{ place.name }}
      </option>
    </select>
    <span class="bp-help"
      >Gilt für alle Spiele des Turniers ohne eigenen Ort.</span
    >
  </label>
  <label class="bp-field"
    ><span class="bp-label">Hinweise</span
    ><textarea
      v-model="info"
      class="bp-input info"
      rows="5"
      maxlength="3000"
      placeholder="Einlass, Gebühr, Preise, Essen …"
    /><span class="bp-help"
      >Steht auf der Turnierseite, bis die Gruppen ausgelost sind. Links werden
      anklickbar.</span
    ></label
  >
  <div class="bp-field">
    <label class="check"
      ><input v-model="isNext" type="checkbox" /> Nächstes Turnier</label
    >
    <span class="bp-help"
      >Mit Countdown auf der Startseite und oben in der Turnierauswahl. Das
      bisherige nächste Turnier wird abgelöst.</span
    >
  </div>
  <div class="bp-field">
    <label class="check"
      ><input
        v-model="isRegistrationOpen"
        type="checkbox"
        :disabled="!props.canRegister"
      />
      Anmeldung geöffnet</label
    >
    <span class="bp-help">{{
      props.canRegister
        ? "Teams können sich auf der Turnierseite anmelden. Beim Auslosen der Gruppen schließt die Anmeldung von selbst."
        : "Die Gruppen stehen schon fest."
    }}</span>
  </div>
</template>

<style scoped>
.info {
  height: auto;
  padding-block: 10px;
  line-height: 1.45;
  resize: vertical;
}
</style>

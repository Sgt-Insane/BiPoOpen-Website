<script setup lang="ts">
import type { CompetitionCreate, CompetitionType } from "@bipo/shared";
import type { TournamentFields } from "./TournamentFields.vue";
import MultiSelect from "primevue/multiselect";

const visible = defineModel<boolean>("visible", { required: true });
const emit = defineEmits<{ created: [slug: string] }>();
const api = useApi();
const { isBusy, run } = useAction();
const { data: competitions } = useCompetitions();

const TYPES: { value: CompetitionType; label: string }[] = [
  { value: "tournament", label: "Turnier" },
  { value: "league", label: "Liga" },
  { value: "cup", label: "Pokal" },
];
const type = ref<CompetitionType>("tournament");
const name = ref("");
const getEmptyFields = (): TournamentFields => ({
  startsAt: null,
  locationId: null,
  isNext: false,
  isRegistrationOpen: false,
  info: null,
});
const tournamentFields = ref(getEmptyFields());
const division = ref(1);
const isRanked = ref(true);
const hasFinalFour = ref(true);
const sources = ref<string[]>([]);

// Die Saison beginnt im Sommer: ab Juli gilt das neue Jahr
const now = new Date();
const firstYear = now.getFullYear() - (now.getMonth() < 6 ? 1 : 0);
const getSeason = (year: number) => `${year}-${String(year + 1).slice(2)}`;
const seasons = [firstYear + 1, firstYear, firstYear - 1].map(getSeason);
const season = ref(getSeason(firstYear));

const suggestedName = computed(() => {
  const label = season.value.replace("-", "/");
  if (type.value === "league")
    return `BiPo League ${label}, ${division.value}. Liga`;
  return type.value === "cup" ? `BiPo League Cup ${label}` : "";
});
watch(visible, (isVisible) => {
  if (!isVisible) return;
  name.value = suggestedName.value;
  sources.value = [];
  tournamentFields.value = getEmptyFields();
});
watch(suggestedName, (value) => {
  name.value = value;
});

// Im Pokal spielen die Teams der Ligen derselben Saison, in einer neuen Liga oft die vom letzten Mal
const sourceOptions = computed(() =>
  competitions.value
    .filter((competition) =>
      type.value === "tournament"
        ? competition.type === "tournament"
        : competition.type === "league",
    )
    .sort((a, b) => (b.season ?? b.name).localeCompare(a.season ?? a.name))
    .map(({ slug, name }) => ({ value: slug, label: name })),
);
watch([type, season], () => {
  sources.value =
    type.value === "cup"
      ? competitions.value
          .filter(
            (entry) => entry.type === "league" && entry.season === season.value,
          )
          .map(({ slug }) => slug)
      : [];
});

const save = async () => {
  let slug = "";
  const isSaved = await run(async () => {
    const details = await Promise.all(
      sources.value.map((source) =>
        unwrap(api.competitions({ slug: source }).get()),
      ),
    );
    const teamIds = [
      ...new Set(
        details.flatMap(({ teams }) =>
          teams.filter((team) => !team.withdrawn).map(({ id }) => id),
        ),
      ),
    ];
    const fields = { name: name.value, isRanked: isRanked.value, teamIds };
    const input: CompetitionCreate =
      type.value === "tournament"
        ? {
            ...fields,
            type: "tournament",
            ...tournamentFields.value,
            settings: {
              groupCount: 4,
              advancingTeamsPerGroup: 2,
              trackPlayerShots: true,
              hasScores: true,
            },
          }
        : type.value === "league"
          ? {
              ...fields,
              type: "league",
              season: season.value,
              division: division.value,
              settings: {
                finalFourSeeds: hasFinalFour.value ? 4 : 0,
                highlightTopSlots: 4,
                promotionSlots: 0,
                relegationSlots: 0,
              },
            }
          : { ...fields, type: "cup", season: season.value };
    slug = (await unwrap(api.manage.competitions.post(input))).competition.slug;
  }, "Wettbewerb angelegt");
  if (!isSaved) return;
  visible.value = false;
  emit("created", slug);
};
</script>

<template>
  <BottomSheet v-model:visible="visible">
    <template #header><h2 class="sheet-title">Neuer Wettbewerb</h2></template>
    <form class="CreateSheet" @submit.prevent="save">
      <ChipTabs v-model="type" :options="TYPES" label="Art" />
      <div v-if="type !== 'tournament'" class="line">
        <label class="bp-field"
          ><span class="bp-label">Saison</span>
          <select v-model="season" class="bp-input">
            <option v-for="option in seasons" :key="option" :value="option">
              {{ option.replace("-", "/") }}
            </option>
          </select>
        </label>
        <label v-if="type === 'league'" class="bp-field"
          ><span class="bp-label">Liga</span>
          <select v-model="division" class="bp-input">
            <option v-for="option in 3" :key="option" :value="option">
              {{ option }}. Liga
            </option>
          </select>
        </label>
      </div>
      <label class="bp-field"
        ><span class="bp-label">Name</span
        ><input
          v-model="name"
          class="bp-input"
          required
          maxlength="80"
          placeholder="z. B. Weck BiPo Open 2027"
      /></label>
      <TournamentFields
        v-if="type === 'tournament'"
        v-model="tournamentFields"
        can-register
      />
      <label v-if="type === 'league'" class="check"
        ><input v-model="hasFinalFour" type="checkbox" /> Final Four am Ende der
        Saison</label
      >
      <label class="check"
        ><input v-model="isRanked" type="checkbox" /> Zählt für Elo, Profile und
        Rekorde</label
      >
      <div class="bp-field">
        <span class="bp-label">Teams übernehmen aus</span>
        <MultiSelect
          v-model="sources"
          :options="sourceOptions"
          option-label="label"
          option-value="value"
          placeholder="Keine"
          :max-selected-labels="2"
          selected-items-label="{0} ausgewählt"
          :show-toggle-all="false"
          aria-label="Teams übernehmen aus"
          fluid
        />
        <span class="bp-help"
          >Einzelne Teams lassen sich danach hinzufügen und entfernen.</span
        >
      </div>
      <button
        class="bp-btn bp-btn--primary bp-btn--wide"
        :disabled="isBusy || !name.trim()"
      >
        Anlegen
      </button>
    </form>
  </BottomSheet>
</template>

<style scoped>
.CreateSheet {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.line {
  display: flex;
  gap: 12px;
}
.line > * {
  flex: 1;
}
</style>

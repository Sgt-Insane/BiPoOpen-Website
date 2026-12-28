<script setup lang="ts">
import { getKoRoundName, isPowerOfTwo } from "@bipo/shared";

// Gruppen auslosen oder von Hand einteilen. Gespeichert wird erst mit "Spielplan erstellen"
const props = defineProps<{ data: CompetitionData }>();
const emit = defineEmits<{ changed: [] }>();
const api = useApi();
const ask = useAsk();
const { isBusy, run } = useAction();

const teams = computed(() =>
  props.data.detail.teams.filter((team) => !team.withdrawn),
);
const savedGroups = computed(() =>
  props.data.detail.stages
    .filter(({ type }) => type === "group")
    .map(({ teamIds }) => teamIds),
);
const settings = computed(() =>
  props.data.detail.competition.type === "tournament"
    ? props.data.detail.competition.settings
    : undefined,
);
const isPlayed = computed(() => props.data.games.length > 0);

const groups = ref<string[][]>([]);
const advancing = ref(2);
const selectedId = ref<string>();
watch(
  () => props.data,
  () => {
    const known = new Set(teams.value.map(({ id }) => id));
    groups.value = savedGroups.value.length
      ? savedGroups.value.map((ids) => ids.filter((id) => known.has(id)))
      : Array.from({ length: settings.value?.groupCount ?? 4 }, () => []);
    advancing.value = settings.value?.advancingTeamsPerGroup ?? 2;
    selectedId.value = undefined;
  },
  { immediate: true },
);

const groupCount = computed({
  get: () => groups.value.length,
  set: (count) => {
    groups.value = Array.from(
      { length: count },
      (_, index) => groups.value[index] ?? [],
    );
  },
});
const getTeam = (id: string) => teams.value.find((team) => team.id === id);
const unassigned = computed(() =>
  teams.value.filter(
    ({ id }) => !groups.value.some((group) => group.includes(id)),
  ),
);
const isChanged = computed(
  () =>
    JSON.stringify(groups.value) !== JSON.stringify(savedGroups.value) ||
    advancing.value !== settings.value?.advancingTeamsPerGroup,
);

const shuffle = <T,>(values: T[]) => {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other]!, result[index]!];
  }
  return result;
};
const draw = () => {
  const ids = shuffle(teams.value.map(({ id }) => id));
  groups.value = groups.value.map((_, group) =>
    ids.filter((_, index) => index % groups.value.length === group),
  );
  selectedId.value = undefined;
};
const move = (id: string, group: number) => {
  groups.value = groups.value.map((ids, index) => [
    ...ids.filter((other) => other !== id),
    ...(index === group ? [id] : []),
  ]);
  selectedId.value = undefined;
};
// Erst ein Team antippen, dann ein zweites: Die beiden tauschen die Plaetze
const pick = (id: string) => {
  if (isPlayed.value) return;
  const first = selectedId.value;
  if (!first || first === id) {
    selectedId.value = first ? undefined : id;
    return;
  }
  groups.value = groups.value.map((ids) =>
    ids.map((other) => (other === first ? id : other === id ? first : other)),
  );
  selectedId.value = undefined;
};

const koTeams = computed(() => groups.value.length * advancing.value);
const blocker = computed(() => {
  if (unassigned.value.length)
    return `${unassigned.value.length} Teams ohne Gruppe`;
  if (groups.value.some((group) => group.length < 2))
    return "Jede Gruppe braucht zwei Teams";
  if (groups.value.some((group) => group.length < advancing.value))
    return "Mehr Weiterkommende als Teams in einer Gruppe";
  if (koTeams.value < 2 || !isPowerOfTwo(koTeams.value))
    return `Mit ${koTeams.value} Teams geht keine K.o.-Runde`;
  return "";
});
const save = async () => {
  if (
    savedGroups.value.length &&
    !(await ask(
      "Spielplan neu erstellen?",
      "Der bisherige Spielplan wird ersetzt, auch von Hand geänderte Paarungen.",
      "Neu erstellen",
    ))
  )
    return;
  const { id } = props.data.detail.competition;
  if (
    await run(
      () =>
        unwrap(
          api.manage.competitions({ id }).groups.put({
            groups: groups.value,
            advancingTeamsPerGroup: advancing.value,
          }),
        ),
      "Spielplan erstellt",
    )
  )
    emit("changed");
};
</script>

<template>
  <div class="GroupsTab">
    <p v-if="isPlayed" class="bp-notice">
      Es gibt schon Ergebnisse. Die Gruppen stehen deshalb fest.
    </p>
    <template v-else>
      <div class="line">
        <label class="bp-field"
          ><span class="bp-label">Gruppen</span>
          <select v-model="groupCount" class="bp-input">
            <option v-for="count in 16" :key="count" :value="count">
              {{ count }}
            </option>
          </select>
        </label>
        <label class="bp-field"
          ><span class="bp-label">Weiter je Gruppe</span>
          <select v-model="advancing" class="bp-input">
            <option v-for="count in 8" :key="count" :value="count">
              {{ count }}
            </option>
          </select>
        </label>
        <button
          type="button"
          class="bp-btn"
          :disabled="teams.length < 2"
          @click="draw"
        >
          <i class="pi pi-sparkles" />Auslosen
        </button>
      </div>
      <p class="bp-help">
        {{
          selectedId
            ? "Jetzt das zweite Team antippen zum Tauschen, oder „Hierher“ zum Verschieben."
            : "Zwei Teams nacheinander antippen, um sie zu tauschen."
        }}
      </p>
    </template>

    <section v-if="unassigned.length">
      <h2 class="bp-section-title">Ohne Gruppe</h2>
      <div class="bp-card">
        <button
          v-for="team in unassigned"
          :key="team.id"
          type="button"
          class="bp-row team"
          :class="{ 'is-selected': team.id === selectedId }"
          :disabled="isPlayed"
          @click="selectedId = team.id === selectedId ? undefined : team.id"
        >
          <PlayerAvatar
            is-team
            :name="team.name"
            :image-id="team.logoId"
          /><span class="bp-row-title">{{ team.name }}</span>
        </button>
      </div>
    </section>

    <div class="groups">
      <section v-for="(group, index) in groups" :key="index" class="bp-card">
        <header class="group-head">
          <h2>Gruppe {{ String.fromCharCode(65 + index) }}</h2>
          <button
            v-if="selectedId && !group.includes(selectedId)"
            type="button"
            class="bp-btn bp-btn--small"
            @click="move(selectedId, index)"
          >
            Hierher
          </button>
        </header>
        <button
          v-for="id in group"
          :key="id"
          type="button"
          class="bp-row team"
          :class="{ 'is-selected': id === selectedId }"
          :aria-pressed="id === selectedId"
          :disabled="isPlayed"
          @click="pick(id)"
        >
          <PlayerAvatar
            is-team
            :name="getTeam(id)?.name ?? '?'"
            :image-id="getTeam(id)?.logoId"
          />
          <span class="bp-row-main">
            <span class="bp-row-title">{{ getTeam(id)?.name }}</span>
            <span class="bp-row-text">{{
              getTeam(id)
                ?.players.map(({ name }) => name)
                .join(" & ")
            }}</span>
          </span>
        </button>
        <p v-if="!group.length" class="bp-empty">Noch leer</p>
      </section>
    </div>

    <div v-if="!isPlayed" class="save">
      <p v-if="!blocker" class="bp-help">
        {{ koTeams }} Teams kommen weiter, die K.o.-Runde beginnt mit:
        {{ getKoRoundName(koTeams / 2) }}
      </p>
      <button
        type="button"
        class="bp-btn bp-btn--primary bp-btn--wide"
        :disabled="!!blocker || !isChanged || isBusy"
        @click="save"
      >
        {{
          blocker ||
          (isChanged ? "Spielplan erstellen" : "Spielplan ist aktuell")
        }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.GroupsTab {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.line {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 10px;
}
.line .bp-field {
  flex: 1;
}
.groups {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
  align-items: start;
  gap: 14px;
}
.group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 48px;
  padding: 0 14px;
  border-bottom: 1px solid var(--bp-border);
  background: var(--bp-surface-soft);
}
.group-head h2 {
  font-size: 16px;
  color: var(--bp-text-strong);
}
.team {
  --avatar-size: 34px;
}
.is-selected,
button.team.is-selected:hover {
  background: var(--bp-primary-weak);
  box-shadow: inset 3px 0 var(--main-color);
}
.save {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>

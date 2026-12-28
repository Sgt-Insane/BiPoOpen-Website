<script setup lang="ts">
import type { Competition } from "@bipo/shared";

// Paarungen fuer den Abend auslosen: erst ein Team, dann einen Gegner, gegen den es in dieser Runde noch nicht gespielt hat
const visible = defineModel<boolean>("visible", { required: true });
const props = defineProps<{ data: CompetitionData; leagues: Competition[] }>();

const slug = ref(props.data.detail.competition.slug);
const leagueOptions = computed(() =>
  props.leagues.map((league) => ({
    value: league.slug,
    label: `${league.division}. Liga`,
  })),
);
// Die Liga der Seite ist schon geladen, nur eine andere kommt dazu
const isShownLeague = computed(
  () => slug.value === props.data.detail.competition.slug,
);
const { data: other } = useCompetition(() =>
  isShownLeague.value ? undefined : slug.value,
);
const data = computed(() => (isShownLeague.value ? props.data : other.value));
const teams = computed(() => getActiveTeams(data.value?.detail.teams ?? []));

type Round = "first" | "second";
const ROUNDS: { value: Round; label: string }[] = [
  { value: "first", label: "Hinrunde" },
  { value: "second", label: "Rückrunde" },
];
const round = ref<Round>("first");
const roundLabel = computed(
  () => ROUNDS.find(({ value }) => value === round.value)!.label,
);
const seasonGames = computed(() => getSeasonGames(data.value?.games ?? []));
const playedPairs = computed(
  () =>
    new Set(
      splitByRound(seasonGames.value)[round.value === "first" ? 0 : 1].map(
        ({ sides }) =>
          sides
            .map(({ team }) => team?.id ?? "")
            .sort()
            .join(),
      ),
    ),
);

// ─── Auslosung ───
// Der Stand bleibt beim Schliessen erhalten, nur ein laufender Dreh wird verworfen
const REVEAL_MS = 1200; // gezogenes Team kurz zeigen, bevor das Rad mit den Gegnern kommt
const RESULT_MS = 600;
const participantIds = ref<string[]>([]);
const pairs = ref<[Team, Team][]>([]);
const drawn = ref<[Team | null, Team | null]>([null, null]);
const phase = ref<"team" | "opponent" | "result">("team");
const isSpinning = ref(false);
const isRevealing = ref(false);
const isLocked = computed(() => isSpinning.value || isRevealing.value);
let timer: ReturnType<typeof setTimeout> | undefined;
onBeforeUnmount(() => clearTimeout(timer));

const drawnIds = computed(() => pairs.value.flat().map(({ id }) => id));
const available = computed(() =>
  teams.value.filter(
    ({ id }) =>
      participantIds.value.includes(id) && !drawnIds.value.includes(id),
  ),
);
const getOpponents = (team: Team) =>
  available.value.filter(
    ({ id }) =>
      id !== team.id && !playedPairs.value.has([id, team.id].sort().join()),
  );
const candidates = computed(() =>
  available.value.filter((team) => getOpponents(team).length),
);
const wheelTeams = computed(() =>
  phase.value === "team" || !drawn.value[0]
    ? candidates.value
    : getOpponents(drawn.value[0]),
);
const wheelWeights = computed(() =>
  getWheelWeights(
    wheelTeams.value.map(
      ({ id }) =>
        seasonGames.value.filter(({ sides }) =>
          sides.some(({ team }) => team?.id === id),
        ).length,
    ),
  ),
);
const hiddenCount = computed(() =>
  phase.value === "team" && candidates.value.length
    ? available.value.length - candidates.value.length
    : 0,
);

const wheel = useTemplateRef("wheel");
const onDone = (team: Team) => {
  isSpinning.value = false;
  isRevealing.value = true;
  const isFirst = phase.value === "team";
  drawn.value = isFirst ? [team, null] : [drawn.value[0], team];
  timer = setTimeout(
    () => {
      isRevealing.value = false;
      phase.value = isFirst ? "opponent" : "result";
    },
    isFirst ? REVEAL_MS : RESULT_MS,
  );
};
const clear = () => {
  clearTimeout(timer);
  isSpinning.value = false;
  isRevealing.value = false;
  drawn.value = [null, null];
  phase.value = "team";
};
const next = () => {
  pairs.value.push(drawn.value as [Team, Team]);
  clear();
};
const restart = () => {
  clear();
  pairs.value = [];
};
const setDefaultRound = () => {
  round.value =
    data.value && isFirstRoundDone(data.value.detail, seasonGames.value)
      ? "second"
      : "first";
};

watch(round, clear);
watch(
  () => teams.value.map(({ id }) => id).join(),
  () => {
    restart();
    participantIds.value = teams.value.map(({ id }) => id);
    setDefaultRound();
  },
  { immediate: true },
);
watch(visible, (isVisible) => {
  if (!isVisible) {
    if (isLocked.value) clear();
    return;
  }
  isPicking.value = false;
  if (pairs.value.length || drawn.value[0]) return;
  slug.value = props.data.detail.competition.slug;
  setDefaultRound();
});

// ─── Wer ist da? ───
// Gilt erst mit dem Knopf, "Zurück" verwirft die Auswahl
const isPicking = ref(false);
const pickedIds = ref<string[]>([]);
const openPicker = () => {
  pickedIds.value = [...participantIds.value];
  isPicking.value = true;
};
const togglePicked = (id: string) => {
  pickedIds.value = pickedIds.value.includes(id)
    ? pickedIds.value.filter((other) => other !== id)
    : [...pickedIds.value, id];
};
const applyPicked = () => {
  participantIds.value = pickedIds.value;
  if (drawn.value.some((team) => team && !pickedIds.value.includes(team.id)))
    clear();
  isPicking.value = false;
};
</script>

<template>
  <BottomSheet v-model:visible="visible" :closable="!isPicking">
    <template #header>
      <h2 v-if="!isPicking" class="sheet-title">Spielauslosung</h2>
      <div v-else class="picker-head">
        <button
          type="button"
          class="bp-round-btn"
          aria-label="Zurück"
          @click="isPicking = false"
        >
          <i class="pi pi-chevron-left" />
        </button>
        <div>
          <h2 class="sheet-title">Wer ist heute da?</h2>
          <p class="bp-subtitle">Nur diese Teams kommen ins Rad</p>
        </div>
      </div>
    </template>

    <div v-if="isPicking" class="picker">
      <div class="line">
        <b>{{ pickedIds.length }} von {{ teams.length }} da</b>
        <button
          type="button"
          class="bp-btn bp-btn--small"
          @click="pickedIds = teams.map(({ id }) => id)"
        >
          Alle
        </button>
        <button
          type="button"
          class="bp-btn bp-btn--small"
          @click="pickedIds = []"
        >
          Keine
        </button>
      </div>
      <div class="grid">
        <button
          v-for="team in teams"
          :key="team.id"
          type="button"
          class="pick"
          role="checkbox"
          :aria-checked="pickedIds.includes(team.id)"
          @click="togglePicked(team.id)"
        >
          <span class="pick-mark"><i class="pi pi-check" /></span>
          <PlayerAvatar is-team :name="team.name" :image-id="team.logoId" />
          {{ team.name }}
          <small v-if="drawnIds.includes(team.id)">ausgelost</small>
        </button>
      </div>
      <div class="picker-footer">
        <p class="bp-help">Tippe ein Team an, um es an- oder abzuwählen</p>
        <button
          type="button"
          class="bp-btn bp-btn--primary bp-btn--wide"
          :disabled="pickedIds.length < 2"
          @click="applyPicked"
        >
          {{
            pickedIds.length < 2
              ? "Mindestens 2 Teams wählen"
              : `Mit ${pickedIds.length} Teams auslosen`
          }}
        </button>
      </div>
    </div>

    <template v-else>
      <div class="settings">
        <PillSelect
          v-if="leagueOptions.length > 1"
          v-model="slug"
          :options="leagueOptions"
          label="Liga"
          :disabled="isLocked"
        />
        <PillSelect
          v-model="round"
          :options="ROUNDS"
          label="Runde"
          :disabled="isLocked"
        />
        <button
          type="button"
          class="participants"
          :disabled="isLocked"
          @click="openPicker"
        >
          <i class="pi pi-users" />{{ participantIds.length }} von
          {{ teams.length }} da<i class="pi pi-chevron-right" />
        </button>
      </div>

      <p v-if="!data" class="bp-empty">Wird geladen …</p>
      <p v-else-if="!wheelTeams.length" class="bp-empty">
        {{
          participantIds.length < 2
            ? "Wähle mindestens zwei Teams aus."
            : `Keine weiteren Paarungen in der ${roundLabel} möglich.`
        }}
      </p>
      <template v-else>
        <div class="wheel">
          <LeagueWheel
            ref="wheel"
            :entries="wheelTeams"
            :weights="wheelWeights"
            :disabled="isRevealing || phase === 'result'"
            @start="isSpinning = true"
            @done="onDone"
          />
        </div>
        <p
          v-if="wheelWeights.some((weight) => weight > 1)"
          class="bp-help note"
        >
          Je weniger Spiele ein Team hat, desto größer ist sein Feld.
        </p>
        <p v-if="hiddenCount" class="bp-help note">
          {{ hiddenCount === 1 ? "1 Team hat" : `${hiddenCount} Teams haben` }}
          in der {{ roundLabel }} keinen möglichen Gegner mehr und
          {{ hiddenCount === 1 ? "ist" : "sind" }} ausgeblendet.
        </p>
      </template>

      <div v-if="wheelTeams.length || drawn[0]" class="result">
        <h3 class="bp-section-title">Ausgelost</h3>
        <div class="versus">
          <template v-for="(team, side) in drawn" :key="side">
            <b v-if="side" class="vs">vs</b>
            <div class="slot" :class="{ 'is-empty': !team }">
              <PlayerAvatar
                v-if="team"
                is-team
                :name="team.name"
                :image-id="team.logoId"
              />
              <span v-else class="question">?</span>
              {{ team?.name ?? (side ? "Gegner" : "Team") }}
            </div>
          </template>
        </div>
        <div class="buttons">
          <button
            v-if="drawn[0]"
            type="button"
            class="bp-btn"
            :disabled="isLocked"
            @click="clear"
          >
            Neu drehen
          </button>
          <button
            v-if="phase === 'result'"
            type="button"
            class="bp-btn bp-btn--primary"
            @click="next"
          >
            Nächstes Spiel
          </button>
          <button
            v-else
            type="button"
            class="bp-btn bp-btn--primary"
            :disabled="isLocked"
            @click="wheel?.spin()"
          >
            {{
              isSpinning
                ? "Dreht …"
                : phase === "opponent"
                  ? "Gegner drehen"
                  : "Drehen"
            }}
          </button>
        </div>
      </div>

      <template v-if="pairs.length">
        <div class="line pairs-head">
          <b>Ausgeloste Spiele ({{ pairs.length }})</b
          ><button
            type="button"
            class="bp-btn bp-btn--small"
            :disabled="isSpinning"
            @click="restart"
          >
            Neu starten
          </button>
        </div>
        <div v-for="[home, away] in pairs" :key="home.id" class="pair">
          <PlayerAvatar is-team :name="home.name" :image-id="home.logoId" />
          <span v-fit-text>{{ home.name }}</span>
          <b class="vs">vs</b>
          <span v-fit-text class="away">{{ away.name }}</span>
          <PlayerAvatar is-team :name="away.name" :image-id="away.logoId" />
        </div>
      </template>
    </template>
  </BottomSheet>
</template>

<style scoped>
.picker-head {
  display: flex;
  align-items: center;
  gap: 12px;
}
.settings {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.participants {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 14px;
  border: 1px solid var(--bp-border-strong);
  border-radius: 999px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font-size: 14px;
  font-weight: 700;
}
.participants:disabled {
  opacity: 0.45;
}
.participants .pi {
  font-size: 12px;
}
/* Auf breiten Bildschirmen begrenzt, damit das Ergebnis darunter sichtbar bleibt */
.wheel {
  width: min(100%, 60dvh);
  margin: 22px auto 0;
}
.note {
  margin-top: 12px;
  text-align: center;
}

.result {
  margin-top: 22px;
  padding: 16px 12px 12px;
  border-radius: 16px;
  background: var(--bp-fill-soft);
  text-align: center;
}
.versus {
  display: flex;
  align-items: center;
  gap: 8px;
}
.vs {
  color: var(--main-color);
}
.slot {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  min-width: 0;
  color: var(--bp-text-strong);
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;
  --avatar-size: 44px;
}
.is-empty {
  color: var(--bp-text-faint);
}
.question {
  width: 44px;
  height: 44px;
  border: 2px dashed var(--bp-border-strong);
  border-radius: 10px;
  line-height: 40px;
}
.buttons {
  display: flex;
  gap: 10px;
  margin-top: 16px;
}
.buttons .bp-btn {
  flex: 1;
}

.line {
  display: flex;
  align-items: center;
  gap: 6px;
}
.line b {
  flex: 1;
  color: var(--bp-text-strong);
}
.pairs-head {
  margin: 24px 0 6px;
}
.pair {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 0;
  border-bottom: 1px solid var(--bp-border);
  --avatar-size: 32px;
}
.pair > span:not(.PlayerAvatar) {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--bp-text-strong);
  font-size: 14px;
  white-space: nowrap;
}
.pair .away {
  text-align: right;
}
.pair .vs {
  font-size: 13px;
}

.picker {
  display: flex;
  flex-direction: column;
  min-height: 100%;
}
.grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}
.pick {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 10px 6px;
  border: 2px solid var(--main-color);
  border-radius: 12px;
  background: var(--bp-primary-faint);
  color: var(--bp-text-strong);
  font-size: 13px;
  font-weight: 700;
  line-height: 1.2;
  overflow-wrap: anywhere;
  --avatar-size: 44px;
}
.pick small {
  color: var(--main-color);
  font-weight: 400;
}
.pick-mark {
  position: absolute;
  top: 6px;
  right: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--main-color);
  color: white;
}
.pick-mark .pi {
  font-size: 10px;
}
.pick[aria-checked="false"] {
  border: 2px dashed var(--bp-border-strong);
  background: var(--bp-surface);
  opacity: 0.5;
}
.pick[aria-checked="false"] .pick-mark {
  border: 1.5px solid var(--bp-text-faint);
  background: none;
}
.pick[aria-checked="false"] .pi {
  display: none;
}
.picker-footer {
  position: sticky;
  bottom: 0;
  margin-top: auto;
  padding-top: 20px;
  background: var(--bp-surface);
  text-align: center;
}
.picker-footer .bp-help {
  margin-bottom: 12px;
}
@media (width >= 600px) {
  .grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
</style>

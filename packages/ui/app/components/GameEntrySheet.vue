<script setup lang="ts">
import { KNECHT_PATH, type GameUpdate, type LocationInput } from "@bipo/shared";

const visible = defineModel<boolean>("visible", { required: true });
// canTrack: Statt das Ergebnis einzutragen, mit dem BiPo Knecht mitzaehlen
// waitingFor: Die Seite laesst oben erst noch etwas auswaehlen, z.B. "Paarung wählen" im Pokal
const props = defineProps<{
  entry: GameEntry;
  waitingFor?: string;
  canTrack?: boolean;
}>();
const emit = defineEmits<{ saved: [gameId: string] }>();

const api = useApi();
const { isBusy, run } = useAction();
const { data: players, refresh: reloadPlayers } = usePlayers();

const sides = ref<[EntrySide, EntrySide]>([
  { teamId: null, score: null, players: [] },
  { teamId: null, score: null, players: [] },
]);
const hasPlayerScores = ref(true);
// Nur beim Bearbeiten, neue Spiele bekommen die Zeit beim Speichern
const playedAt = ref("");
const location = ref<LocationInput | null>(null);
const locationField = useTemplateRef("locationField");
// Kommt dieselbe Anfrage nach einem Funkloch nochmal an, entsteht kein zweites Spiel
let newId = "";

const game = computed(() => props.entry.game);
const teams = computed(
  () => props.entry.detail?.teams.filter((team) => !team.withdrawn) ?? [],
);
const isOpenGame = computed(
  () => !game.value?.competition && !props.entry.detail,
);
const canPickTeams = computed(
  () => !game.value && !!props.entry.detail && !props.entry.matchup,
);
// Die Treffer ergeben sich aus den Wuerfen, die der Knecht gezaehlt hat
const isLocked = computed(() => !!game.value?.hasEvents);

const setTeam = (side: 0 | 1, teamId: string | null) => {
  const team = teams.value.find(({ id }) => id === teamId);
  sides.value[side] = {
    teamId,
    score: null,
    players: team?.players.map(({ name }) => ({ name, score: null })) ?? [],
  };
};

watch(
  [visible, () => props.entry],
  () => {
    if (!visible.value) return;
    newId = crypto.randomUUID();
    const { detail, matchup } = props.entry;
    location.value = game.value
      ? (toGameUpdate(game.value).location ?? null)
      : null;
    if (game.value) {
      sides.value = game.value.sides.map(({ team, score, players }) => ({
        teamId: team?.id ?? null,
        score,
        players: players.map(({ player, score }) => ({
          name: player?.name ?? "",
          score,
        })),
      })) as [EntrySide, EntrySide];
      hasPlayerScores.value = game.value.sides.every(({ players }) =>
        players.every(({ score }) => score !== null),
      );
      playedAt.value = toLocalInput(game.value.playedAt);
      return;
    }
    hasPlayerScores.value =
      detail?.competition.type !== "tournament" ||
      detail.competition.settings.trackPlayerShots;
    if (detail) {
      setTeam(0, matchup?.team1Id ?? null);
      setTeam(1, matchup?.team2Id ?? null);
    } else
      sides.value = [0, 1].map(() => ({
        teamId: null,
        score: null,
        players: [{ name: "", score: null }],
      })) as [EntrySide, EntrySide];
  },
  { immediate: true },
);

const totals = computed(() =>
  sides.value.map((side) => getEntryScore(side, hasPlayerScores.value)),
);
const isWinner = (side: 0 | 1) =>
  totals.value[side] !== null &&
  totals.value[side ? 0 : 1] !== null &&
  totals.value[side]! > totals.value[side ? 0 : 1]!;
const getTeam = (side: 0 | 1) =>
  game.value?.sides[side].team ??
  teams.value.find(({ id }) => id === sides.value[side].teamId);
const names = computed(() =>
  sides.value.flatMap((side) => side.players.map((player) => player.name)),
);
const canTogglePlayers = computed(
  () =>
    !isLocked.value &&
    !isOpenGame.value &&
    sides.value.some(({ players }) => players.length > 1),
);

// Nur neue Spiele, bearbeitete sind schon eingerechnet
const eloChanges = computed(() =>
  game.value ||
  !players.value.length ||
  props.entry.detail?.competition.isRanked === false
    ? []
    : getEloPreview(
        sides.value,
        totals.value,
        hasPlayerScores.value,
        players.value,
      ),
);

// Halbe Treffer: 4 -> 4,5 und zurueck
const toggleHalf = (score: number | null) =>
  score === null ? 0.5 : score % 1 ? score - 0.5 : score + 0.5;

const sidesBlocker = computed(() => {
  if (props.waitingFor) return props.waitingFor;
  if (canPickTeams.value && sides.value.some(({ teamId }) => !teamId))
    return "Teams wählen";
  return isOpenGame.value &&
    !game.value &&
    names.value.some((name) => !name.trim())
    ? "Spieler wählen"
    : "";
});
const blocker = computed(() => {
  if (sidesBlocker.value) return sidesBlocker.value;
  if (totals.value.some((total) => total === null))
    return "Alle Würfe eintragen";
  if (!isOpenGame.value && totals.value[0] === totals.value[1])
    return "Kein Unentschieden möglich";
  if (game.value?.playedAt && !playedAt.value) return "Zeit wählen";
  return "";
});

// Sobald Treffer gewaehlt sind, traegt jemand von Hand ein
const isUntouched = computed(() =>
  sides.value.every(
    ({ score, players }) =>
      score === null && players.every((player) => player.score === null),
  ),
);
const isTracking = computed(() => !!props.canTrack && isUntouched.value);
const submitBlocker = computed(() =>
  isTracking.value ? sidesBlocker.value : blocker.value,
);
const submitLabel = computed(() => {
  if (submitBlocker.value) return submitBlocker.value;
  if (isTracking.value) return "Mit dem Knecht tracken";
  return game.value ? "Speichern" : "Ergebnis eintragen";
});
// Fuer die Vorschlaege beim naechsten Spiel, nicht beim Bearbeiten alter
const rememberNames = () => {
  if (!game.value) rememberPlayers(names.value);
};
const track = () =>
  run(async () => {
    await locationField.value?.settle();
    rememberNames();
    setKnechtLaunch(
      createKnechtMatch(
        sides.value,
        props.entry,
        location.value,
        players.value,
      ),
    );
    window.location.assign(KNECHT_PATH);
  });

const save = async () => {
  const newSides = sides.value.map(({ teamId, players }, side) => ({
    teamId,
    score: totals.value[side]!,
    players: players.map(({ name, score }) => ({
      name,
      score: hasPlayerScores.value ? score : null,
    })),
  })) as GameUpdate["sides"];
  const time = playedAt.value ? new Date(playedAt.value) : null;
  const isSaved = await run(
    async () => {
      await locationField.value?.settle();
      if (!game.value) {
        const { detail, stage, matchup } = props.entry;
        await unwrap(
          api.games.post(
            {
              id: newId,
              playedAt: new Date(),
              location: location.value,
              cupColors: [],
              stageId: detail && stage?.id,
              matchupId: matchup?.id,
              sides: newSides,
            },
            { headers: getPushSenderHeaders() },
          ),
        );
      } else {
        const old = toGameUpdate(game.value);
        // Unveraendert: Sekunden behalten. Sonst verschiebt sich das Ende mit
        const isSameTime = playedAt.value === toLocalInput(game.value.playedAt);
        const shift =
          time && old.playedAt ? time.getTime() - old.playedAt.getTime() : 0;
        const times = isSameTime
          ? {}
          : {
              playedAt: time,
              endedAt:
                old.endedAt && time
                  ? new Date(old.endedAt.getTime() + shift)
                  : null,
            };
        await unwrap(
          api.games({ id: game.value.id }).put({
            ...old,
            ...times,
            location: location.value,
            sides: newSides,
          }),
        );
      }
      void reloadPlayers();
    },
    game.value ? "Spiel geändert" : "Spiel eingetragen",
  );
  if (!isSaved) return;
  rememberNames();
  visible.value = false;
  emit("saved", game.value?.id ?? newId);
};
</script>

<template>
  <BottomSheet v-model:visible="visible">
    <template #header>
      <div>
        <h2 class="sheet-title">
          {{
            game
              ? "Spiel bearbeiten"
              : canTrack
                ? "Neues Spiel"
                : "Ergebnis eintragen"
          }}
        </h2>
        <p class="bp-subtitle">
          {{
            (entry.detail?.competition ?? game?.competition)?.name ??
            "Offenes Spiel"
          }}{{
            (entry.stage ?? game?.stage)
              ? ` · ${(entry.stage ?? game?.stage)!.name}`
              : ""
          }}
        </p>
      </div>
    </template>

    <div v-if="$slots.top" class="ge-top"><slot name="top" /></div>
    <form class="GameEntrySheet" @submit.prevent="save">
      <template v-if="!waitingFor">
        <section
          v-for="side in [0, 1] as const"
          :key="side"
          class="ge-side"
          :class="{ 'ge-side--winner': isWinner(side) }"
        >
          <header class="ge-side-header">
            <template v-if="!isOpenGame && !canPickTeams">
              <PlayerAvatar
                is-team
                :name="getTeam(side)?.name ?? '?'"
                :image-id="getTeam(side)?.logoId"
              />
              <span v-fit-text class="ge-team-name">{{
                getTeam(side)?.name
              }}</span>
            </template>
            <span v-else class="bp-section-title ge-side-label"
              >Team {{ side + 1 }}</span
            >
            <span v-if="isWinner(side)" class="ge-win-badge">Sieg</span>
            <span
              class="ge-side-score"
              :class="{ 'ge-side-score--empty': totals[side] === null }"
              >{{
                totals[side] === null ? "—" : formatScore(totals[side]!)
              }}</span
            >
          </header>

          <TeamSelect
            v-if="canPickTeams"
            :model-value="sides[side].teamId"
            :teams="teams"
            :excluded-ids="[sides[side ? 0 : 1].teamId]"
            :label="`Team ${side + 1}`"
            @update:model-value="setTeam(side, $event)"
          />

          <div
            v-for="(player, index) in sides[side].players"
            :key="index"
            class="ge-player"
          >
            <div v-if="isOpenGame" class="ge-player-line">
              <PlayerInput
                v-model="player.name"
                class="ge-player-input"
                recent-first
                :excluded-names="names.filter((name) => name !== player.name)"
                :label="`Team ${side + 1}, Spieler ${index + 1}`"
              />
              <button
                v-if="sides[side].players.length > 1 && !isLocked"
                type="button"
                class="bp-btn"
                aria-label="Spieler entfernen"
                @click="sides[side].players.splice(index, 1)"
              >
                <i class="pi pi-times" />
              </button>
            </div>
            <span
              v-else-if="hasPlayerScores && sides[side].players.length > 1"
              class="bp-label"
              >{{ player.name }}</span
            >
            <div v-if="hasPlayerScores" class="ge-score-row">
              <ScorePicker
                v-model="player.score"
                :disabled="isLocked"
                :label="`Treffer ${player.name}`"
                class="ge-score-picker"
              />
              <button
                type="button"
                class="ge-half"
                :class="{ 'ge-half--on': (player.score ?? 0) % 1 }"
                :aria-pressed="!!((player.score ?? 0) % 1)"
                aria-label="Halber Treffer"
                :disabled="isLocked"
                @click="player.score = toggleHalf(player.score)"
              >
                ½
              </button>
            </div>
          </div>

          <ScorePicker
            v-if="!hasPlayerScores && sides[side].players.length"
            v-model="sides[side].score"
            :label="`Treffer Team ${side + 1}`"
          />

          <button
            v-if="isOpenGame && !isLocked && sides[side].players.length < 3"
            type="button"
            class="ge-add-player"
            @click="sides[side].players.push({ name: '', score: null })"
          >
            <i class="pi pi-plus" />Mitspieler
          </button>
        </section>

        <p v-if="isLocked" class="bp-notice">
          Die Treffer kommen aus den Würfen, die der BiPo Knecht gezählt hat.
        </p>
        <label v-if="canTogglePlayers" class="check"
          ><input v-model="hasPlayerScores" type="checkbox" /> Treffer je
          Spieler erfassen</label
        >

        <EloPreview v-if="eloChanges.length" :changes="eloChanges" />

        <label v-if="game" class="bp-field">
          <span class="bp-label">Gespielt am</span>
          <input v-model="playedAt" type="datetime-local" class="bp-input" />
        </label>
        <!-- Turniere traegt der Admin oft von woanders ein -->
        <LocationField
          ref="locationField"
          v-model="location"
          :detect="!game && entry.detail?.competition.type !== 'tournament'"
        />
      </template>

      <div class="ge-footer">
        <!-- Tracken nur per Tipp, Enter im Formular soll die Seite nicht verlassen -->
        <button
          :type="isTracking ? 'button' : 'submit'"
          class="bp-btn bp-btn--primary bp-btn--wide ge-save"
          :disabled="!!submitBlocker || isBusy"
          @click="isTracking && track()"
        >
          <i v-if="isBusy" class="pi pi-spin pi-spinner" />
          <KnechtIcon v-else-if="isTracking" name="hit" />{{ submitLabel }}
        </button>
        <slot name="footer" />
      </div>
    </form>
  </BottomSheet>
</template>

<style scoped>
.ge-top {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 12px;
}
.GameEntrySheet {
  --avatar-size: 32px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.ge-side {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--bp-border);
  border-radius: 16px;
  background: var(--bp-surface);
  transition:
    border-color 0.2s ease,
    background 0.2s ease,
    box-shadow 0.2s ease;
}
.ge-side--winner {
  border-color: var(--main-color);
  background: var(--bp-primary-faint);
  box-shadow: 0 0 0 1px var(--main-color);
}
.ge-side-header {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 28px;
}
.ge-side-label {
  flex: 1;
  margin: 0;
}
.ge-team-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  font-weight: 700;
  color: var(--bp-text-strong);
}
.ge-win-badge {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--main-color);
  color: white;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.ge-side-score {
  min-width: 24px;
  text-align: right;
  font-size: 20px;
  font-weight: 800;
  color: var(--bp-text-strong);
}
.ge-side-score--empty {
  color: var(--bp-text-faint);
}
.ge-player {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ge-player + .ge-player {
  padding-top: 10px;
  border-top: 1px dashed var(--bp-border);
}
.ge-player-line {
  display: flex;
  align-items: flex-start;
  gap: 6px;
}
.ge-player-input {
  flex: 1;
}
.ge-score-row {
  display: flex;
  gap: 4px;
}
.ge-score-picker {
  flex: 1;
  min-width: 0;
}
.ge-half {
  flex: none;
  width: 36px;
  height: 44px;
  padding: 0;
  border: 1px solid var(--bp-border);
  border-radius: 8px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font-size: 14px;
  font-weight: 700;
}
.ge-half:disabled {
  color: var(--bp-text-faint);
}
.ge-half--on {
  border-color: var(--bp-inverse-bg);
  background: var(--bp-inverse-bg);
  color: var(--bp-inverse-text);
}
.ge-add-player {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 38px;
  border: 1px dashed var(--bp-border-strong);
  border-radius: 10px;
  background: none;
  color: var(--bp-text);
  font-size: 13px;
  font-weight: 700;
}
.ge-add-player .pi {
  font-size: 11px;
}
/* Bleibt beim Scrollen im Sheet erreichbar */
.ge-footer {
  position: sticky;
  z-index: 1;
  bottom: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: var(--bp-surface);
}
/* Deckend: Darunter laeuft beim Scrollen der Inhalt durch */
.ge-save:disabled {
  border-color: transparent;
  background: color-mix(in srgb, var(--main-color) 50%, var(--bp-surface));
  opacity: 1;
}
</style>

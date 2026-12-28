<template>
  <div class="KnechtGameOver">
    <div class="kn-over-scroll">
      <!-- Kopf: Sieger und Ergebnis -->
      <div
        class="kn-over-head"
        :style="{ '--kn-team-color': getTeamColor(match, winner) }"
      >
        <div class="kn-over-trophy">🏆</div>
        <div class="kn-over-winner">
          {{ getTeamName(match, winner) }}
          {{
            !match.sides[winner].team && match.sides[winner].players.length > 1
              ? "gewinnen"
              : "gewinnt"
          }}!
        </div>
        <div class="kn-over-score">
          <span :style="{ color: getTeamColor(match, 0) }">{{
            formatPoints(teamPoints[0])
          }}</span>
          <span class="kn-over-colon">:</span>
          <span :style="{ color: getTeamColor(match, 1) }">{{
            formatPoints(teamPoints[1])
          }}</span>
        </div>
        <div class="kn-over-teams">
          {{ getTeamName(match, 0) }} gegen {{ getTeamName(match, 1) }}
        </div>
        <div class="kn-over-reason">
          {{ reasonText }}<template v-if="duration"> · {{ duration }}</template>
        </div>
      </div>

      <!-- Der letzte Ball kann noch gefangen worden sein: dann geht das Spiel mit dem Trickshot weiter -->
      <KnechtCatch
        v-if="catchTeam !== null && step === 'awards' && !lockedText"
        class="kn-over-catch"
        :game="game"
        :team="catchTeam"
        @catch="$emit('catch', $event)"
      />
      <button type="button" class="kn-over-share" @click="isStoryOpen = true">
        <i class="pi pi-share-alt" /> Story-Overlay teilen
      </button>

      <!-- Schritt 1: Titel (je Spieler einer, nicht die Auszeichnungen im Profil) -->
      <template v-if="step === 'awards'">
        <div class="kn-over-section-title">Titel</div>
        <!-- Jeder Spieler, der geworfen hat, bekommt einen Titel (das Auffaelligste aus seinem Spiel) -->
        <div class="kn-awards">
          <div v-if="!awardEntries.length" class="kn-award-none">
            Diesmal keine Titel, nächstes Spiel!
          </div>
          <div
            v-for="{ award, index } in awardEntries"
            :key="index"
            class="kn-award"
            :style="{
              '--kn-team-color': getTeamColor(match, stats[index]!.side),
            }"
          >
            <span class="kn-award-icon">{{ award.icon }}</span>
            <span class="kn-award-text">
              <span class="kn-award-title">{{ award.title }}</span>
              <span class="kn-award-player">{{ stats[index]!.name }}</span>
              <span class="kn-award-detail">{{ award.detail }}</span>
            </span>
          </div>
        </div>
      </template>

      <!-- Schritt 2: Zusammenfassung, Verlauf bearbeiten, Schiedsrichter -->
      <template v-else>
        <!-- Schiedsrichter zuerst: wird sonst unter dem langen Spielverlauf leicht uebersehen -->
        <template v-if="hasReferee">
          <label class="kn-over-section-title" for="kn-referee"
            >Schiedsrichter</label
          >
          <input
            id="kn-referee"
            v-model="referee"
            class="kn-referee"
            type="text"
            maxlength="40"
            placeholder="Name (optional)"
            autocomplete="off"
          />
        </template>

        <template v-if="throwTimes.length">
          <div class="kn-over-section-title">
            Haltezeit
            <span class="kn-over-section-hint"
              >Ball in der Hand bis zum Wurf</span
            >
          </div>
          <div class="kn-over-times">
            <div
              v-for="entry in throwTimes"
              :key="`${entry.side}-${entry.position}`"
              class="kn-over-time"
              :style="{ '--kn-team-color': getTeamColor(match, entry.side) }"
            >
              <span>{{ entry.name }}</span>
              <span class="kn-over-time-value">
                <strong>{{
                  entry.average === null
                    ? "–"
                    : `Ø ${formatSeconds(entry.average)}`
                }}</strong>
                <small
                  >{{ entry.count }} gemessen<template v-if="entry.estimated">
                    · {{ entry.estimated }} geschätzt</template
                  ></small
                >
              </span>
            </div>
          </div>
        </template>

        <div class="kn-over-section-title">Punktestand</div>
        <KnechtScoreboard :match="match" :state="game.state.value" />

        <div class="kn-over-section-title">
          Spielverlauf
          <span class="kn-over-section-hint">Antippen zum Korrigieren</span>
        </div>
        <KnechtTimeline
          :match="match"
          :state="game.state.value"
          editable
          @edit="editTurn = $event"
        />
      </template>
    </div>

    <div class="kn-over-footer">
      <template v-if="step === 'awards'">
        <!-- Mehrere Handys: nur den eigenen letzten Eintrag zuruecknehmen -->
        <button
          type="button"
          class="kn-over-button kn-over-button-secondary"
          :disabled="!undoAllowed"
          title="Letzten Wurf rückgängig machen"
          @click="game.undo()"
        >
          <i class="pi pi-undo"></i>
        </button>
        <button
          type="button"
          class="kn-over-button kn-over-button-primary"
          @click="step = 'summary'"
        >
          Weiter zur Zusammenfassung
        </button>
      </template>
      <template v-else>
        <button
          type="button"
          class="kn-over-button kn-over-button-secondary kn-over-button-rematch"
          :disabled="saving || !!lockedText"
          aria-label="Speichern und Revanche"
          title="Spiel speichern und mit denselben Teams nochmal spielen"
          @click="submit(true)"
        >
          <i class="pi pi-replay"></i> Revanche
        </button>
        <button
          type="button"
          class="kn-over-button kn-over-button-primary"
          :disabled="saving || !!lockedText"
          @click="submit(false)"
        >
          <i v-if="saving || lockedText" class="pi pi-spin pi-spinner"></i>
          <span v-if="lockedText">{{ lockedText }}</span>
          <span v-else-if="!saving">{{ saveLabel }}</span>
        </button>
      </template>
    </div>

    <KnechtSheet
      v-model:visible="isStoryOpen"
      title="Story-Overlay"
      subtitle="Durchwischen, dann teilen oder speichern"
    >
      <MatchStory v-if="isStoryOpen" :game="storyGame" />
    </KnechtSheet>
    <KnechtSheet
      :visible="editTurn !== null"
      title="Eintrag korrigieren"
      subtitle="Spätere Würfe werden wenn nötig angepasst"
      @update:visible="editTurn = null"
    >
      <KnechtTurnEditor
        v-if="editTurn !== null"
        :game="game"
        :turn-index="editTurn"
        @done="editTurn = null"
      />
    </KnechtSheet>
  </div>
</template>

<script setup lang="ts">
import {
  getAwards,
  getGameEvents,
  getTeamPoints,
  getThrowTimes,
  type TeamIndex,
} from "@bipo/shared";

const props = withDefaults(
  defineProps<{
    game: KnechtGame;
    hasReferee: boolean;
    undoAllowed?: boolean; // mehrere Handys: letzter Eintrag stammt von diesem Handy
    lockedText?: string; // anderes Handy traegt gerade ein
    save: (referee: string | null, isRematch: boolean) => Promise<unknown>;
    catchTeam?: TeamIndex | null; // letzter Ball war ein Nullwurf dieses Teams: "Ball zurueck?"
  }>(),
  { undoAllowed: true, catchTeam: null },
);
defineEmits<{ catch: [player: number] }>();

const match = props.game.match;
const step = ref<"awards" | "summary">("awards");
const editTurn = ref<number | null>(null);
const referee = ref("");
const isStoryOpen = ref(false);
const storyGame = computed(() => toThrowGame(match, props.game.state.value));
const saving = ref(false);

const state = computed(() => props.game.state.value);
const winner = computed(() => state.value.winnerTeamIndex ?? 0);
const teamPoints = computed(() => getTeamPoints(state.value));
const stats = computed(() => getKnechtStats(match, state.value));
const awardEntries = computed(() =>
  getAwards(stats.value).flatMap((award, index) =>
    award ? [{ award, index }] : [],
  ),
);
const duration = computed(() => {
  const lastTime = state.value.turns.at(-1)?.time;
  return match.startedAt && lastTime
    ? `${formatGameClock((lastTime - match.startedAt) / 1000)} min`
    : "";
});
// Nur gemessene Zeiten (Spieler angetippt) zaehlen in den Schnitt
const formatSeconds = (seconds: number) =>
  `${seconds.toLocaleString("de-DE", { maximumFractionDigits: 1 })} s`;
const throwTimes = computed(() => {
  const getTime = getThrowTimes(getGameEvents(state.value));
  const times = stats.value
    .map(({ side, position, name }) => ({
      side,
      position,
      name,
      ...getTime(side, position),
    }))
    .filter(({ count, estimated }) => count || estimated);
  return times.some(({ count }) => count) ? times : [];
});

const SAVE_LABELS = [
  "Ab in die Tabelle!",
  "Spiel eintragen, Prost!",
  "Für die Ewigkeit speichern",
  "Ergebnis ins Buch der Legenden",
];
const saveLabel = SAVE_LABELS[(match.startedAt ?? 0) % SAVE_LABELS.length];

const reasonText = computed(() => {
  const overtime = state.value.overtimeCount
    ? ` (nach ${state.value.overtimeCount}. Verlängerung)`
    : "";
  switch (state.value.endReason) {
    case "doubleLastCup":
      return `Zwei Bälle im letzten Becher: Sofortsieg${overtime}`;
    case "nachwurfDouble":
      return `Im Nachwurf mit zwei Bällen im letzten Becher gewonnen${overtime}`;
    case "deathcup":
      return `💀 Deathcup: Sofortsieg${overtime}`;
    default:
      return state.value.markers.some((marker) => marker.kind === "nachwurf")
        ? `Alle Becher getroffen, Nachwurf verfehlt${overtime}`
        : `Alle Becher getroffen${overtime}`;
  }
});

const submit = async (isRematch: boolean) => {
  if (saving.value) return;
  saving.value = true;
  await props.save(
    (props.hasReferee && referee.value.trim()) || null,
    isRematch,
  );
  saving.value = false;
};
</script>

<style scoped>
.kn-over-catch {
  margin: 8px 0;
}
.KnechtGameOver {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  flex-direction: column;
  background: var(--page-gray);
}
.kn-over-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 16px 16px 24px;
}

.kn-over-head {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 20px 16px;
  border: 1px solid var(--bp-border);
  border-top: 5px solid var(--kn-team-color);
  border-radius: 20px;
  background: var(--bp-surface);
  text-align: center;
}
.kn-over-trophy {
  font-size: 40px;
  line-height: 1.1;
}
.kn-over-winner {
  font-size: 26px;
  font-weight: 800;
  color: var(--main-color);
  line-height: 1.2;
}
.kn-over-score {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-top: 6px;
  font-size: 44px;
  font-weight: 800;
  line-height: 1;
}
.kn-over-colon {
  color: var(--bp-text-faint);
}
.kn-over-teams {
  font-size: 14px;
  font-weight: 600;
  color: var(--bp-text);
}
.kn-over-reason {
  font-size: 13px;
  color: var(--bp-text-muted);
}

.kn-over-share {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 46px;
  margin-top: 12px;
  border: 1.5px solid var(--bp-border);
  border-radius: 12px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}
.kn-over-section-title {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin: 20px 4px 10px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--bp-text-secondary);
}
.kn-over-section-hint {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0;
  text-transform: none;
  color: var(--bp-text-subtle);
}

.kn-awards {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.kn-award-none {
  padding: 14px;
  border-radius: 16px;
  background: var(--bp-fill-soft);
  color: var(--bp-text-muted);
  font-size: 14px;
  text-align: center;
}
.kn-award {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px;
  border: 1px solid var(--bp-border);
  border-left: 5px solid var(--kn-team-color);
  border-radius: 16px;
  background: var(--bp-surface);
  animation: kn-award-in 0.4s ease both;
}
.kn-award:nth-child(2) {
  animation-delay: 0.1s;
}
.kn-award:nth-child(3) {
  animation-delay: 0.2s;
}
.kn-award:nth-child(4) {
  animation-delay: 0.3s;
}
.kn-award-icon {
  font-size: 34px;
}
.kn-award-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.kn-award-title {
  font-size: 17px;
  font-weight: 800;
  color: var(--bp-text-strong);
}
.kn-award-player {
  font-size: 13px;
  font-weight: 700;
  color: var(--kn-team-color);
}
.kn-award-detail {
  font-size: 13px;
  color: var(--bp-text-muted);
}
@keyframes kn-award-in {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.kn-over-times {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.kn-over-time {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 10px;
  border-left: 3px solid var(--kn-team-color);
  border-radius: 10px;
  background: var(--bp-surface);
  font-size: 13px;
}
.kn-over-time-value {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  white-space: nowrap;
}
.kn-over-time-value small {
  font-size: 10px;
  color: var(--bp-text-muted);
}
.kn-referee {
  width: 100%;
  height: 48px;
  padding: 0 14px;
  border: 1px solid var(--bp-border-strong);
  border-radius: 12px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font: inherit;
  font-size: 16px;
  outline: none;
}
.kn-referee:focus {
  border-color: var(--main-color);
}
.kn-over-dev {
  margin-top: 16px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--bp-gold-weak);
  color: var(--bp-gold);
  font-size: 13px;
}

.kn-over-footer {
  display: flex;
  gap: 8px;
  padding: 12px 16px calc(12px + env(safe-area-inset-bottom));
  border-top: 1px solid var(--bp-border);
  background: var(--bp-surface);
}
.kn-over-guest {
  flex: 1;
  align-self: center;
  font-size: 14px;
  font-weight: 600;
  text-align: center;
  color: var(--bp-text-muted);
}
.kn-over-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 52px;
  border: none;
  border-radius: 14px;
  font: inherit;
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;
}
.kn-over-button-primary {
  flex: 1;
  background: var(--main-color);
  color: white;
}
.kn-over-button-secondary {
  width: 52px;
  min-width: 52px;
  border: 1px solid var(--bp-border);
  background: var(--bp-surface);
  color: var(--bp-text);
}
.kn-over-button-rematch {
  width: auto;
  padding: 0 14px;
}
.kn-over-button:disabled {
  opacity: 0.6;
  cursor: default;
}
</style>

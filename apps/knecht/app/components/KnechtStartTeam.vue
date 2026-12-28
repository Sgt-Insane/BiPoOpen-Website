<template>
  <div class="KnechtStartTeam">
    <!-- Schritt 1: Becherfarben wie auf dem echten Tisch -->
    <template v-if="step === 'colors'">
      <div class="kn-start-title">Welche Becher hat wer?</div>
      <div class="kn-start-subtitle">
        Tippe auf „Farben tauschen“, bis es zu euren Bechern passt.
      </div>
      <div class="kn-colors">
        <div
          v-for="teamIndex in [0, 1] as const"
          :key="teamIndex"
          class="kn-color-card"
          :style="{ '--kn-team-color': getTeamColor(match, teamIndex) }"
        >
          <span class="kn-color-cups" aria-hidden="true"><span></span></span>
          <span v-fit-text class="kn-color-team">{{
            getTeamName(match, teamIndex)
          }}</span>
          <span class="kn-color-name">{{ colorName(teamIndex) }}</span>
        </div>
      </div>
      <button type="button" class="kn-start-rps" @click="swapCupColors(match)">
        ⇄ Farben tauschen
      </button>
      <div class="kn-start-footer">
        <button
          type="button"
          class="kn-start-button kn-start-button-cancel"
          @click="$emit('cancel')"
        >
          Abbrechen
        </button>
        <button
          type="button"
          class="kn-start-button kn-start-button-start"
          @click="step = 'start'"
        >
          Passt, weiter
        </button>
      </div>
    </template>

    <template v-else>
      <div class="kn-start-title">
        {{ rps.playing ? "Schnick-Schnack-Schnuck!" : "Wer fängt an?" }}
      </div>

      <!-- Schnick-Schnack-Schnuck -->
      <div v-if="rps.playing" class="kn-rps">
        <div class="kn-rps-status">{{ rps.status }}</div>
        <div class="kn-rps-hands">
          <div
            v-for="teamIndex in [0, 1] as const"
            :key="teamIndex"
            class="kn-rps-team"
            :style="{ '--kn-team-color': getTeamColor(match, teamIndex) }"
          >
            <span v-fit-text class="kn-rps-name">{{
              getTeamName(match, teamIndex)
            }}</span>
            <span
              class="kn-rps-hand"
              :class="{
                'kn-rps-hand--shaking': rps.shaking,
                'kn-rps-hand--winner': rps.winner === teamIndex,
              }"
            >
              {{ rps.hands[teamIndex] }}
            </span>
          </div>
        </div>
        <div v-if="rps.winner !== null" class="kn-rps-result">
          🏆 {{ getTeamName(match, rps.winner) }} beginnt!
        </div>
      </div>

      <!-- Team waehlen -->
      <template v-else>
        <button
          v-for="teamIndex in [0, 1] as const"
          :key="teamIndex"
          type="button"
          class="kn-start-option"
          :class="{ 'kn-start-option--active': selected === teamIndex }"
          :aria-pressed="selected === teamIndex"
          :style="{ '--kn-team-color': getTeamColor(match, teamIndex) }"
          @click="selected = teamIndex"
        >
          <PlayerAvatar
            :name="getTeamName(match, teamIndex)"
            v-bind="getTeamImage(match, teamIndex)"
            class="kn-start-avatar"
          />
          <span class="kn-start-text">
            <span class="kn-start-team">{{
              getTeamName(match, teamIndex)
            }}</span>
            <span
              v-if="
                getPlayerNames(match, teamIndex) !==
                getTeamName(match, teamIndex)
              "
              v-fit-text
              class="kn-start-players"
              >{{ getPlayerNames(match, teamIndex) }}</span
            >
          </span>
          <span class="kn-start-check"
            ><i v-if="selected === teamIndex" class="pi pi-check"></i
          ></span>
        </button>

        <button type="button" class="kn-start-rps" @click="playRps">
          ✊ Schnick-Schnack-Schnuck (Zufall) ✌️
        </button>
      </template>

      <div v-if="!rps.playing" class="kn-start-hint">
        📱 Seite falsch? Einfach das Handy auf dem Tisch umdrehen.
      </div>

      <div class="kn-start-footer">
        <button
          type="button"
          class="kn-start-button kn-start-button-cancel"
          @click="
            rps.playing
              ? stopRps()
              : skipColors
                ? $emit('cancel')
                : (step = 'colors')
          "
        >
          Zurück
        </button>
        <button
          type="button"
          class="kn-start-button kn-start-button-start"
          :disabled="rps.playing"
          @click="$emit('start', selected)"
        >
          {{ confirmLabel }}
        </button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { TeamIndex } from "@bipo/shared";

// current: wer gerade anfaengt (nachtraeglich aendern)
// skipColors: Farben stehen schon fest (z.B. in der Anstoss-Lobby gewaehlt)
const props = withDefaults(
  defineProps<{
    match: KnechtMatch;
    skipColors?: boolean;
    current?: TeamIndex;
    confirmLabel?: string;
  }>(),
  { current: 0, confirmLabel: "Spiel starten" },
);
const emit = defineEmits<{ start: [teamIndex: TeamIndex]; cancel: [] }>();

const selected = ref<TeamIndex>(props.current);
const step = ref<"colors" | "start">(props.skipColors ? "start" : "colors");
const colorName = (teamIndex: TeamIndex) =>
  getTeamColor(props.match, teamIndex) === getSideColor([], 0)
    ? "Rote Becher"
    : "Blaue Becher";

// ─── Schnick-Schnack-Schnuck ───
const rps = reactive({
  playing: false,
  shaking: false,
  status: "",
  hands: ["✊", "✊"],
  winner: null as TeamIndex | null,
});
const timers: ReturnType<typeof setTimeout>[] = [];
const later = (callback: () => void, delay: number) =>
  timers.push(setTimeout(callback, delay));

const stopRps = () => {
  timers.splice(0).forEach(clearTimeout);
  Object.assign(rps, { playing: false, shaking: false, winner: null });
};

const playRound = ([round, ...rest]: RpsRound[]) => {
  if (!round) return;
  Object.assign(rps, {
    shaking: true,
    hands: ["✊", "✊"],
    winner: null,
    status: "Schnick …",
  });
  later(() => {
    rps.status = "Schnack …";
  }, 500);
  later(() => {
    rps.status = "SCHNUCK!";
  }, 1000);
  later(() => {
    const { hands, winner } = round;
    rps.shaking = false;
    rps.hands = hands.map((hand) => RPS_HANDS[hand]!);
    if (winner === null) {
      rps.status = "Unentschieden! Nochmal …";
      later(() => playRound(rest), 1000);
      return;
    }
    rps.winner = winner;
    selected.value = winner;
    rps.status = "Entscheidung gefallen!";
    later(() => emit("start", winner), 1500);
  }, 1400);
};

const playRps = () => {
  rps.playing = true;
  playRound(playSeededRps(String(Math.random())));
};

onBeforeUnmount(stopRps);
</script>

<style scoped>
.KnechtStartTeam {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: min(420px, 100%);
  padding: 20px 16px 16px;
  border-radius: 20px;
  background: var(--bp-surface);
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.18);
}
.kn-start-title {
  margin-bottom: 4px;
  font-size: 22px;
  font-weight: 700;
  color: var(--bp-text-strong);
}
.kn-start-subtitle {
  margin-top: -6px;
  font-size: 13px;
  color: var(--bp-text-muted);
}
.kn-start-hint {
  padding: 8px 10px;
  border-radius: 12px;
  background: var(--bp-fill-soft);
  font-size: 12px;
  color: var(--bp-text-muted);
  text-align: center;
}
.kn-colors {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.kn-color-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 14px 8px 12px;
  border: 2px solid var(--kn-team-color);
  border-radius: 16px;
  background: color-mix(in srgb, var(--kn-team-color) 8%, var(--bp-surface));
  transition:
    border-color 0.3s ease,
    background 0.3s ease;
}
.kn-color-cups {
  display: flex;
  gap: 4px;
}
.kn-color-cups span {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--kn-team-color) 22%, var(--bp-surface));
  box-shadow: inset 0 0 0 5px var(--kn-team-color);
  transition:
    box-shadow 0.3s ease,
    background 0.3s ease;
}
.kn-color-team {
  max-width: 100%;
  overflow: hidden;
  white-space: nowrap;
  font-size: 15px;
  font-weight: 800;
  color: var(--bp-text-strong);
}
.kn-color-name {
  font-size: 12px;
  font-weight: 700;
  color: var(--kn-team-color);
}
.kn-start-option {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border: 1.5px solid var(--bp-border);
  border-radius: 16px;
  background: var(--bp-surface);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    background 0.2s ease;
}
.kn-start-option--active {
  border-color: var(--kn-team-color);
  background: color-mix(in srgb, var(--kn-team-color) 8%, var(--bp-surface));
  box-shadow: 0 0 0 1px var(--kn-team-color);
}
.kn-start-avatar {
  --avatar-size: 40px;
}
.kn-start-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.kn-start-team {
  font-size: 15px;
  font-weight: 700;
  color: var(--bp-text-strong);
}
.kn-start-players {
  overflow: hidden;
  white-space: nowrap;
  font-size: 13px;
  color: var(--bp-text-muted);
}
.kn-start-check {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: 2px solid var(--bp-border-strong);
  border-radius: 50%;
  color: white;
  font-size: 11px;
}
.kn-start-option--active .kn-start-check {
  border-color: var(--kn-team-color);
  background: var(--kn-team-color);
}
.kn-start-rps {
  height: 44px;
  border: 1px dashed var(--bp-border-strong);
  border-radius: 12px;
  background: transparent;
  color: var(--bp-text);
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

/* ─── Schnick-Schnack-Schnuck ─── */
.kn-rps {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 8px 0;
}
.kn-rps-status {
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--bp-text-subtle);
}
.kn-rps-hands {
  display: flex;
  justify-content: space-around;
  width: 100%;
}
.kn-rps-team {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  max-width: 45%;
}
.kn-rps-name {
  overflow: hidden;
  max-width: 100%;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 800;
  text-transform: uppercase;
  color: var(--kn-team-color);
}
.kn-rps-hand {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 76px;
  height: 76px;
  border: 2px solid var(--kn-team-color);
  border-radius: 18px;
  background: color-mix(in srgb, var(--kn-team-color) 8%, var(--bp-surface));
  font-size: 38px;
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease;
}
.kn-rps-hand--shaking {
  animation: kn-shake 0.5s ease-in-out infinite;
}
.kn-rps-hand--winner {
  transform: scale(1.1);
  box-shadow: 0 0 0 4px var(--kn-team-color);
}
.kn-rps-result {
  font-size: 16px;
  font-weight: 800;
  color: var(--bp-text-strong);
}
@keyframes kn-shake {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-10px);
  }
}

.kn-start-footer {
  display: flex;
  gap: 8px;
  margin-top: 6px;
}
.kn-start-button {
  flex: 1;
  height: 52px;
  border: none;
  border-radius: 14px;
  font: inherit;
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;
}
.kn-start-button-cancel {
  border: 1px solid var(--bp-border);
  background: var(--bp-surface);
  color: var(--bp-text);
}
.kn-start-button-start {
  background: var(--main-color);
  color: white;
}
.kn-start-button-start:disabled {
  background: var(--bp-fill-strong);
  cursor: default;
}
</style>

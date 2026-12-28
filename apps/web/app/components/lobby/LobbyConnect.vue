<script setup lang="ts">
import type { LiveGame } from "@bipo/shared";

// Zusammenfinden: Handys aneinanderstossen oder PIN eingeben
export type BumpState = "idle" | "searching" | "none";
const props = defineProps<{
  state: BumpState;
  sensor: BumpSensor;
  bumpedAt: number;
  sway: number;
  direction: 1 | -1;
  isBusy: boolean;
}>();
const emit = defineEmits<{
  activate: [];
  bump: [];
  create: [];
  join: [code: string];
}>();

const SLOSH_MS = 1100;
const { name, player } = useProfile();

// 4 Ziffern: Lobby. 5 Zeichen: Spiel, das schon laeuft
const code = ref("");
const isCode = computed(() => /^(\d{4}|[A-Z0-9]{5})$/.test(code.value));
const clean = (event: Event) => {
  const input = event.target as HTMLInputElement;
  input.value = code.value = input.value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 5);
};

const side = useState<LiveGame["devices"][number]["side"]>("lobby-cup", () =>
  Math.random() < 0.5 ? 0 : 1,
);
const isSloshing = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;
const slosh = () => {
  if (isSloshing.value) return;
  isSloshing.value = true;
  timer = setTimeout(() => {
    isSloshing.value = false;
  }, SLOSH_MS);
};
watch(() => props.bumpedAt, slosh);
watch(
  () => props.state,
  (state) => {
    if (state === "searching") slosh();
  },
);
onBeforeUnmount(() => clearTimeout(timer));

const text = computed(() => {
  if (props.state === "searching") return "Gleich geht’s los.";
  if (props.state === "none")
    return "Niemand gefunden, stoßt einfach nochmal an.";
  if (props.sensor === "none")
    return "Hier gibt es keinen Bewegungssensor. Zählt auf 3 und tippt beide gleichzeitig.";
  return "Wie mit dem Bier: Handys kurz aneinanderstoßen.";
});
</script>

<template>
  <div class="LobbyConnect">
    <section
      class="bump bp-card"
      :class="{ 'is-searching': state === 'searching' }"
    >
      <div v-if="sensor === 'waiting'" class="phones" aria-hidden="true">
        <span class="phone"
          ><PlayerAvatar :name="name ?? ''" :image-id="player?.imageId"
        /></span>
        <span class="spark">✦</span>
        <span class="phone phone--right"><i class="pi pi-user" /></span>
      </div>
      <LobbyCup
        v-else
        class="cup"
        :side="side ?? 0"
        :is-sloshing="isSloshing"
        :sway="isSloshing ? 0 : sway"
        :direction="direction"
      />
      <h2>{{ state === "searching" ? "Suche Gegenüber …" : "Anstoßen 🍻" }}</h2>
      <p aria-live="polite">{{ text }}</p>
      <span
        v-if="sensor === 'active'"
        class="ready"
        :class="{ 'is-hit': state === 'searching' }"
        >{{
          state === "searching" ? "Angestoßen!" : "Bereit, jetzt anstoßen"
        }}</span
      >
      <button
        v-else-if="sensor === 'waiting'"
        type="button"
        class="bp-btn bp-btn--primary"
        @click="emit('activate')"
      >
        Anstoßen aktivieren
      </button>
      <button
        v-else-if="sensor === 'none'"
        type="button"
        class="tap"
        :disabled="state === 'searching'"
        @click="emit('bump')"
      >
        Gleichzeitig tippen
      </button>
    </section>

    <span class="divider">oder mit PIN</span>
    <form class="code" @submit.prevent="isCode && emit('join', code)">
      <input
        :value="code"
        class="bp-input"
        autocapitalize="characters"
        autocomplete="off"
        placeholder="PIN"
        aria-label="PIN"
        @input="clean"
      />
      <button
        type="submit"
        class="bp-btn bp-btn--primary"
        :disabled="!isCode || isBusy"
      >
        Beitreten
      </button>
    </form>
    <button
      type="button"
      class="bp-btn bp-btn--wide"
      :disabled="isBusy"
      @click="emit('create')"
    >
      <i class="pi pi-plus" />Neue Lobby mit PIN eröffnen
    </button>
  </div>
</template>

<style scoped>
.LobbyConnect {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.bump {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  overflow: visible;
  padding: 26px 18px 20px;
  color: var(--bp-text-secondary);
  font-size: 14px;
  text-align: center;
}
.bump h2 {
  color: var(--bp-text-strong);
  font-size: 20px;
  font-weight: 900;
}
.bump p {
  max-width: 340px;
  margin: 0 0 6px;
}
.cup {
  width: 170px;
  height: 204px;
  margin: 4px 0 8px;
}
.is-searching .cup {
  animation: wait 0.8s ease-in-out infinite;
}
@keyframes wait {
  50% {
    transform: translateY(-4px);
  }
}

.phones {
  --avatar-size: 32px;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 110px;
}
.phone {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 50px;
  height: 88px;
  border: 4px solid var(--bp-text-strong);
  border-radius: 12px;
  background: var(--bp-fill-soft);
  animation: bump-left 1.6s ease-in-out infinite;
}
.phone--right {
  animation-name: bump-right;
}
.spark {
  color: var(--main-color);
  font-size: 20px;
  opacity: 0;
  animation: spark 1.6s ease-in-out infinite;
}
@keyframes bump-left {
  0%,
  100% {
    transform: translateX(-14px) rotate(-10deg);
  }
  45%,
  55% {
    transform: translateX(10px);
  }
}
@keyframes bump-right {
  0%,
  100% {
    transform: translateX(14px) rotate(10deg);
  }
  45%,
  55% {
    transform: translateX(-10px);
  }
}
@keyframes spark {
  45%,
  55% {
    opacity: 1;
    transform: scale(1.4);
  }
}
@media (prefers-reduced-motion: reduce) {
  .phone,
  .spark,
  .cup {
    animation: none !important;
  }
}

.ready {
  padding: 6px 14px;
  border-radius: 999px;
  background: var(--bp-success-weak);
  color: var(--bp-success-strong);
  font-size: 13px;
  font-weight: 700;
}
.is-hit {
  background: var(--main-color);
  color: white;
}
.tap {
  width: 100%;
  padding: 18px;
  border: 2px dashed var(--main-color);
  border-radius: 18px;
  background: var(--bp-primary-faint);
  color: var(--main-color);
  font-size: 17px;
  font-weight: 900;
}
.tap:active {
  transform: scale(0.98);
}
.tap:disabled {
  opacity: 0.6;
}
.divider {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--bp-text-muted);
  font-size: 13px;
  font-weight: 700;
}
.divider::before,
.divider::after {
  content: "";
  flex: 1;
  height: 1px;
  background: var(--bp-border-strong);
}
.code {
  display: flex;
  gap: 10px;
}
.code input {
  flex: 1;
  min-width: 0;
  height: 52px;
  font-size: 24px;
  font-weight: 800;
  letter-spacing: 0.3em;
  text-align: center;
}
</style>

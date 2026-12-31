<script setup lang="ts">
import type { Player, PushCategory } from "@bipo/shared";

// In der Vorlage haelt der Linter das | in einem Typ fuer einen alten Vue-Filter
type FollowMode = "all" | "followed";

const props = defineProps<{ highlighted?: PushCategory }>();
const {
  preferences,
  followedPlayers,
  usesFollowed,
  isFollowing,
  setPreferences,
  follow,
  unfollow,
  followOnly,
  sendTest,
  deactivate,
} = usePush();
const { isBusy, run } = useAction();

const CATEGORIES: {
  key: PushCategory;
  title: string;
  text: string;
  icon: string;
  background: string;
  color: string;
}[] = [
  {
    key: "openGames",
    title: "Offene Spiele",
    text: "Wenn jemand ein offenes Spiel einträgt",
    icon: "pi-arrow-up-right",
    background: "var(--bp-fill)",
    color: "var(--bp-text)",
  },
  {
    key: "leagueGames",
    title: "BiPo League und Cup",
    text: "Neue Liga- und Cup-Spiele",
    icon: "pi-trophy",
    background: "var(--secondary-color-weak)",
    color: "var(--bp-secondary-text)",
  },
  {
    key: "tournamentResults",
    title: "Turnier-Ergebnisse",
    text: "Gruppen- und K.o.-Phase",
    icon: "pi-sitemap",
    background: "var(--bp-primary-weak)",
    color: "var(--main-color)",
  },
  {
    key: "liveGames",
    title: "Spiel ist live",
    text: "Sobald in einem Live-Spiel der erste Wurf fällt",
    icon: "pi-play-circle",
    background: "var(--bp-primary-weak)",
    color: "var(--main-color)",
  },
  {
    key: "livestreams",
    title: "Livestream",
    text: "Wenn jemand ein Spiel filmt und live überträgt",
    icon: "pi-video",
    background: "var(--bp-primary-weak)",
    color: "var(--main-color)",
  },
  {
    key: "highlights",
    title: "Highlights",
    text: "Wenn das Video zu einem gestreamten Spiel fertig ist, auch bei deinen eigenen Spielen",
    icon: "pi-bolt",
    background: "var(--bp-primary-weak)",
    color: "var(--main-color)",
  },
  {
    key: "appUpdates",
    title: "Neuigkeiten",
    text: "Neue Funktionen und dein BiPo Wrapped",
    icon: "pi-sparkles",
    background: "var(--bp-gold-weak)",
    color: "var(--bp-gold)",
  },
];
const MODES: { value: "all" | "followed"; label: string }[] = [
  { value: "all", label: "Alle Spiele" },
  { value: "followed", label: "Nur gefolgte Spieler" },
];

// Die Anleitung hilft nur am Handy
const isMobile = ref(false);
onMounted(() => {
  isMobile.value = isIos() || /android/i.test(navigator.userAgent);
});
const isGuideOpen = ref(false);
const test = () => run(sendTest, "Test gesendet, er sollte gleich erscheinen");

// ─── Spieler suchen ───
const { data: players } = usePlayers();
const query = ref("");
const results = computed(() =>
  query.value.trim()
    ? rankPlayers(players.value, query.value)
        .filter((player) => !isFollowing(player))
        .slice(0, 6)
    : [],
);
const add = ({ id, name, slug, imageId }: Player) => {
  query.value = "";
  return follow({ id, name, slug, imageId });
};
</script>

<template>
  <div class="PushSettings">
    <div class="active">
      <span class="icon"><BellIcon is-filled /></span>
      <div><b>Aktiv auf diesem Gerät</b>Einstellungen gelten nur hier</div>
      <button type="button" :disabled="isBusy" @click="test">
        Test senden
      </button>
    </div>
    <button
      v-if="isMobile"
      type="button"
      class="bp-card row guide"
      @click="isGuideOpen = true"
    >
      <span class="icon"><i class="pi pi-mobile" /></span>
      <span class="text"
        ><b>Als Pop-up anzeigen</b>Erscheinen sie nur als Symbol oben? So
        stellst du es um.</span
      >
      <i class="pi pi-angle-right" />
    </button>
    <LazyPushPopupGuide
      v-if="isMobile"
      v-model:visible="isGuideOpen"
      @test="test"
    />

    <h2 class="bp-section-title">Was möchtest du erfahren?</h2>
    <div class="bp-card">
      <div
        v-for="{ key, title, text, icon, background, color } in CATEGORIES"
        :key="key"
        class="category"
        :class="{ 'is-highlighted': key === props.highlighted }"
      >
        <div class="row">
          <span class="icon" :style="{ background, color }"
            ><i class="pi" :class="icon"
          /></span>
          <span class="text"
            ><b>{{ title }}</b
            >{{ text }}</span
          >
          <button
            type="button"
            role="switch"
            :aria-checked="preferences[key] !== 'off'"
            :aria-label="title"
            @click="
              setPreferences({
                [key]: preferences[key] === 'off' ? 'all' : 'off',
              })
            "
          />
        </div>
        <SegmentTabs
          v-if="key !== 'appUpdates' && preferences[key] !== 'off'"
          class="mode"
          :model-value="preferences[key] as FollowMode"
          :options="MODES"
          :label="title"
          @update:model-value="setPreferences({ [key]: $event })"
        />
      </div>
    </div>

    <p class="hint">
      Mit Konto bekommst du außer den Highlights nichts zu Spielen, bei denen du
      selbst dabei bist: wenn du mitspielst oder dein letztes Spiel höchstens 4
      Stunden vorher am selben Ort war.
    </p>

    <template v-if="usesFollowed || followedPlayers.length">
      <h2 class="bp-section-title">Gefolgte Spieler</h2>
      <p v-if="!usesFollowed" class="hint">
        Gerade bekommst du alle Spiele, also auch die deiner gefolgten Spieler.
        <button type="button" @click="followOnly">
          Nur noch gefolgte Spieler
        </button>
      </p>
      <div class="bp-card players">
        <SearchField
          v-model="query"
          placeholder="Spieler hinzufügen …"
          @keydown.enter.prevent="results[0] && add(results[0])"
        />
        <button
          v-for="player in results"
          :key="player.id"
          type="button"
          class="result"
          @click="add(player)"
        >
          <PlayerAvatar :name="player.name" :image-id="player.imageId" /><span
            v-fit-text
            >{{ player.name }}</span
          ><i class="pi pi-plus" />
        </button>
        <div v-if="followedPlayers.length" class="chips">
          <span v-for="player in followedPlayers" :key="player.id">
            <PlayerAvatar :name="player.name" :image-id="player.imageId" />{{
              player.name
            }}
            <button
              type="button"
              :aria-label="`${player.name} entfernen`"
              @click="unfollow(player)"
            >
              <i class="pi pi-times" />
            </button>
          </span>
        </div>
      </div>
    </template>
    <button
      type="button"
      class="deactivate"
      :disabled="isBusy"
      @click="run(deactivate, 'Benachrichtigungen ausgeschaltet')"
    >
      <i class="pi pi-bell-slash" /> Auf diesem Gerät ausschalten
    </button>
  </div>
</template>

<style scoped>
.icon {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  font-size: 16px;
}
b {
  display: block;
  color: var(--bp-text-strong);
  font-size: 15px;
}
.bp-section-title {
  margin: 26px 0 10px;
}
.bp-card {
  overflow: hidden;
  padding: 0;
}
.active {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  border-radius: 16px;
  background: var(--bp-success-weak);
  color: var(--bp-success-strong);
  font-size: 13px;
}
.active b {
  color: inherit;
}
.active .icon {
  background: #2ea45f;
  color: white;
}
.active button {
  min-height: 36px;
  margin-left: auto;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font-weight: 700;
  white-space: nowrap;
}
.row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.text {
  flex: 1;
  min-width: 0;
  color: var(--bp-text-muted);
  font-size: 13px;
  text-align: left;
}
.guide {
  width: 100%;
  margin-top: 12px;
  padding: 12px 14px;
  border: 0;
  color: var(--bp-text-subtle);
}
.guide .icon {
  background: var(--bp-info-weak);
  color: var(--bp-info);
}
.category {
  padding: 12px 14px;
}
.category + .category {
  border-top: 1px solid var(--bp-border);
}
/* Ueber den Hinweis auf der Turnierseite gekommen */
.is-highlighted {
  animation: highlight 2.4s ease-out;
}
@keyframes highlight {
  0%,
  40% {
    background: var(--bp-primary-weak);
  }
}
.mode {
  margin-top: 10px;
}
.mode :deep(button) {
  font-size: 13px;
}
[role="switch"] {
  flex-shrink: 0;
  width: 48px;
  height: 28px;
  padding: 3px;
  border: 0;
  border-radius: 999px;
  background: var(--bp-border-strong);
  transition: background 0.2s ease;
}
[role="switch"]::after {
  content: "";
  display: block;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: white;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
  transition: transform 0.2s ease;
}
[aria-checked="true"] {
  background: var(--main-color);
}
[aria-checked="true"]::after {
  transform: translateX(20px);
}
.hint {
  margin: -4px 0 8px;
  color: var(--bp-text-muted);
  font-size: 13px;
}
.bp-card + .hint {
  margin-top: 10px;
}
.hint button {
  padding: 0;
  border: 0;
  background: none;
  color: var(--main-color);
  font-weight: 700;
}
.players {
  padding: 12px;
}
.result {
  --avatar-size: 30px;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  margin-top: 6px;
  padding: 7px 6px;
  border: 0;
  background: none;
  color: var(--bp-text-strong);
  font-size: 15px;
  font-weight: 600;
  text-align: left;
}
.result > span:nth-child(2) {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
}
.result .pi {
  color: var(--main-color);
  font-size: 13px;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}
.chips > span {
  --avatar-size: 26px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 0 3px 3px;
  border-radius: 999px;
  background: var(--bp-fill);
  color: var(--bp-text-strong);
  font-size: 14px;
  font-weight: 600;
}
.chips button {
  width: 32px;
  height: 30px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--bp-text-muted);
}
.chips .pi {
  font-size: 11px;
}
.deactivate {
  width: 100%;
  margin-top: 28px;
  padding: 12px;
  border: 0;
  background: none;
  color: var(--bp-text-muted);
  font-size: 14px;
  font-weight: 700;
}
</style>

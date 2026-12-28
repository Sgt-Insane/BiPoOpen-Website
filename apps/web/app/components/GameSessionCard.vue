<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    session: GameSession;
    title: string;
    noun: string; // "Spieler" oder "Teams"
    showChip?: boolean;
    highlights?: SessionHighlight[]; // eigene Schlagzeilen, z.B. mit Tabellenfuehrung
    extraTabs?: { value: string; label: string }[]; // z.B. Tabelle beim Liga-Spieltag
  }>(),
  { extraTabs: () => [] },
);
const expanded = defineModel<boolean>("expanded", { required: true });
const emit = defineEmits<{ changed: [] }>();
defineSlots<{ tab(props: { tab: string }): unknown }>();

const activeTab = ref("overview");
const tabs = computed(() => [
  { value: "overview", label: "Überblick" },
  { value: "games", label: "Spiele" },
  ...props.extraTabs,
]);
const shownHighlights = computed(
  () => props.highlights ?? getSessionHighlights(props.session, props.noun),
);

// Bis zu 2 Bilder je Schlagzeile, sonst das erste und "+N". Die Namen stehen im Text
const MAX_AVATARS = 2;
const getAvatars = ({ entities }: SessionHighlight) =>
  entities.length > MAX_AVATARS ? entities.slice(0, 1) : entities;
// Ab so vielen Spielen werden die Kaestchen kleiner, damit der Name lesbar bleibt
const DENSE_FORM_FROM = 5;
const RESULTS = {
  W: { label: "Sieg", class: "gs-form-win" },
  L: { label: "Niederlage", class: "gs-form-loss" },
  D: { label: "Unentschieden", class: "gs-form-draw" },
};
</script>

<template>
  <div class="gs" :class="{ 'gs--open': expanded }">
    <button
      type="button"
      class="gs-head"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      <span class="gs-head-text">
        <span class="gs-title">{{ title }}</span>
        <span class="gs-meta">{{ getSessionMeta(session, noun) }}</span>
        <span v-if="shownHighlights.length" class="gs-highlights">
          <span
            v-for="highlight in shownHighlights"
            :key="highlight.kind"
            class="gs-highlight"
          >
            <span class="gs-highlight-avatars">
              <PlayerAvatar
                v-for="entity in getAvatars(highlight)"
                :key="entity.id"
                :name="entity.name"
                :image-id="entity.imageId"
                :is-team="entity.isTeam"
                class="gs-avatar gs-avatar--small"
              />
              <span
                v-if="highlight.entities.length > MAX_AVATARS"
                class="gs-avatar-more"
                >+{{ highlight.entities.length - 1 }}</span
              >
            </span>
            <span class="gs-highlight-text">{{ highlight.text }}</span>
          </span>
        </span>
      </span>
      <i
        class="pi gs-chevron"
        :class="expanded ? 'pi-chevron-up' : 'pi-chevron-down'"
      />
    </button>

    <div v-if="expanded" class="gs-body">
      <SegmentTabs
        v-model="activeTab"
        :options="tabs"
        label="Ansicht"
        class="gs-tabs"
      />

      <!-- Bilanz jedes Teilnehmers an diesem Abend -->
      <ul v-if="activeTab === 'overview'" class="gs-list">
        <li
          v-for="{ entity, results, wins, losses, aliases } in session.records"
          :key="entity.id"
          class="gs-row"
        >
          <PlayerAvatar
            :name="entity.name"
            :image-id="entity.imageId"
            :is-team="entity.isTeam"
            class="gs-avatar"
          />
          <span class="gs-name-cell">
            <span v-fit-text class="gs-name">{{ entity.name }}</span>
            <!-- "Liga · Hopfenstreife 2–1" -->
            <span
              v-for="alias in aliases"
              :key="alias.label + alias.team.id"
              class="gs-alias"
            >
              <PlayerAvatar
                :name="alias.team.name"
                :image-id="alias.team.imageId"
                is-team
                class="gs-avatar gs-avatar--tiny"
              />
              <span class="gs-alias-text"
                >{{ alias.label }} · {{ alias.team.name }} {{ alias.wins }}–{{
                  alias.losses
                }}</span
              >
            </span>
          </span>
          <span
            class="gs-form"
            :class="{ 'gs-form--dense': results.length > DENSE_FORM_FROM }"
          >
            <span
              v-for="(result, index) in results"
              :key="index"
              class="gs-form-item"
              :class="RESULTS[result].class"
              role="img"
              :aria-label="RESULTS[result].label"
              :title="RESULTS[result].label"
            />
          </span>
          <span class="gs-record">{{ wins }}–{{ losses }}</span>
        </li>
      </ul>
      <div v-else-if="activeTab === 'games'" class="gs-games">
        <GameCard
          v-for="game in session.games"
          :key="game.id"
          :game="game"
          :show-chip="showChip"
          timestamp="clock"
          @changed="emit('changed')"
        />
      </div>
      <slot v-else name="tab" :tab="activeTab" />
    </div>
  </div>
</template>

<style scoped>
.gs {
  background: var(--bp-surface);
  border: 1px solid var(--bp-border);
  border-radius: 14px;
  overflow: hidden;
  transition: border-color 0.15s;
}
.gs--open {
  border-color: color-mix(in srgb, var(--main-color) 45%, var(--bp-border));
}

/* ─── Kopf ─── */
.gs-head {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  padding: 12px 12px 12px 14px;
  background: none;
  border: 0;
  text-align: left;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.gs-head-text {
  flex: 1;
  min-width: 0;
}
.gs-title {
  display: block;
  font-size: 1rem;
  font-weight: 700;
  color: var(--bp-text-strong);
  line-height: 1.25;
}
.gs-meta {
  display: block;
  margin-top: 2px;
  font-size: 0.75rem;
  color: var(--bp-text-muted);
}
.gs-highlights {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}
/* Bildspalte fest breit (2 ueberlappende Bilder), Text beginnt immer an derselben Stelle */
.gs-highlight {
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr);
  align-items: start;
  column-gap: 6px;
  font-size: 0.8125rem;
  color: var(--bp-text);
}
/* Bilder auf Hoehe der ersten Textzeile, mittig im festen Bildplatz (ein einzelnes Bild klebt sonst links) */
.gs-highlight-avatars {
  display: flex;
  justify-content: center;
}
.gs-highlight-avatars > * + * {
  margin-left: -6px;
}
.gs-avatar-more {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--bp-fill-strong);
  box-shadow: 0 0 0 1.5px var(--bp-surface);
  color: var(--bp-text);
  font-size: 0.5625rem;
  font-weight: 700;
}
.gs-highlight-text {
  min-width: 0;
  /* gleiche Hoehe wie die Bilder: erste Zeile steht mittig neben dem Bild */
  line-height: 20px;
}
.gs-chevron {
  flex-shrink: 0;
  margin-top: 4px;
  font-size: 0.75rem;
  color: var(--bp-text-faint);
}

.gs-avatar {
  flex-shrink: 0;
  --avatar-size: 24px;
}
.gs-avatar--small {
  --avatar-size: 20px;
}

.gs-body {
  padding: 0 12px 14px;
}

.gs-tabs {
  margin-bottom: 12px;
}

/* ─── Ueberblick ─── */
.gs-list {
  list-style: none;
  margin: 0;
  padding: 0;
}
.gs-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
  font-size: 0.8125rem;
}
.gs-row + .gs-row {
  border-top: 1px solid var(--bp-border);
}
.gs-name-cell {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.gs-name {
  overflow: hidden;
  white-space: nowrap;
  font-weight: 600;
  color: var(--bp-text-strong);
}
.gs-alias {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  font-size: 0.6875rem;
  color: var(--bp-text-muted);
}
/* Lange Teamnamen brechen um statt abgeschnitten zu werden */
.gs-alias-text {
  min-width: 0;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.gs-avatar--tiny {
  --avatar-size: 14px;
}
.gs-form {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 3px;
  /* hoechstens 7 Kaestchen je Reihe: 7 * 14px + 6 * 3px */
  max-width: 116px;
}
.gs-form-item {
  width: 14px;
  height: 14px;
  border-radius: 3px;
}
/* Viele Spiele: kleinere Kaestchen, 7 je Reihe (7 * 9px + 6 * 2px) */
.gs-form--dense {
  gap: 2px;
  max-width: 75px;
}
.gs-form--dense .gs-form-item {
  width: 9px;
  height: 9px;
  border-radius: 2px;
}
.gs-form-win {
  background: #1f9d55;
}
.gs-form-loss {
  background: #d64545;
}
.gs-form-draw {
  background: var(--bp-text-faint);
}
.gs-record {
  flex-shrink: 0;
  min-width: 28px;
  text-align: right;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--bp-text-strong);
}

/* ─── Spiele ─── (Abstand kommt vom margin-bottom des MatchElements) */
.gs-games {
  display: flex;
  flex-direction: column;
}
.gs-games > :last-child {
  margin-bottom: 0;
}
</style>

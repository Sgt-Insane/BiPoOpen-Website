<script setup lang="ts">
import { getPlayerKey, type Player } from "@bipo/shared";
import AutoComplete from "primevue/autocomplete";

// Spieler suchen oder einen neuen Namen eintippen
const name = defineModel<string>({ required: true });
const props = defineProps<{
  placeholder?: string;
  label?: string;
  excludedNames?: string[];
  onlyExisting?: boolean;
  recentFirst?: boolean; // zuletzt auf diesem Handy eingetragene Spieler zuerst
  disabled?: boolean;
}>();
const emit = defineEmits<{ picked: [player: Player] }>();

const { data: players } = usePlayers();
const suggestions = ref<string[]>([]);
const getPlayer = (value: string) =>
  players.value.find(
    (player) => getPlayerKey(player.name) === getPlayerKey(value),
  );
let lastQuery = "";
// Leere Suche: die aktivsten Spieler, beim Eintragen davor die zuletzt eingetragenen
const search = (query: string) => {
  lastQuery = query;
  const excluded = new Set(props.excludedNames?.map(getPlayerKey));
  suggestions.value = rankPlayers(
    players.value.filter((player) => !excluded.has(getPlayerKey(player.name))),
    query,
    props.recentFirst ? getRecentPlayers() : [],
  )
    .slice(0, 8)
    .map((player) => player.name);
};
// Beim ersten Antippen ist die Spielerliste vielleicht noch nicht geladen
watch(players, () => search(lastQuery));

// Interna von PrimeVue, die in seinen Typen fehlen
type ListField = {
  $el: HTMLElement;
  scrollHandler: unknown;
  overlayVisible: boolean;
  alignOverlay: () => void;
  search: (event: Event | null, query: string, source: string) => void;
};
const field = useTemplateRef<ListField>("field");
// PrimeVue schliesst die Liste beim Scrollen. Am Handy scrollt aber schon die aufgehende Tastatur: Die Liste wandert stattdessen mit
const followField = () => {
  if (field.value?.overlayVisible) field.value.alignOverlay();
};
const stopFollowing = () =>
  window.removeEventListener("scroll", followField, true);
onMounted(() => {
  if (field.value)
    field.value.scrollHandler = {
      bindScrollListener: () =>
        window.addEventListener("scroll", followField, true),
      unbindScrollListener: stopFollowing,
      destroy: stopFollowing,
    };
});
const showMostActive = () => {
  if (!props.disabled && !name.value.trim() && !field.value?.overlayVisible)
    field.value?.search(null, "", "focus");
};
// Beim Leeren schliesst PrimeVue die Liste erst im naechsten Takt
const onClear = () => setTimeout(showMostActive);

const onPicked = (value: string) => {
  const player = getPlayer(value);
  if (player) emit("picked", player);
};
const isNew = computed(
  () => !!name.value.trim() && !!players.value.length && !getPlayer(name.value),
);
</script>

<template>
  <div class="PlayerInput">
    <AutoComplete
      ref="field"
      :model-value="name"
      :suggestions="suggestions"
      :delay="0"
      :min-length="1"
      :complete-on-focus="!name.trim()"
      :placeholder="placeholder ?? 'Spieler suchen …'"
      :disabled="disabled"
      :input-props="{ autocomplete: 'off', autocapitalize: 'words' }"
      :aria-label="label ?? 'Spieler'"
      input-class="bp-input"
      fluid
      @update:model-value="name = $event ?? ''"
      @option-select="onPicked($event.value)"
      @complete="search($event.query)"
      @clear="onClear"
      @click="showMostActive"
    >
      <template #option="{ option }">
        <span class="pi-option">
          <PlayerAvatar :name="option" :image-id="getPlayer(option)?.imageId" />
          <span class="pi-name">{{ option }}</span>
          <span class="pi-count"
            >{{ getPlayer(option)?.gameCount }} Spiele</span
          >
        </span>
      </template>
      <template #empty
        ><span class="bp-help">{{
          !players.length
            ? "Spieler werden geladen …"
            : onlyExisting
              ? "Kein Spieler gefunden"
              : "Wird als neuer Spieler angelegt"
        }}</span></template
      >
    </AutoComplete>
    <span
      v-if="isNew"
      class="pi-new"
      :class="{ 'pi-new--error': onlyExisting }"
      >{{
        onlyExisting ? "Diesen Spieler gibt es nicht" : "Neuer Spieler"
      }}</span
    >
  </div>
</template>

<style scoped>
.PlayerInput {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.pi-option {
  --avatar-size: 28px;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
}
.pi-name {
  flex: 1;
  font-weight: 600;
}
.pi-count {
  font-size: 12px;
  color: var(--bp-text-subtle);
}
.pi-new {
  font-size: 12px;
  font-weight: 700;
  color: var(--bp-secondary-text);
}
.pi-new--error {
  color: var(--bp-danger);
}
</style>

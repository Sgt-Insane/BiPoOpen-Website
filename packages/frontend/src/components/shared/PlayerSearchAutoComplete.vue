<template>
    <AutoComplete
        :modelValue="modelValue"
        @update:modelValue="$emit('update:modelValue', $event)"
        :suggestions="suggestions"
        @complete="onSearch"
        @show="scrollSuggestionsToBottom"
        @item-select="$emit('item-select', $event)"
        @focus="loadNames"
        :placeholder="placeholder"
        :class="className"
        overlayClass="bipo-player-autocomplete-panel"
        appendTo="self"
        :dropdown="false"
        :completeOnFocus="recentFirst"
        v-bind="$attrs"
        class="p-0"
        inputClass="!p-[5px]"
        :pt="{ list: { onClick: stopListClick } }"
    >
        <template #option="{ option }">
            <div class="flex items-center gap-[8px]">
                <Avatar :name="option" size="normal" shape="circle" />
                <span>{{ option }}</span>
            </div>
        </template>
    </AutoComplete>
</template>

<script setup lang="ts">
import { nextTick, ref } from 'vue';
import AutoComplete from 'primevue/autocomplete';
import Avatar from '@/components/shared/Avatar.vue';
import { getAllPlayerNames, getPlayerMatchCounts } from '@/components/frontend/playerProfile/PlayerProfileUtilFunctions';
import { normalizePlayerSearch, rankPlayerNames } from '@/components/shared/playerNameSearch';
import { getRecentPlayers } from '@/components/shared/recentPlayers';

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<{
    modelValue?: string;
    placeholder?: string;
    className?: string;
    maxResults?: number;
    recentFirst?: boolean;      // zuletzt auf diesem Handy eingetragene zuerst, schon beim Antippen des leeren Feldes
    excludedNames?: string[];
}>(), {
    modelValue: '',
    placeholder: 'Spieler suchen...',
    className: '',
    maxResults: 15,
    recentFirst: false,
    excludedNames: () => [],
});

defineEmits<{
    'update:modelValue': [value: string];
    'item-select': [event: { value: string }];
}>();

let names: string[] = [];
let matchCounts: Record<string, number> = {};
let namesLoaded = false;
let namesLoading: Promise<void> | null = null;
const suggestions = ref<string[]>([]);

// Klick auf einen Vorschlag nicht bis zum Rahmen des Feldes durchreichen: PrimeVue will dort das Eingabefeld
// fokussieren, das nach der Auswahl schon weg ist (Fehler "reading '$el'")
const stopListClick = (event: MouseEvent) => event.stopPropagation();

const scrollSuggestionsToBottom = async () => {
    await nextTick();
    const panel = document.querySelector<HTMLElement>('.bipo-player-autocomplete-panel');
    const scrollContainer = panel?.querySelector<HTMLElement>('.p-autocomplete-list-container')
        ?? panel?.querySelector<HTMLElement>('.p-autocomplete-list');
    if (scrollContainer) scrollContainer.scrollTop = scrollContainer.scrollHeight;
};

// Laeuft das Laden schon, darauf warten (Antippen und Tippen kommen kurz hintereinander)
const loadNames = () => namesLoading ??= (async () => {
    try {
        names = await getAllPlayerNames();
        matchCounts = await getPlayerMatchCounts();
        namesLoaded = true;
    } finally {
        if (!namesLoaded) namesLoading = null;
    }
})();

const onSearch = async (event: { query: string }) => {
    const query = event.query.trim().toLowerCase();
    const recent = props.recentFirst ? getRecentPlayers() : [];
    if (!query && !recent.length) {
        suggestions.value = [];
        return;
    }
    if (!namesLoaded) await loadNames();
    const excluded = props.excludedNames.map(normalizePlayerSearch);
    const isRecent = (name: string) => recent.some(entry => normalizePlayerSearch(entry) === normalizePlayerSearch(name));
    // Leeres Feld: nur die zuletzt eingetragenen
    const available = names.filter(name => !excluded.includes(normalizePlayerSearch(name)) && (query || isRecent(name)));
    // Beste Treffer unten, direkt ueber dem Eingabefeld (die Liste oeffnet nach oben)
    suggestions.value = rankPlayerNames(available, query, matchCounts, recent)
        .slice(0, props.maxResults)
        .reverse();
    await scrollSuggestionsToBottom();
};
</script>

<style scoped>
:deep(.bipo-player-autocomplete-panel) {
    top: auto !important;
    bottom: calc(100% + 8px) !important;
}
</style>

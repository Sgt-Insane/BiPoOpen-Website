<script setup lang="ts">
import { getPlayerKey, type Player } from '@bipo/shared';
import AutoComplete from 'primevue/autocomplete';

// Spieler suchen oder einen neuen Namen eintippen
const name = defineModel<string>({ required: true });
const props = defineProps<{ placeholder?: string; label?: string; excludedNames?: string[]; onlyExisting?: boolean; disabled?: boolean }>();
const emit = defineEmits<{ picked: [player: Player] }>();

const { data: players } = usePlayers();
const suggestions = ref<string[]>([]);
const getPlayer = (value: string) => players.value.find(player => getPlayerKey(player.name) === getPlayerKey(value));
const search = (query: string) => {
    const excluded = new Set(props.excludedNames?.map(getPlayerKey));
    suggestions.value = rankPlayers(players.value.filter(player => !excluded.has(getPlayerKey(player.name))), query).slice(0, 8).map(player => player.name);
};
const onPicked = (value: string) => {
    const player = getPlayer(value);
    if (player) emit('picked', player);
};
const isNew = computed(() => !!name.value.trim() && !!players.value.length && !getPlayer(name.value));
</script>

<template>
    <div class="PlayerInput">
        <AutoComplete
            :modelValue="name"
            :suggestions="suggestions"
            :delay="0"
            :minLength="1"
            :placeholder="placeholder ?? 'Spieler suchen …'"
            :disabled="disabled"
            :inputProps="{ autocomplete: 'off', autocapitalize: 'words' }"
            :ariaLabel="label ?? 'Spieler'"
            inputClass="bp-input"
            fluid
            @update:modelValue="name = $event ?? ''"
            @option-select="onPicked($event.value)"
            @complete="search($event.query)"
        >
            <template #option="{ option }">
                <span class="pi-option">
                    <PlayerAvatar :name="option" :imageId="getPlayer(option)?.imageId" />
                    <span class="pi-name">{{ option }}</span>
                    <span class="pi-count">{{ getPlayer(option)?.gameCount }} Spiele</span>
                </span>
            </template>
            <template #empty><span class="bp-help">{{ onlyExisting ? 'Kein Spieler gefunden' : 'Wird als neuer Spieler angelegt' }}</span></template>
        </AutoComplete>
        <span v-if="isNew" class="pi-new" :class="{ 'pi-new--error': onlyExisting }">{{ onlyExisting ? 'Diesen Spieler gibt es nicht' : 'Neuer Spieler' }}</span>
    </div>
</template>

<style scoped>
.PlayerInput{
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
}
.pi-option{
    --avatar-size: 28px;
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
}
.pi-name{
    flex: 1;
    font-weight: 600;
}
.pi-count{
    font-size: 12px;
    color: var(--bp-text-subtle);
}
.pi-new{
    font-size: 12px;
    font-weight: 700;
    color: var(--bp-secondary-text);
}
.pi-new--error{
    color: var(--bp-danger);
}
</style>

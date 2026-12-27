<script setup lang="ts">
import { getPlayerKey, type Player } from '@bipo/shared';

const visible = defineModel<boolean>('visible', { required: true });
const props = defineProps<{ player: Player & { gameCount: number } }>();
const emit = defineEmits<{ changed: [] }>();

const api = useApi();
const ask = useAsk();
const { isBusy, run } = useAction();
const { data: players } = usePlayers();
const name = ref('');
const otherName = ref('');
watch([visible, () => props.player], () => {
    name.value = props.player.name;
    otherName.value = '';
}, { immediate: true });

const other = computed(() => players.value.find(player => player.id !== props.player.id && getPlayerKey(player.name) === getPlayerKey(otherName.value)));
const change = async (action: () => Promise<unknown>, message: string) => {
    if (await run(action, message)) emit('changed');
};
const rename = () => change(() => unwrap(api.manage.players({ id: props.player.id }).patch({ name: name.value })), 'Spieler umbenannt');
const setImage = (image: File) => change(() => unwrap(api['player-images']({ id: props.player.id }).put({ image })), 'Bild gespeichert');
const removeImage = () => change(() => unwrap(api['player-images']({ id: props.player.id }).delete()), 'Bild entfernt');
const merge = async () => {
    const into = other.value;
    if (!into) return;
    const message = `Alle Spiele und Teams von „${props.player.name}“ gehören danach „${into.name}“. Das lässt sich nicht rückgängig machen.`;
    if (!await ask('Spieler zusammenführen?', message, 'Zusammenführen')) return;
    if (!await run(() => unwrap(api.manage.players({ id: props.player.id }).merge.post({ intoPlayerId: into.id })), `Zusammengeführt: ${into.name}`)) return;
    visible.value = false;
    emit('changed');
};
</script>

<template>
    <BottomSheet v-model:visible="visible">
        <template #header>
            <div>
                <h2 class="sheet-title">{{ player.name }}</h2>
                <p class="bp-subtitle">{{ player.gameCount }} Spiele</p>
            </div>
        </template>
        <div class="PlayerSheet">
            <ImagePicker :name="player.name" :imageId="player.imageId" canRemove :disabled="isBusy" @picked="setImage" @removed="removeImage" />
            <form class="bp-field" @submit.prevent="rename">
                <label class="bp-label" for="player-name">Name</label>
                <div class="line">
                    <input id="player-name" v-model="name" class="bp-input" maxlength="80" autocomplete="off">
                    <button class="bp-btn" :disabled="isBusy || !name.trim() || name.trim() === player.name">Umbenennen</button>
                </div>
                <p class="bp-help">Wer später noch den alten Namen eintippt, landet trotzdem bei diesem Spieler.</p>
            </form>
            <form class="bp-field" @submit.prevent="merge">
                <span class="bp-label">Doppelt angelegt? Zusammenführen mit</span>
                <div class="line">
                    <PlayerInput v-model="otherName" class="grow" onlyExisting :excludedNames="[player.name]" label="Zusammenführen mit" />
                    <button class="bp-btn bp-btn--danger" :disabled="isBusy || !other">Zusammenführen</button>
                </div>
                <p class="bp-help">Der gewählte Spieler bleibt mit seinem Namen, „{{ player.name }}“ verschwindet.</p>
            </form>
        </div>
    </BottomSheet>
</template>

<style scoped>
.PlayerSheet{
    display: flex;
    flex-direction: column;
    gap: 24px;
}
.line{
    display: flex;
    align-items: flex-start;
    gap: 8px;
}
.grow{
    flex: 1;
}
@media (width <= 480px){
    .line{
        flex-direction: column;
        align-items: stretch;
    }
}
</style>

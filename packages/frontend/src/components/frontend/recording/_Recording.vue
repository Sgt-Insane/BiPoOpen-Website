<template>
    <div class="RecordingPage">
        <PageHeader title="Spiel filmen" subtitle="Video und Würfe für die automatische Wurferkennung">
            <template #title-extra><DevBadge feature="aufnahme" /></template>
        </PageHeader>

        <!-- Der Schalter gilt je Handy: auf dem Kamera-Handy ist er oft noch aus -->
        <div v-if="!enabled" class="rc-card">
            <p class="rc-text">Diese Funktion ist noch in Arbeit und auf diesem Handy nicht eingeschaltet.</p>
            <router-link to="/Entwickler" class="rc-button">Entwicklermodus öffnen</router-link>
        </div>

        <template v-else>
            <!-- Spiel waehlen -->
            <div v-if="!liveId" class="rc-card">
                <h2 class="rc-title">Welches Spiel?</h2>
                <LiveGameCard v-for="entry in games" :key="entry.id" :game="entry" selectable @select="choose(entry.id)"/>
                <p v-if="!games.length" class="rc-text">Gerade läuft kein Live-Spiel. Starte auf einem anderen Handy ein Spiel im BiPo Knecht, dann erscheint es nach dem Anwurf hier.</p>
            </div>

            <template v-else>
                <div class="rc-video">
                    <video ref="videoRef" autoplay playsinline muted @loadedmetadata="updateSize" @resize="updateSize"></video>
                    <div v-if="!camera.stream.value" class="rc-video-message">
                        <template v-if="camera.cameraMessage.value">
                            <span>{{ camera.cameraMessage.value }}</span>
                            <button v-if="!isBusy" type="button" class="rc-button" @click="camera.openCamera()">Nochmal versuchen</button>
                        </template>
                        <i v-else class="pi pi-spin pi-spinner"></i>
                    </div>
                    <div v-if="camera.state.value === 'recording'" class="rc-badge"><span class="rc-dot"></span> {{ elapsed }} · {{ formatSize(camera.bytes.value) }}</div>
                </div>

                <div class="rc-card">
                    <div class="rc-status" aria-live="polite">
                        <b v-if="recorded.game.value">{{ getTeamName(recorded.game.value.match, 0) }} – {{ getTeamName(recorded.game.value.match, 1) }}</b>
                        <span>{{ gameStatus }}</span>
                        <span v-if="camera.settings.value">{{ camera.settings.value.width }} × {{ camera.settings.value.height }} · {{ camera.settings.value.frameRate }} Bilder/s</span>
                    </div>

                    <p v-if="isPortrait" class="rc-warning">Handy quer stellen, sonst passt der Tisch nicht ins Bild.</p>
                    <p v-if="camera.settings.value && camera.settings.value.frameRate < 50" class="rc-warning">Die Kamera liefert nur {{ camera.settings.value.frameRate }} Bilder/s. Schnelle Bälle können verwischen, sorge für viel Licht.</p>
                    <p v-if="freeMinutes !== null && freeMinutes < 30 && !isBusy" class="rc-warning">Der Speicher reicht nur für etwa {{ freeMinutes }} Minuten.</p>
                    <p v-if="camera.inMemory.value && isBusy" class="rc-warning">Dieser Browser speichert das Video erst am Ende. Seite nicht schließen, und nur kurz aufnehmen.</p>
                    <p v-if="isBusy && camera.interruptions.value.length" class="rc-warning">Die Aufnahme wurde {{ camera.interruptions.value.length }}× unterbrochen. Lass die App im Vordergrund.</p>
                    <p v-if="isTimingInexact" class="rc-warning">Mehrere Handys tragen ein, aber nicht alle Uhren sind mit dem Server abgeglichen. Die Wurfzeiten im Video sind dann nur ungefähr.</p>

                    <div class="rc-fields">
                        <label v-if="camera.cameras.value.length > 1" class="rc-field">
                            <span>Kamera</span>
                            <select :value="camera.cameraId.value" :disabled="isActive" @change="camera.openCamera(($event.target as HTMLSelectElement).value)">
                                <option v-for="entry in camera.cameras.value" :key="entry.id" :value="entry.id">{{ entry.label }}</option>
                            </select>
                        </label>
                        <label v-if="recorded.game.value" class="rc-field">
                            <span>Links im Bild</span>
                            <select v-model="leftTeam">
                                <option :value="null">Bitte wählen</option>
                                <option v-for="team in [0, 1]" :key="team" :value="team">{{ getTeamName(recorded.game.value.match, team) }}</option>
                            </select>
                        </label>
                        <template v-if="camera.controls.value">
                            <label v-if="camera.controls.value.zoom" class="rc-field">
                                <span>Zoom {{ formatNumber(values.zoom ?? 1) }}×{{ values.zoom === camera.controls.value.zoom.min ? ' (weitester Winkel)' : '' }}</span>
                                <input type="range" v-bind="camera.controls.value.zoom" :value="values.zoom" :disabled="isBusy" @input="camera.setControls({ zoom: numberOf($event) })">
                            </label>
                            <label v-if="camera.controls.value.exposureTimes.length" class="rc-field">
                                <span>Belichtung</span>
                                <select :value="values.exposureTime ?? 0" :disabled="isBusy" @change="camera.setControls({ exposureTime: numberOf($event) || null })">
                                    <option :value="0">Automatisch</option>
                                    <option v-for="time in camera.controls.value.exposureTimes" :key="time" :value="time">1/{{ Math.round(10000 / time) }} s</option>
                                </select>
                            </label>
                            <label v-if="camera.controls.value.iso && values.exposureTime !== null" class="rc-field">
                                <span>Helligkeit (ISO {{ Math.round(values.iso ?? 0) }})</span>
                                <input type="range" v-bind="camera.controls.value.iso" :value="values.iso" :disabled="isBusy" @input="camera.setControls({ iso: numberOf($event) })">
                            </label>
                            <label v-if="camera.controls.value.focusLock" class="rc-field">
                                <span>Fokus</span>
                                <select :value="values.focusLocked ? 1 : 0" :disabled="isBusy" @change="camera.setControls({ focusLocked: !!numberOf($event) })">
                                    <option :value="0">Automatisch</option>
                                    <option :value="1">Jetzige Entfernung festhalten</option>
                                </select>
                            </label>
                        </template>
                    </div>

                    <button v-if="!isBusy" type="button" class="rc-button rc-button--record" :disabled="!canStart" @click="start"><span class="rc-dot"></span> Aufnahme starten</button>
                    <button v-else type="button" class="rc-button rc-button--record" :disabled="camera.state.value !== 'recording'" @click="camera.stop()">{{ camera.state.value === 'saving' ? 'Wird gespeichert …' : 'Aufnahme beenden' }}</button>

                    <!-- Livestream: unabhaengig von der Aufnahme, zu sehen ist er fuer alle auf der Webseite -->
                    <template v-if="isFeatureOn('stream')">
                        <button v-if="!isLive" type="button" class="rc-button" :disabled="!canStart || broadcast.state.value !== 'off'" @click="startStream"><i class="pi pi-wifi"></i> {{ broadcast.state.value === 'starting' ? 'Startet …' : 'Livestream starten' }}<DevBadge feature="stream" /></button>
                        <div v-else class="rc-stream">
                            <div class="rc-status" aria-live="polite"><b>Livestream läuft</b><span>{{ broadcast.viewers.value }} von {{ MAX_VIEWERS }} Zuschauern</span></div>
                            <div class="rc-actions">
                                <button type="button" class="rc-button rc-button--live" @click="broadcast.stop()">Livestream beenden</button>
                                <button v-if="broadcast.hasAudio.value" type="button" class="rc-button" :aria-pressed="broadcast.muted.value" @click="broadcast.setMuted(!broadcast.muted.value)">{{ broadcast.muted.value ? 'Ton wieder an' : 'Ton stummschalten' }}</button>
                            </div>
                        </div>
                    </template>
                    <button v-if="!isActive" type="button" class="rc-button" @click="chooseOther">Anderes Spiel wählen</button>
                    <p v-if="!isBusy" class="rc-text">Alle im Bild sollten einverstanden sein. Aufgenommen wird ohne Ton, und die Aufnahme bleibt auf diesem Handy.<template v-if="isFeatureOn('stream')"> Der Livestream ist mit Ton für alle auf der Webseite zu sehen.</template></p>
                </div>
            </template>

            <!-- Aufnahmen auf diesem Handy -->
            <div v-if="recordings.length && !isBusy" class="rc-card">
                <h2 class="rc-title">Aufnahmen auf diesem Handy</h2>
                <p class="rc-text">Nach der Aufnahme werden beide Dateien heruntergeladen. Fehlt eine, hier nochmal speichern. Danach löschen, um Platz zu schaffen.</p>
                <div v-for="recording in recordings" :key="recording.name" class="rc-recording">
                    <b>{{ formatName(recording.name) }}</b>
                    <div class="rc-actions">
                        <button v-if="recording.video" type="button" class="rc-button" @click="downloadFile(recording.video)">Video ({{ formatSize(recording.video.size) }})</button>
                        <button v-if="recording.data" type="button" class="rc-button" @click="downloadFile(recording.data)">Würfe</button>
                        <button v-if="canShare(recording)" type="button" class="rc-button" @click="share(recording)">Teilen</button>
                        <button type="button" class="rc-button" @click="remove(recording)">Löschen</button>
                    </div>
                </div>
            </div>
        </template>
    </div>
</template>

<script setup lang="ts">
// Kamera-Handy fuer ein Knecht-Spiel: filmt und schreibt mit, was auf den anderen Handys eingetragen wird.
// Es liest das Live-Spiel nur (wie der Live-Ticker) und belegt keinen Platz im Spiel.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import { useToast } from 'primevue/usetoast';
import DevBadge from '@/components/shared/DevBadge.vue';
import PageHeader from '@/components/shared/PageHeader.vue';
import { useGrayPage } from '@/components/shared/useGrayPage';
import { isFeatureOn } from '@/util/featureFlags';
import { getTeamName } from '../biPoKnecht/KnechtUtilFunctions';
import { releaseWakeLock, requestWakeLock } from '../biPoKnecht/knechtScreen';
import { getServerClock, useServerClock } from '../biPoKnecht/serverClock';
import LiveGameCard from '../live/LiveGameCard.vue';
import { useLiveGames } from '../live/useLiveGames';
import { MAX_VIEWERS, useStreamBroadcast } from '../stream/useStreamBroadcast';
import { createRecordingLog } from './recordingLog';
import { setRecording } from './recordingState';
import { deleteRecording, downloadFile, downloadRecording, getFreeSpace, listRecordings, type SavedRecording } from './recordingStorage';
import { VIDEO_BITS_PER_SECOND, useCameraRecorder } from './useCameraRecorder';
import { useRecordedGame } from './useRecordedGame';

useGrayPage();
const toast = useToast();
const enabled = isFeatureOn('aufnahme');

const liveId = ref('');
const { games } = useLiveGames(enabled);

const leftTeam = ref<number | null>(null);
const recordings = shallowRef<SavedRecording[]>([]);
const freeMinutes = ref<number | null>(null);
const videoRef = ref<HTMLVideoElement | null>(null);
const now = ref(Date.now());

let log = createRecordingLog();
// Gemeinsame Uhr mit den Handys am Tisch. Es gilt der Abgleich beim Start: stellt sich die Uhr des Handys waehrend der
// Aufnahme um, passt er weiter zur Startzeit des Videos.
if (enabled) useServerClock();
let clockAtStart = getServerClock();
const recorded = useRecordedGame((game, seenAt) => {
    log.observe(game, seenAt);
    camera.saveData();
});

const camera = useCameraRecorder({
    buildData: endedAt => JSON.stringify(log.build({
        startedAt: camera.startedAt.value!,
        startEventAt: camera.startEventAt.value,
        clock: clockAtStart.synced ? clockAtStart : getServerClock(),
        endedAt,
        video: { file: camera.file.value, mimeType: camera.mimeType.value, ...(camera.settings.value ?? { width: 0, height: 0, frameRate: 0 }) },
        camera: { label: camera.cameras.value.find(entry => entry.id === camera.cameraId.value)?.label ?? '', ...camera.controlValues.value },
        leftTeam: leftTeam.value,
        interruptions: camera.interruptions.value,
    }), null, 2),
    onFinished: async (recording) => {
        downloadRecording(recording);
        await refresh();
        // Ohne Dateispeicher liegt die Aufnahme nur hier im Arbeitsspeicher
        if (!recordings.value.some(entry => entry.name === recording.name)) recordings.value = [recording, ...recordings.value];
        toast.add({ severity: 'success', summary: 'Aufnahme fertig', detail: 'Video und Würfe werden heruntergeladen. Fragt der Browser nach, bitte erlauben.', life: 8000 });
    },
    onError: message => toast.add({ severity: 'error', summary: 'Aufnahme', detail: message, life: 8000 }),
});
watch(leftTeam, () => camera.saveData());

const values = computed(() => camera.controlValues.value);
const numberOf = (event: Event) => Number((event.target as HTMLInputElement | HTMLSelectElement).value);
const formatNumber = (value: number) => value.toLocaleString('de-DE', { maximumFractionDigits: 1 });

const isBusy = computed(() => camera.state.value !== 'idle');
// Mehrere Handys: genau nur, wenn dieses Handy und alle eintragenden abgeglichen sind (now: regelmaessig neu pruefen)
const isTimingInexact = computed(() => {
    const game = recorded.game.value;
    if (!game || game.devices.length < 2 || !now.value) return false;
    return !getServerClock().synced || game.actions.some(action => action.clock !== 'server');
});
const isGameOver = computed(() => recorded.game.value?.status === 'done' || recorded.game.value?.status === 'aborted');
const canStart = computed(() => !!camera.stream.value && !!recorded.game.value && !isGameOver.value);

// ─── Livestream ───
const broadcast = useStreamBroadcast(message => toast.add({ severity: 'error', summary: 'Livestream', detail: message, life: 8000 }));
const isLive = computed(() => broadcast.state.value === 'live');
// Aufnahme oder Livestream laeuft: Kamera nicht wechseln, Seite nicht aus Versehen verlassen
const isActive = computed(() => isBusy.value || broadcast.state.value !== 'off');
const startStream = () => { if (canStart.value) broadcast.start(liveId.value, camera.stream.value!); };
// Kamera ausgefallen: kein Standbild senden
watch(camera.cameraMessage, (message) => { if (message) broadcast.stop(); });
// Spiel vorbei: noch kurz jubeln, dann nicht versehentlich weitersenden
const STREAM_AFTER_GAME_MS = 60000;
let streamEnd: ReturnType<typeof setTimeout> | null = null;
watch(() => isGameOver.value && isLive.value, (ending) => {
    if (streamEnd) clearTimeout(streamEnd);
    streamEnd = ending ? setTimeout(broadcast.stop, STREAM_AFTER_GAME_MS) : null;
});
// Bildschirm bleibt an und die Seite laedt nicht neu, solange eines von beiden laeuft. Die Aufnahme regelt das selbst,
// gibt es an ihrem Ende aber frei
watch([isLive, camera.state], ([live, state]) => {
    if (state !== 'idle') return;
    setRecording(live);
    if (live) requestWakeLock();
    else releaseWakeLock();
}, { flush: 'sync' });

const isPortrait = computed(() => !!camera.settings.value && camera.settings.value.height > camera.settings.value.width);

const gameStatus = computed(() => {
    const game = recorded.game.value;
    if (!game) return recorded.notFound.value ? 'Live-Spiel nicht gefunden, wird erneut versucht' : 'Verbinde mit dem Spiel …';
    if (isGameOver.value) return isBusy.value ? 'Spiel ist vorbei, du kannst die Aufnahme beenden' : 'Spiel ist vorbei';
    if (recorded.offline.value) return 'Keine Verbindung zum Spiel, wird erneut versucht';
    const count = game.actions.filter(action => action.type === 'throw').length;
    return `Verbunden · ${count} ${count === 1 ? 'Wurf' : 'Würfe'} eingetragen`;
});

const choose = (id: string) => {
    liveId.value = id;
    recorded.watch(id);
    camera.openCamera();
};

const chooseOther = () => {
    recorded.stop();
    camera.closeCamera();
    leftTeam.value = null;
    broadcast.stop();
    liveId.value = '';
};

const pad = (value: number) => String(value).padStart(2, '0');
const start = () => {
    // Neue Aufnahme, neues Protokoll: was schon eingetragen ist, war nicht im Video
    log = createRecordingLog();
    clockAtStart = getServerClock();
    if (recorded.game.value) log.observe(recorded.game.value, Date.now());
    const date = new Date();
    camera.start(`bipo-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`);
};

// Tatsaechliche Bildgroesse, auch nach dem Drehen des Handys
const updateSize = () => {
    const video = videoRef.value;
    if (video?.videoWidth && camera.settings.value) camera.settings.value = { ...camera.settings.value, width: video.videoWidth, height: video.videoHeight };
};
watch([camera.stream, videoRef], () => { if (videoRef.value) videoRef.value.srcObject = camera.stream.value; });

const refresh = async () => {
    recordings.value = await listRecordings();
    const free = await getFreeSpace();
    freeMinutes.value = free === null ? null : Math.max(0, Math.floor(free / (VIDEO_BITS_PER_SECOND / 8) / 60));
};

const elapsed = computed(() => {
    const seconds = Math.max(0, Math.floor((now.value - (camera.startedAt.value ?? now.value)) / 1000));
    return `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;
});
const formatSize = (size: number) => size >= 1e9 ? `${(size / 1e9).toFixed(1).replace('.', ',')} GB` : `${Math.round(size / 1e6)} MB`;
const formatName = (name: string) => {
    const [, year, month, day, hour, minute] = /(\d{4})-(\d\d)-(\d\d)-(\d\d)(\d\d)/.exec(name) ?? [];
    return year ? `${day}.${month}.${year}, ${hour}:${minute} Uhr` : name;
};

// ─── Fertige Aufnahmen ───
const filesOf = (recording: SavedRecording) => [recording.video, recording.data].filter((file): file is File => !!file);
const canShare = (recording: SavedRecording) => !!navigator.canShare?.({ files: filesOf(recording) });
const share = async (recording: SavedRecording) => {
    try { await navigator.share({ files: filesOf(recording) }); } catch (error) {
        if ((error as DOMException)?.name !== 'AbortError') toast.add({ severity: 'error', summary: 'Teilen nicht möglich', detail: 'Bitte Video und Würfe einzeln speichern.', life: 5000 });
    }
};
const remove = async (recording: SavedRecording) => {
    if (!confirm('Video und Würfe dieser Aufnahme von diesem Handy löschen?')) return;
    try {
        await deleteRecording(recording);
    } catch {
        toast.add({ severity: 'error', summary: 'Löschen fehlgeschlagen', life: 5000 });
    }
    refresh();
};

// Nicht aus Versehen verlassen
const warnUnload = (event: BeforeUnloadEvent) => { if (isActive.value) event.preventDefault(); };
onBeforeRouteLeave(() => !isActive.value || confirm(`${isBusy.value ? 'Die Aufnahme' : 'Der Livestream'} läuft noch. Beenden und Seite verlassen?`));

let timer: ReturnType<typeof setInterval> | null = null;
onMounted(() => {
    if (!enabled) return;
    window.addEventListener('beforeunload', warnUnload);
    timer = setInterval(() => { now.value = Date.now(); }, 500);
    refresh();
});
onBeforeUnmount(() => {
    window.removeEventListener('beforeunload', warnUnload);
    if (timer) clearInterval(timer);
    if (streamEnd) clearTimeout(streamEnd);
});
</script>

<style scoped>
.RecordingPage{
    display: flex;
    flex-direction: column;
    gap: 14px;
    max-width: 900px;
    margin: 0 auto;
    padding-bottom: 32px;
    text-align: left;
}
.rc-card{
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 14px;
    border-radius: 16px;
    background: var(--bp-surface);
}
.rc-title{
    margin: 0;
    font-size: 18px;
    font-weight: 800;
    color: var(--bp-text-strong);
}
.rc-text{
    margin: 0;
    font-size: 14px;
    color: var(--bp-text-muted);
}
.rc-warning{
    margin: 0;
    padding-left: 10px;
    border-left: 3px solid #F5A524;
    font-size: 14px;
    color: var(--bp-text-strong);
}
.rc-video{
    position: relative;
    display: flex;
    justify-content: center;
    min-height: 200px;
    border-radius: 16px;
    background: black;
    overflow: hidden;
}
.rc-video video{
    width: 100%;
    max-height: 70vh;
    object-fit: contain;
}
.rc-video-message{
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 16px;
    color: white;
    text-align: center;
}
.rc-badge{
    position: absolute;
    top: 10px;
    left: 10px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 12px;
    border-radius: 999px;
    background: rgba(0, 0, 0, .65);
    color: white;
    font-size: 14px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
}
.rc-badge .rc-dot{ background: #E5484D; }
.rc-dot{
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: white;
}
.rc-status{
    display: flex;
    flex-wrap: wrap;
    gap: 2px 14px;
    font-size: 14px;
    color: var(--bp-text-muted);
}
.rc-status b{ color: var(--bp-text-strong); }
.rc-fields{
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 10px;
}
.rc-field{
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    font-size: 13px;
    font-weight: 700;
    color: var(--bp-text-secondary);
}
.rc-field select{
    width: 100%;
    min-height: 48px;
    padding: 0 12px;
    border: 1px solid var(--bp-border);
    border-radius: 14px;
    background: var(--bp-surface);
    color: var(--bp-text-strong);
    font: inherit;
    font-size: 16px;
}
.rc-field input[type=range]{
    width: 100%;
    height: 44px;
    accent-color: var(--main-color);
}
.rc-stream{
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px;
    border: 1px solid var(--bp-border);
    border-radius: 14px;
}
.rc-button{
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 48px;
    padding: 0 16px;
    border: 1px solid var(--bp-border);
    border-radius: 14px;
    background: var(--bp-surface);
    color: var(--bp-text-strong);
    font: inherit;
    font-size: 15px;
    font-weight: 700;
    text-decoration: none;
    cursor: pointer;
}
.rc-button--record{
    border-color: #C9343A;
    background: #C9343A;
    color: white;
}
.rc-button--live{
    border-color: #C9343A;
    color: #C9343A;
}
.rc-button:disabled{
    opacity: .5;
    cursor: default;
}
.rc-recording{
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-size: 15px;
    color: var(--bp-text-strong);
}
.rc-actions{
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}
</style>

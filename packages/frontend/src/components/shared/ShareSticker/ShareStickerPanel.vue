<template>
    <!-- Story-Overlay: durchsichtige Bilder im Story-Format zum Drueberlegen ueber ein Foto, zum Durchwischen -->
    <div class="ShareStickerPanel">
        <div ref="track" class="ss-track" @scroll.passive="onScroll">
            <div v-for="slide in slides" :key="slide.key" class="ss-slide">
                <div class="ss-preview" :class="`ss-preview--${theme}`" :style="photoUrl ? { backgroundImage: `url(${photoUrl})` } : undefined">
                    <img v-if="slide.url" :src="slide.url" :alt="slide.label" class="ss-image" />
                </div>
                <div class="ss-label">{{ slide.label }}</div>
            </div>
        </div>
        <div class="ss-dots" aria-hidden="true">
            <span v-for="(slide, index) in slides" :key="slide.key" class="ss-dot" :class="{ 'ss-dot--on': index === current }"></span>
        </div>

        <!-- Mit eigenem Foto passt sich die Schriftfarbe von selbst an -->
        <div v-if="!photoUrl" class="ss-segmented" role="radiogroup" aria-label="Schriftfarbe">
            <button type="button" role="radio" :aria-checked="theme === 'light'" @click="theme = 'light'">Helle Schrift</button>
            <button type="button" role="radio" :aria-checked="theme === 'dark'" @click="theme = 'dark'">Dunkle Schrift</button>
        </div>
        <div class="ss-segmented" role="radiogroup" aria-label="Position">
            <button v-for="option in POSITIONS" :key="option.value" type="button" role="radio" :aria-checked="position === option.value" @click="position = option.value">{{ option.label }}</button>
        </div>
        <div class="ss-segmented" role="radiogroup" aria-label="Hintergrund der Schrift">
            <button type="button" role="radio" :aria-checked="!panel" @click="panel = false">Ohne Fläche</button>
            <button type="button" role="radio" :aria-checked="panel" @click="panel = true">Mit Fläche</button>
        </div>
        <div class="ss-photos">
            <!-- capture oeffnet nur auf dem Handy die Kamera, am PC waere es derselbe Dateidialog -->
            <label v-if="hasCamera" class="ss-photo">
                <i class="pi pi-camera"></i> Foto aufnehmen
                <input type="file" accept="image/*" capture="environment" @change="onPhoto" />
            </label>
            <label class="ss-photo">
                <i class="pi pi-image"></i> {{ photoUrl ? 'Anderes Foto' : 'Foto wählen' }}
                <input type="file" accept="image/*" @change="onPhoto" />
            </label>
        </div>
        <div v-if="photoUrl" class="ss-segmented" role="radiogroup" aria-label="Was wird geteilt?">
            <button type="button" role="radio" :aria-checked="includePhoto" @click="includePhoto = true">Mit Foto</button>
            <button type="button" role="radio" :aria-checked="!includePhoto" @click="includePhoto = false">Nur Overlay</button>
        </div>

        <div class="ss-actions">
            <button v-if="canShare" type="button" class="ss-button ss-button--primary" :disabled="busy" @click="share()">
                <i class="pi pi-share-alt"></i> Teilen
            </button>
            <button v-if="canCopy" type="button" class="ss-button" :class="{ 'ss-button--primary': !canShare }" :disabled="busy" @click="copy()">
                <i class="pi pi-copy"></i> Kopieren
            </button>
            <button type="button" class="ss-button" :disabled="busy" @click="download()">
                <i class="pi pi-download"></i> Speichern
            </button>
        </div>
        <div class="ss-hint">{{ message || (withPhotoOn ? 'Foto und Statistik werden zusammen als ein Bild geteilt.' : 'Das Bild ist bis auf die Statistik durchsichtig: in der Insta- oder Snapchat-Story über dein Foto legen und auf volle Größe ziehen.') }}</div>
    </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { buildStickerData } from './stickerData';
import { getThemeForPhoto, loadStickerFonts, renderSticker, toPngBlob, withPhoto, type StickerPosition, type StickerTemplate, type StickerTheme } from './stickerRender';
import { renderStickerChart } from './stickerChart';
import { loadPortraits } from './stickerPortraits';

const props = defineProps<{ match: Match; eloDeltas?: Record<string, number> }>();

const theme = ref<StickerTheme>('light');
const panel = ref(false);
const position = ref<StickerPosition>('bottom');
const POSITIONS: { label: string; value: StickerPosition }[] = [{ label: 'Oben', value: 'top' }, { label: 'Mitte', value: 'middle' }, { label: 'Unten', value: 'bottom' }];

// Eigenes Foto: Hintergrund der Vorschau, auf Wunsch fest im geteilten Bild. Es wird nirgends hochgeladen.
const hasCamera = window.matchMedia('(pointer: coarse)').matches;
const photoUrl = ref('');
const includePhoto = ref(true);
const withPhotoOn = computed(() => !!photoUrl.value && includePhoto.value);
let photo: HTMLImageElement | null = null;
const onPhoto = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // Dasselbe Foto nochmal waehlen soll wieder ein change ausloesen
    input.value = '';
    if (!file) return;
    message.value = '';
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.src = url;
    try {
        await image.decode();
    } catch {
        URL.revokeObjectURL(url);
        message.value = 'Dieses Foto kann der Browser nicht anzeigen. Nimm ein JPG oder PNG.';
        return;
    }
    if (photoUrl.value) URL.revokeObjectURL(photoUrl.value);
    photo = image;
    photoUrl.value = url;
    theme.value = getThemeForPhoto(image, position.value);
};
watch(position, value => { if (photo) theme.value = getThemeForPhoto(photo, value); });
onBeforeUnmount(() => { if (photoUrl.value) URL.revokeObjectURL(photoUrl.value); });
const data = computed(() => buildStickerData(props.match, props.eloDeltas));

type Slide = { key: string; label: string; template: StickerTemplate; playerIndex?: number; url: string };
const slides = ref<Slide[]>([]);
const canvases = new Map<string, HTMLCanvasElement>();

const SLIDE_LIST = (): Omit<Slide, 'url'>[] => [
    { key: 'result', label: 'Endstand', template: 'result' },
    { key: 'curve', label: 'Spielverlauf', template: 'curve' },
    ...data.value.players.map((player, index) => ({ key: `player-${index}`, label: player.name, template: 'player' as const, playerIndex: index })),
    ...(data.value.players.some(player => player.cups.some(Boolean)) ? [{ key: 'cups', label: 'Trefferbild', template: 'cups' as const }] : []),
    { key: 'awards', label: 'Titel', template: 'awards' },
];

// Schnell umgeschaltet: nur der zuletzt gestartete Durchlauf zaehlt
let renderId = 0;
const render = async () => {
    const id = ++renderId;
    const names = data.value.players.map(player => player.name);
    // Becherverlauf: dieselbe Grafik wie im aufgeklappten Spiel, als Bild
    const [chart, portraits] = await Promise.all([renderStickerChart(props.match, theme.value).catch(() => null), loadPortraits(names), loadStickerFonts()]);
    if (id !== renderId) return;
    canvases.clear();
    slides.value = SLIDE_LIST().map(slide => {
        const player = slide.playerIndex !== undefined ? data.value.players[slide.playerIndex] : undefined;
        const canvas = renderSticker(data.value, slide.template, { theme: theme.value, position: position.value, panel: panel.value, player, portrait: player && portraits.get(player.name), chart });
        canvases.set(slide.key, canvas);
        return { ...slide, url: canvas.toDataURL('image/png') };
    });
};
onMounted(render);
watch([theme, position, panel, data], render);

// Aktuelle Vorlage aus der Scroll-Position
const track = ref<HTMLElement | null>(null);
const current = ref(0);
const onScroll = () => {
    if (!track.value) return;
    current.value = Math.round(track.value.scrollLeft / track.value.clientWidth);
};

const busy = ref(false);
const message = ref('');
const canShare = typeof navigator !== 'undefined' && typeof navigator.canShare === 'function'
    && navigator.canShare({ files: [new File([''], 'test.png', { type: 'image/png' })] });
const canCopy = typeof navigator !== 'undefined' && !!navigator.clipboard?.write && typeof ClipboardItem !== 'undefined';

const currentFile = async () => {
    const slide = slides.value[current.value] ?? slides.value[0];
    const overlay = canvases.get(slide.key)!;
    const blob = await toPngBlob(withPhotoOn.value && photo ? withPhoto(overlay, photo) : overlay);
    const name = `bipo-overlay-${slide.key}.png`;
    return { blob, file: new File([blob], name, { type: 'image/png' }), name };
};

const run = async (action: () => Promise<string>) => {
    busy.value = true;
    message.value = '';
    try {
        message.value = await action();
    } catch (error) {
        // Teilen abgebrochen: keine Meldung
        if ((error as Error)?.name !== 'AbortError') message.value = 'Hat nicht geklappt – versuch „Speichern“.';
    } finally {
        busy.value = false;
    }
};

const share = () => run(async () => {
    const { file } = await currentFile();
    await navigator.share({ files: [file] });
    return '';
});

const copy = () => run(async () => {
    // Safari verlangt das Promise direkt im ClipboardItem (sonst geht die Nutzer-Geste verloren)
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': currentFile().then(entry => entry.blob) })]);
    return withPhotoOn.value ? 'Kopiert.' : 'Kopiert – in der Story einfügen (lange tippen → Einfügen) und auf volle Größe ziehen.';
});

const download = () => run(async () => {
    const { blob, name } = await currentFile();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'Gespeichert.';
});
</script>

<style scoped>
.ShareStickerPanel{
    display: flex;
    flex-direction: column;
    gap: 12px;
}
.ss-track{
    display: flex;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
    border-radius: 16px;
}
.ss-track::-webkit-scrollbar{
    display: none;
}
.ss-slide{
    flex: 0 0 100%;
    display: flex;
    flex-direction: column;
    gap: 8px;
    scroll-snap-align: center;
}
/* Vorschau im Story-Format mit Beispiel-"Foto" (oder eigenem Foto) dahinter, damit man die Transparenz sieht */
.ss-preview{
    width: min(100%, calc(52vh * 9 / 16));
    aspect-ratio: 9 / 16;
    margin: 0 auto;
    overflow: hidden;
    border-radius: 16px;
    background-size: cover;
    background-position: center;
}
/* Nur background-image: die Kurzform background wuerde cover und center zuruecksetzen */
.ss-preview--light{
    background-image: radial-gradient(circle at 30% 20%, #5B6B8C 0%, #1E2A44 55%, #0E1424 100%);
}
.ss-preview--dark{
    background-image: radial-gradient(circle at 30% 20%, #FFFFFF 0%, #F3E6CF 55%, #E2CFA9 100%);
}
.ss-image{
    display: block;
    width: 100%;
    height: 100%;
}
.ss-photos{
    display: flex;
    gap: 8px;
}
.ss-photo{
    position: relative;
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 40px;
    border: 1.5px dashed var(--bp-border-strong);
    border-radius: 12px;
    color: var(--bp-text-muted);
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
}
.ss-photo input{
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
}
.ss-label{
    font-size: 14px;
    font-weight: 700;
    text-align: center;
    color: var(--bp-text-strong);
}
.ss-dots{
    display: flex;
    justify-content: center;
    gap: 6px;
    margin-top: -4px;
}
.ss-dot{
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--bp-border-strong);
}
.ss-dot--on{
    background: var(--main-color);
}
.ss-segmented{
    display: flex;
    gap: 4px;
    padding: 4px;
    border-radius: 12px;
    background: var(--page-gray);
}
.ss-segmented button{
    flex: 1;
    min-height: 38px;
    border: none;
    border-radius: 9px;
    background: transparent;
    color: var(--bp-text-muted);
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
}
.ss-segmented button[aria-checked="true"]{
    background: var(--bp-surface);
    color: var(--bp-text-strong);
    box-shadow: 0 1px 2px rgba(0, 0, 0, .1);
}
.ss-actions{
    display: flex;
    gap: 8px;
}
.ss-button{
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 48px;
    border: 1.5px solid var(--bp-border);
    border-radius: 12px;
    background: var(--bp-surface);
    color: var(--bp-text-strong);
    font-size: 15px;
    font-weight: 700;
    cursor: pointer;
}
.ss-button--primary{
    border-color: var(--main-color);
    background: var(--main-color);
    color: white;
}
.ss-button:disabled{
    opacity: .5;
}
.ss-hint{
    font-size: 13px;
    color: var(--bp-text-muted);
    text-align: center;
}
</style>

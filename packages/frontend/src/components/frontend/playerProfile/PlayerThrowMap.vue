<template>
    <!-- Trefferkarte: Tisch von oben aus Sicht des Werfers, Aufprallstellen der Fehlwuerfe und getroffene Becher -->
    <section class="pp-section">
        <div class="pp-section-head">
            <h2 class="pp-section-title">Trefferkarte</h2>
            <span class="tm-count">{{ countLabel }}</span>
        </div>

        <div class="pp-card PlayerThrowMap">
            <div class="tm-switch" role="radiogroup" aria-label="Anzeige">
                <button v-for="option in VIEWS" :key="option.value" type="button" role="radio" :aria-checked="view === option.value" @click="view = option.value">{{ option.label }}</button>
            </div>

            <svg class="tm-map" :viewBox="viewBox" role="img" :aria-label="`Tisch von oben: ${countLabel}`">
                <defs>
                    <radialGradient :id="gradientId">
                        <stop offset="0" stop-color="var(--main-color)" />
                        <stop offset=".45" stop-color="var(--main-color)" stop-opacity=".55" />
                        <stop offset="1" stop-color="var(--main-color)" stop-opacity="0" />
                    </radialGradient>
                    <clipPath :id="clipId"><rect v-bind="table" rx=".14" /></clipPath>
                </defs>
                <rect class="tm-table" v-bind="table" rx=".14" />
                <g v-for="(cup, index) in CUP_SPOTS" :key="index">
                    <circle class="tm-cup" :class="{ 'tm-cup--hit': view !== 'misses' && hits[index] }" :cx="cup.x" :cy="-cup.y" r=".47" :style="cupStyle(index)" />
                </g>
                <g :clip-path="`url(#${clipId})`">
                    <template v-if="showsHeat">
                        <circle v-for="blob in heatBlobs" :key="`${blob.x}:${blob.y}`" :cx="blob.x" :cy="-blob.y" :r="HEAT_RADIUS" :fill="`url(#${gradientId})`" :opacity="blob.opacity" />
                    </template>
                    <circle v-for="(spot, index) in showsHeat ? [] : missSpots" :key="`m${index}`" class="tm-dot" :cx="spot.x" :cy="-spot.y" r=".11" />
                    <circle v-for="(spot, index) in bounceSpots" :key="`b${index}`" class="tm-dot tm-dot--bounce" :cx="spot.x" :cy="-spot.y" r=".11" />
                </g>
                <template v-if="view !== 'misses'">
                    <template v-for="(cup, index) in CUP_SPOTS" :key="index">
                        <text v-if="hits[index]" class="tm-hits" :x="cup.x" :y="-cup.y">{{ hits[index] }}</text>
                    </template>
                </template>
            </svg>
            <div class="tm-thrower">▲ Blick des Werfers</div>

            <div class="tm-legend">
                <span v-if="view !== 'misses'"><i class="tm-key tm-key--hit"></i>getroffener Becher</span>
                <span v-if="view !== 'hits'"><i class="tm-key tm-key--miss"></i>Fehlwurf aufgekommen</span>
                <span v-if="bounceSpots.length"><i class="tm-key tm-key--bounce"></i>Bouncer aufgekommen</span>
            </div>

            <!-- Filter: jede Zeile eine Auswahl, alle zusammen gelten -->
            <div v-for="group in FILTERS" :key="group.key" class="tm-filter" role="radiogroup" :aria-label="group.label">
                <span class="tm-filter-label">{{ group.label }}</span>
                <div class="tm-switch">
                    <button v-for="option in group.options" :key="option.label" type="button" role="radio" :aria-checked="filter[group.key] === option.value" @click="setFilter(group.key, option.value)">{{ option.label }}</button>
                </div>
            </div>

            <div v-if="facts.length" class="tm-facts">
                <span v-for="fact in facts" :key="fact">{{ fact }}</span>
            </div>
        </div>
    </section>
</template>

<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { CUP_SPOTS } from '@/components/frontend/biPoKnecht/knechtQuadrants';
import { HEAT_RADIUS, MAP_BACK, MAP_SIZE, MIN_HEAT_SPOTS, RECENT_GAMES, filterThrows, getHeatBlobs, getHitCounts, getMissTendency, isOnMap, type PlayerThrow, type ThrowFilter, type ThrowView } from './playerHeatmap';

const props = defineProps<{ throws: PlayerThrow[] }>();

const VIEWS: { label: string; value: ThrowView }[] = [{ label: 'Beides', value: 'all' }, { label: 'Treffer', value: 'hits' }, { label: 'Daneben', value: 'misses' }];
const FILTERS: { key: keyof ThrowFilter; label: string; options: { label: string; value: ThrowFilter[keyof ThrowFilter] }[] }[] = [
    { key: 'recent', label: 'Spiele', options: [{ label: 'Alle', value: false }, { label: `Letzte ${RECENT_GAMES}`, value: true }] },
    { key: 'standing', label: 'Becher', options: [{ label: 'Alle', value: 'all' }, { label: '10–7', value: 'many' }, { label: '6–4', value: 'some' }, { label: '3–1', value: 'few' }] },
    { key: 'kind', label: 'Wurf', options: [{ label: 'Alle', value: 'all' }, { label: 'Direkt', value: 'direct' }, { label: 'Bouncer', value: 'bouncer' }, { label: 'Kante', value: 'edge' }] },
];

const view = ref<ThrowView>('all');
const filter = ref<ThrowFilter>({ recent: false, standing: 'all', kind: 'all' });
const setFilter = (key: keyof ThrowFilter, value: ThrowFilter[keyof ThrowFilter]) => { filter.value = { ...filter.value, [key]: value } as ThrowFilter; };

const id = useId();
const gradientId = `tm-heat-${id}`;
const clipId = `tm-table-${id}`;
const table = { x: -MAP_SIZE / 2, y: -MAP_BACK, width: MAP_SIZE, height: MAP_SIZE };
const viewBox = `${table.x - .04} ${table.y - .04} ${MAP_SIZE + .08} ${MAP_SIZE + .08}`;

const shown = computed(() => filterThrows(props.throws, filter.value));
const hitThrows = computed(() => shown.value.filter(entry => entry.result === 'hit'));
const misses = computed(() => shown.value.filter(entry => entry.result === 'miss'));
const airballs = computed(() => shown.value.filter(entry => entry.result === 'airball'));

const hits = computed(() => getHitCounts(shown.value));
const maxHits = computed(() => Math.max(1, ...hits.value));
const cupStyle = (index: number) => ({ '--share': `${Math.round(20 + hits.value[index] / maxHits.value * 70)}%` });

const missSpots = computed(() => view.value === 'hits' ? [] : misses.value.map(entry => entry.spot!).filter(isOnMap));
const outside = computed(() => view.value === 'hits' ? 0 : misses.value.length - missSpots.value.length);
const showsHeat = computed(() => missSpots.value.length >= MIN_HEAT_SPOTS);
const heatBlobs = computed(() => showsHeat.value ? getHeatBlobs(missSpots.value) : []);
// Wo getroffene Bouncer aufkamen: nur auf Wunsch, sonst wird die Karte unuebersichtlich
const bounceSpots = computed(() => view.value === 'misses' || filter.value.kind !== 'bouncer' ? []
    : hitThrows.value.flatMap(entry => entry.spot && isOnMap(entry.spot) ? [entry.spot] : []));

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const countLabel = computed(() => [
    ...(view.value !== 'misses' ? [`${hitThrows.value.length} Treffer`] : []),
    ...(view.value !== 'hits' ? [plural(misses.value.length, 'Fehlwurf', 'Fehlwürfe')] : []),
].join(' · '));

const facts = computed(() => {
    if (view.value === 'hits') return [];
    const left = airballs.value.filter(entry => entry.side === 'links').length;
    const right = airballs.value.filter(entry => entry.side === 'rechts').length;
    return [
        getMissTendency(misses.value),
        airballs.value.length ? plural(airballs.value.length, 'Airball', 'Airballs') + (left || right ? ` (${left} links, ${right} rechts)` : '') : null,
        outside.value ? `${plural(outside.value, 'Fehlwurf', 'Fehlwürfe')} außerhalb der Karte` : null,
    ].filter((fact): fact is string => !!fact);
});
</script>

<style scoped>
.PlayerThrowMap{
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px;
}
.tm-count{
    font-size: 12px;
    color: var(--bp-text-muted);
}
.tm-switch{
    display: flex;
    flex: 1;
    gap: 2px;
    min-width: 0;
    padding: 3px;
    border-radius: 10px;
    background: var(--page-gray);
}
.tm-switch button{
    flex: 1;
    min-width: 0;
    min-height: 32px;
    padding: 4px 2px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--bp-text-muted);
    font-size: 12px;
    font-weight: 700;
    white-space: nowrap;
    cursor: pointer;
}
.tm-switch button[aria-checked="true"]{
    background: var(--bp-surface);
    color: var(--bp-text-strong);
    box-shadow: 0 1px 2px rgba(0, 0, 0, .1);
}
.tm-map{
    align-self: center;
    width: 100%;
    max-width: 340px;
}
.tm-table{
    fill: var(--bp-fill-soft);
    stroke: var(--bp-border);
    stroke-width: .04;
}
.tm-cup{
    fill: var(--bp-surface);
    stroke: var(--bp-text-muted);
    stroke-opacity: .45;
    stroke-width: .05;
}
.tm-cup--hit{
    fill: color-mix(in srgb, var(--bp-success) var(--share), var(--bp-surface));
    stroke: var(--bp-success);
    stroke-opacity: 1;
}
/* Kontur in Flaechenfarbe: die Zahl bleibt auch auf kraeftigem Gruen oder unter der Heatmap lesbar */
.tm-hits{
    fill: var(--bp-text-strong);
    stroke: var(--bp-surface);
    stroke-width: .1;
    stroke-linejoin: round;
    paint-order: stroke;
    font-size: .38px;
    font-weight: 800;
    text-anchor: middle;
    dominant-baseline: central;
}
.tm-dot{
    fill: var(--main-color);
    stroke: var(--bp-surface);
    stroke-width: .03;
}
.tm-dot--bounce{ fill: var(--bp-success); }
.tm-thrower{
    margin-top: -6px;
    text-align: center;
    font-size: 11px;
    color: var(--bp-text-muted);
}
.tm-legend{
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 4px 14px;
    font-size: 12px;
    color: var(--bp-text-muted);
}
.tm-key{
    display: inline-block;
    width: 9px;
    height: 9px;
    margin-right: 5px;
    border-radius: 50%;
}
.tm-key--hit{ background: color-mix(in srgb, var(--bp-success) 60%, var(--bp-surface)); outline: 1.5px solid var(--bp-success); }
.tm-key--miss{ background: var(--main-color); }
.tm-key--bounce{ background: var(--bp-success); }
.tm-filter{
    display: flex;
    align-items: center;
    gap: 8px;
}
.tm-filter-label{
    flex: 0 0 48px;
    font-size: 12px;
    color: var(--bp-text-muted);
}
.tm-facts{
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 13px;
    color: var(--bp-text-secondary);
}
</style>

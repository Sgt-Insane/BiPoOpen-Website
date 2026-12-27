<script setup lang="ts">
import type { TournamentSettings } from '@bipo/shared';

// Fester Schluessel: Der Wechsel des Reiters laedt nicht neu
definePageMeta({ key: ({ params }) => `tournament-${String(params.tournament)}`, isGray: true });

const route = useRoute();
const slug = getTournamentSlug(String(route.params.tournament));
const { data: competitions } = await useCompetitions();
// Hier landet jede Adresse, die es sonst nicht gibt
if (!competitions.value.some(({ type, slug: other }) => type === 'tournament' && other === slug)) throw createError({ statusCode: 404, fatal: true });
const { data, refresh } = await useCompetition(slug);
if (!data.value) throw createError({ statusCode: 500, message: 'Das Turnier konnte nicht geladen werden.', fatal: true });

const competition = computed(() => data.value!.detail.competition);
const settings = computed(() => competition.value.settings as TournamentSettings);

// Die Adressen bleiben wie auf der alten Seite
type View = 'Gruppenphase' | 'K.o.Phase' | 'MVP' | 'Fotos';
const views = computed(() => [
    { value: 'Gruppenphase' as const, label: 'Gruppenphase' }, { value: 'K.o.Phase' as const, label: 'K.o.-Phase' },
    ...settings.value.trackPlayerShots ? [{ value: 'MVP' as const, label: 'MVP' }] : [],
    ...hasPhotos(slug) ? [{ value: 'Fotos' as const, label: 'Fotos' }] : [],
]);
const view = computed<View>({
    get: () => views.value.find(({ value }) => value.toLowerCase() === String(route.params.view ?? '').toLowerCase())?.value ?? 'Gruppenphase',
    set: value => navigateTo(`${getTournamentPath(slug)}/${value}`, { replace: true }),
});

const topNames = computed(() => data.value!.standings.ranking.slice(0, 3).map(id => data.value!.detail.teams.find(team => team.id === id)?.name));
// Am Turniertag kommen die Ergebnisse von selbst
const isLive = computed(() => !topNames.value.length && competition.value.date?.getFullYear() === new Date().getFullYear());
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => { timer = setInterval(() => { if (isLive.value && !document.hidden) void refresh(); }, 60_000); });
onBeforeUnmount(() => clearInterval(timer));

usePageMeta(() => (view.value === 'Gruppenphase' ? competition.value.name : `${competition.value.name}, ${views.value.find(({ value }) => value === view.value)!.label}`), () => {
    const [first, second, third] = topNames.value;
    const teams = `${data.value!.detail.teams.length} Teams`;
    return first ? `${teams} · Sieger: ${first} · 2. ${second}${third ? ` · 3. ${third}` : ''}` : `${teams} · Gruppen, Spielplan und Ergebnisse`;
});
</script>

<template>
    <div v-if="data">
        <h1 class="bp-title title bp-white-band bp-white-band--top">{{ competition.name }}</h1>
        <div class="bar bp-white-band"><UnderlineTabs v-model="view" :options="views" label="Ansicht" /></div>
        <TournamentGroups v-if="view === 'Gruppenphase'" :data="data" @changed="refresh()" />
        <TournamentBracket v-else-if="view === 'K.o.Phase'" :data="data" @changed="refresh()" />
        <TournamentMvp v-else-if="view === 'MVP'" :games="data.games" />
        <TournamentPhotos v-else :slug="slug" :name="competition.name" />
    </div>
</template>

<style scoped>
.title{
    padding: 10px 0 8px;
}
.bar{
    position: sticky;
    z-index: 4;
    top: var(--app-header-height);
}
</style>

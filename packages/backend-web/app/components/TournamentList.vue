<script setup lang="ts">
const emit = defineEmits<{ done: [] }>();
const api = useApi();
const route = useRoute();

const { data, status } = useAsyncData('tournament-list', async () => (await unwrap(api.competitions.get()))
    // 2021 ist nur mit Platzhaltern erfasst und zaehlt nicht
    .filter(({ slug, isRanked }) => isRanked && slug.startsWith('weck-bipo-open-'))
    .map(({ slug, winnerName }) => ({ path: getTournamentPath(slug), winnerName }))
    .sort((a, b) => b.path.localeCompare(a.path)), { server: false });

const today = new Date();
today.setHours(0, 0, 0, 0);
const daysLeft = Math.round((NEXT_TOURNAMENT.date.getTime() - today.getTime()) / 86_400_000);
const dateLabel = NEXT_TOURNAMENT.date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const isNextOpen = computed(() => !data.value?.some(({ path }) => path === `/${NEXT_TOURNAMENT.year}`));
const isActive = (path: string) => route.path === path || route.path.startsWith(`${path}/`);
</script>

<template>
    <div class="list">
        <div v-if="daysLeft > 0 && isNextOpen" class="row">
            <span class="main">
                <span class="year">{{ NEXT_TOURNAMENT.year }}</span>
                <span class="sub">Nächstes Turnier · {{ dateLabel }} · Teams folgen</span>
            </span>
            <span class="badge">in {{ daysLeft }} {{ daysLeft === 1 ? 'Tag' : 'Tagen' }}</span>
        </div>

        <h3 class="bp-section-title label">Frühere Turniere: Teams, Spielplan, Fotos</h3>
        <p v-if="status === 'error'" class="bp-empty">Die Turniere konnten nicht geladen werden.</p>
        <p v-else-if="!data" class="bp-empty">Turniere werden geladen …</p>
        <NuxtLink v-for="{ path, winnerName } in data" :key="path" :to="path" class="row" :class="{ 'is-active': isActive(path) }" @click="emit('done')">
            <span class="main">
                <span class="year">{{ path.slice(1) }}</span>
                <span v-if="winnerName" class="sub">Sieger: {{ winnerName }}</span>
            </span>
            <i class="pi" :class="isActive(path) ? 'pi-check' : 'pi-angle-right'" />
        </NuxtLink>
    </div>
</template>

<style scoped>
.list{
    border-top: 1px solid var(--bp-border);
}
.row{
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 20px;
    border-bottom: 1px solid var(--bp-border);
    color: var(--bp-text-muted);
    text-decoration: none;
}
a.row:hover{
    background: var(--bp-surface-soft);
}
.label{
    padding: 14px 20px 6px;
}
.main{
    display: flex;
    flex-direction: column;
}
.year{
    color: var(--bp-text-strong);
    font-size: 16px;
    font-weight: 700;
}
.sub{
    font-size: 12px;
}
.badge{
    padding: 3px 10px;
    border-radius: 999px;
    background: var(--bp-primary-weak);
    color: var(--bp-primary-text);
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
}
.pi{
    font-size: 14px;
}
.is-active,
a.is-active:hover{
    background: var(--bp-primary-faint);
}
.is-active .year,
.is-active .pi{
    color: var(--main-color);
}
</style>

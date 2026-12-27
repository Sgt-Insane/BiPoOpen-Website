<script setup lang="ts">
const emit = defineEmits<{ done: [] }>();
const { data: players, status } = usePlayers();
const query = ref('');
const field = useTemplateRef<{ $el: HTMLElement }>('field');
onMounted(() => field.value?.$el.querySelector('input')?.focus());

// Leere Suche: die aktivsten Spieler
const isSearching = computed(() => !!query.value.trim());
const results = computed(() => rankPlayers(players.value, query.value).slice(0, isSearching.value ? 30 : 15));

const openFirst = async () => {
    const [first] = results.value;
    if (!isSearching.value || !first) return;
    emit('done');
    await navigateTo(getPlayerPath(first));
};
</script>

<template>
    <div>
        <SearchField ref="field" v-model="query" placeholder="Name eingeben …" class="field" @keydown.enter.prevent="openFirst" />
        <p v-if="status === 'error'" class="bp-empty">Die Spieler konnten nicht geladen werden.</p>
        <p v-else-if="!players.length" class="bp-empty">Spieler werden geladen …</p>
        <template v-else>
            <h3 class="bp-section-title label">{{ isSearching ? 'Treffer' : 'Aktivste Spieler' }}</h3>
            <p v-if="!results.length" class="bp-empty">Kein Spieler gefunden</p>
            <div v-else class="list">
                <NuxtLink v-for="player in results" :key="player.id" :to="getPlayerPath(player)" class="row" @click="emit('done')">
                    <PlayerAvatar :name="player.name" :imageId="player.imageId" />
                    <span v-fit-text class="name">{{ player.name }}</span>
                    <span v-if="player.elo" class="bp-tag">{{ player.elo.rating }}</span>
                    <span class="count">{{ formatGameCount(player.gameCount) }}</span>
                    <i class="pi pi-angle-right" />
                </NuxtLink>
            </div>
        </template>
    </div>
</template>

<style scoped>
.field{
    margin: 0 1.25rem 12px;
}
.label{
    padding: 4px 20px 6px;
}
.list{
    border-top: 1px solid var(--bp-border);
}
.row{
    --avatar-size: 34px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 20px;
    border-bottom: 1px solid var(--bp-border);
    color: var(--bp-text-strong);
    text-decoration: none;
}
.row:hover{
    background: var(--bp-surface-soft);
}
.name{
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-size: 15px;
    font-weight: 600;
    white-space: nowrap;
}
.count{
    color: var(--bp-text-muted);
    font-size: 12px;
    white-space: nowrap;
}
.row .pi{
    color: var(--bp-text-faint);
    font-size: 14px;
}
</style>

<script setup lang="ts">
definePageMeta({ isGray: true });
usePageMeta('Neuigkeiten', `Neu in Version ${RELEASES[0]!.version}: ${RELEASES[0]!.title}`, { icon: 'news', text: RELEASES[0]!.title });

const formatDate = (date: string) => date.split('-').reverse().join('.');
</script>

<template>
    <div class="Neuigkeiten">
        <PageHeader title="Neuigkeiten" subtitle="Was sich auf der Seite und im BiPo Knecht geändert hat." />
        <article v-for="{ version, date, title, notes, details } in RELEASES" :key="version" class="bp-card release">
            <header>
                <span class="version">v{{ version }}</span>
                <h2>{{ title }}</h2>
                <time :datetime="date">{{ formatDate(date) }}</time>
            </header>
            <ul><li v-for="note in notes" :key="note">{{ note }}</li></ul>
            <details v-if="details?.length">
                <summary>{{ details.length === 1 ? '1 Kleinigkeit' : `${details.length} Kleinigkeiten` }}<i class="pi pi-chevron-down" /></summary>
                <ul><li v-for="detail in details" :key="detail">{{ detail }}</li></ul>
            </details>
        </article>
    </div>
</template>

<style scoped>
.Neuigkeiten{
    display: flex;
    flex-direction: column;
    gap: 18px;
    max-width: 640px;
    margin: 0 auto;
}
.Neuigkeiten > .PageHeader{
    margin-bottom: 0;
}
.release{
    padding: 14px 16px;
}
header{
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px;
}
.version{
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--bp-primary-weak);
    color: var(--main-color);
    font-size: 12px;
    font-weight: 800;
}
h2{
    flex: 1;
    margin: 0;
    color: var(--bp-text-strong);
    font-size: 17px;
    font-weight: 800;
}
time{
    color: var(--bp-text-muted);
    font-size: 12px;
}
ul{
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 10px 0 0;
    padding-left: 18px;
    color: var(--bp-text);
    font-size: 14px;
    line-height: 1.45;
}
summary{
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-top: 12px;
    padding: 6px 12px;
    border-radius: 999px;
    background: var(--bp-fill-soft);
    color: var(--bp-text-secondary);
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
}
summary::-webkit-details-marker{
    display: none;
}
summary:hover{
    background: var(--bp-fill);
}
summary .pi{
    font-size: 11px;
}
details[open] summary .pi{
    transform: rotate(180deg);
}
details ul{
    color: var(--bp-text-secondary);
    font-size: 13px;
}
</style>

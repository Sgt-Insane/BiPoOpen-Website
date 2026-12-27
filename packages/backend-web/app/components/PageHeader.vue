<script setup lang="ts">
// Kopf fuer Seiten, die nicht in der Navigation stehen: Zurueck-Pfeil und Titel
defineProps<{ title: string; subtitle?: string }>();
const router = useRouter();
// Direkt aufgerufener Link: ohne Vorgaenger zur Startseite
const goBack = () => (window.history.state?.back ? router.back() : navigateTo('/'));
</script>

<template>
    <div class="PageHeader">
        <div class="row">
            <button type="button" class="back" aria-label="Zurück" @click="goBack"><i class="pi pi-chevron-left" /></button>
            <h1 class="bp-title">{{ title }}</h1>
            <slot name="actions" />
        </div>
        <p v-if="subtitle" class="bp-subtitle">{{ subtitle }}</p>
    </div>
</template>

<style scoped>
.PageHeader{
    margin: 4px 0 16px;
}
.row{
    display: flex;
    align-items: center;
    gap: 6px;
}
.back{
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    margin-left: -8px;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--bp-text-strong);
}
.back:hover{
    background: var(--bp-fill);
}
.bp-subtitle{
    margin-left: 30px;
}
</style>

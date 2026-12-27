<script setup lang="ts">
// Platzhalter fuer das Grundgeruest, bis die echten Seiten umgezogen sind
defineProps<{ title: string }>();

const api = useApi();
const { data, error } = await useAsyncData('health', async () => {
    const response = await api.health.get();
    if (response.error) throw response.error;
    return response.data;
});
</script>

<template>
    <main>
        <h1>{{ title }}</h1>
        <p v-if="data">API: {{ data.status }}</p>
        <p v-else-if="error">API nicht erreichbar</p>
        <nav>
            <a href="/">Webseite</a> · <a href="/Knecht/">Knecht</a> · <a href="/admin/">Admin</a>
        </nav>
    </main>
</template>

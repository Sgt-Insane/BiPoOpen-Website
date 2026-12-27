<script setup lang="ts">
const { canInstall, install } = usePwaInstall();
</script>

<template>
    <footer class="AppFooter">
        <button v-if="canInstall" type="button" class="install" @click="install"><i class="pi pi-download" />App installieren</button>
        <a class="insta" href="https://www.instagram.com/bipoopen" target="_blank" rel="noopener"><i class="pi pi-instagram" />@bipoopen</a>
        <nav class="links" aria-label="Weitere Seiten">
            <NuxtLink class="link" to="/Neuigkeiten">Neuigkeiten</NuxtLink>
            <NuxtLink class="link" to="/Impressum">Impressum</NuxtLink>
            <NuxtLink class="link" to="/Datenschutz">Datenschutz</NuxtLink>
        </nav>
    </footer>
</template>

<style scoped>
.AppFooter{
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 18px;
    width: 90%;
    max-width: 600px;
    margin: 0 auto;
    padding: 24px 0 30px;
    border-top: 1px solid var(--bp-border);
}
.install{
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    width: 100%;
    padding: 12px;
    border: 1px solid var(--main-color);
    border-radius: 12px;
    background: var(--bp-surface);
    color: var(--main-color);
    font-size: 15px;
    font-weight: 700;
}
.insta{
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 16px;
    border: 1px solid var(--bp-border);
    border-radius: 999px;
    background: var(--bp-surface);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.05);
    color: var(--bp-text-strong);
    font-size: 14px;
    font-weight: 600;
    text-decoration: none;
}
.insta:hover{
    border-color: var(--bp-border-strong);
}
.links{
    display: flex;
    gap: 20px;
}
.link{
    color: var(--bp-text-muted);
    font-size: 13px;
    text-decoration: none;
}
.link:hover{
    color: var(--main-color);
}
</style>

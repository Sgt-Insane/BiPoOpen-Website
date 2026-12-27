<script setup lang="ts">
defineProps<{ status: 'needsInstall' | 'denied' | 'unsupported' }>();
const { host } = useRequestURL();
</script>

<template>
    <!-- iPhone in Safari: Nachrichten gibt es erst als App -->
    <div v-if="status === 'needsInstall'">
        <div class="hint"><span aria-hidden="true">📱</span><div><b>Auf dem iPhone nur in der App</b>Apple erlaubt Benachrichtigungen nur, wenn die Seite auf dem Home-Bildschirm liegt. Dauert 10 Sekunden:</div></div>
        <ol class="bp-card">
            <li>In Safari auf <b>Teilen</b> tippen <i class="pi pi-upload" /></li>
            <li><b>Zum Home-Bildschirm</b> wählen <i class="pi pi-plus" /></li>
            <li>Die App über das neue Symbol öffnen und hier einschalten <img src="/pwa-icon-192.png" alt=""></li>
        </ol>
    </div>
    <div v-else class="bp-card message">
        <i class="pi" :class="status === 'denied' ? 'pi-lock' : 'pi-bell-slash'" />
        <div v-if="status === 'denied'"><b>Benachrichtigungen sind blockiert</b>Erlaube sie in den Einstellungen deines Browsers für {{ host }} und lade die Seite neu.</div>
        <div v-else><b>Dein Browser kann keine Benachrichtigungen</b>Probier es mit Chrome, Edge oder Firefox, auf dem iPhone mit der App vom Home-Bildschirm.</div>
    </div>
</template>

<style scoped>
.hint,
.message{
    display: flex;
    gap: 12px;
    padding: 14px;
    color: var(--bp-text-muted);
    font-size: 13px;
    line-height: 1.4;
}
.hint{
    border-radius: 16px;
    background: var(--bp-warn-weak);
    color: var(--bp-warn-text);
}
.hint span{
    font-size: 26px;
    line-height: 1;
}
.hint b,
.message b{
    display: block;
    color: var(--bp-text-strong);
    font-size: 15px;
}
.message .pi{
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border-radius: 10px;
    background: var(--bp-primary-weak);
    color: var(--main-color);
}
ol{
    margin: 16px 0 0;
    padding: 0;
    list-style: none;
    counter-reset: step;
}
li{
    display: flex;
    align-items: center;
    gap: 5px;
    min-height: 60px;
    padding: 12px 14px;
    color: var(--bp-text-strong);
    font-size: 14px;
    counter-increment: step;
}
li + li{
    border-top: 1px solid var(--bp-border);
}
li::before{
    content: counter(step);
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    margin-right: 7px;
    border-radius: 50%;
    background: var(--bp-inverse-bg);
    color: var(--bp-inverse-text);
    font-size: 12px;
    font-weight: 800;
}
li .pi{
    margin-left: auto;
    padding: 10px;
    border-radius: 10px;
    background: var(--bp-info-weak);
    color: var(--bp-info);
}
li img{
    width: 36px;
    height: 36px;
    margin-left: auto;
    border-radius: 10px;
}
</style>

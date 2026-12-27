<template>
    <div class="Developer">
        <!-- Titel ohne Zurueck: wer auf „Neuigkeiten“ öfter als 7× tippt, trifft sonst gleich wieder „Entwickler“ und ist raus -->
        <PageHeader title="Entwickler" subtitle="Neue Funktionen auf der echten Seite testen, bevor sie für alle sichtbar sind. Gilt nur auf diesem Gerät." @titleClick="() => {}"/>
        <div class="dv-content">
            <!-- Entwicklermodus an/aus -->
            <section class="dv-card">
                <!-- Tipp auf die Beschriftung schaltet wie der Schalter selbst -->
                <div class="dv-row">
                    <div class="dv-row-text dv-row-text--toggle" @click="setDevMode(!devState.enabled)">
                        <div class="dv-row-title">Entwicklermodus</div>
                        <div class="dv-row-sub">{{ devState.enabled ? 'An – Features in Arbeit sind sichtbar' : 'Aus – du siehst die Seite wie alle anderen' }}</div>
                    </div>
                    <button type="button" role="switch" class="dv-switch" :aria-checked="devState.enabled" aria-label="Entwicklermodus" @click="setDevMode(!devState.enabled)"></button>
                </div>
            </section>

            <!-- Features -->
            <section class="dv-card">
                <h2 class="dv-card-title">Features in Arbeit</h2>
                <div v-if="!features.length" class="dv-row-sub">Gerade ist nichts in Arbeit, alles ist für alle freigegeben.</div>
                <div v-for="feature in features" :key="feature.key" class="dv-row dv-row--feature">
                    <div class="dv-row-text" :class="{ 'dv-row-text--toggle': devState.enabled }"
                        @click="devState.enabled && setFeature(feature.key, !feature.on)">
                        <div class="dv-row-title">{{ feature.title }}</div>
                        <div class="dv-row-sub">{{ feature.description }}</div>
                        <span class="dv-chip">In Arbeit · geplant für v{{ feature.release }}</span>
                    </div>
                    <button
                        type="button"
                        role="switch"
                        class="dv-switch"
                        :aria-checked="feature.on"
                        :disabled="!devState.enabled"
                        :aria-label="feature.title"
                        @click="setFeature(feature.key, !feature.on)"
                    ></button>
                </div>
            </section>

            <!-- Update-Push -->
            <section class="dv-card">
                <h2 class="dv-card-title">Update-Push</h2>
                <div class="dv-row-sub">So sieht die Benachrichtigung aus, die nach dem Deploy an alle mit „Updates“ geht.</div>
                <div class="dv-segmented" role="radiogroup" aria-label="Version">
                    <button
                        v-for="release in releases"
                        :key="release.version"
                        type="button"
                        role="radio"
                        :aria-checked="release.version === selectedVersion"
                        @click="selectedVersion = release.version"
                    >v{{ release.version }}<template v-if="release.draft"> · Entwurf</template></button>
                </div>

                <div v-if="push" class="dv-notification">
                    <img src="/pwa-icon-192.png" alt="" class="dv-notification-icon" />
                    <div class="dv-notification-body">
                        <div class="dv-notification-app">Weck BiPo Open · jetzt</div>
                        <div class="dv-notification-title">{{ push.title }}</div>
                        <div class="dv-notification-text">{{ push.body }}</div>
                    </div>
                </div>

                <div v-if="selected" class="dv-push-status">
                    <template v-if="selected.draft">Entwurf: kein Push. Verschickt wird er, sobald bei v{{ selected.version }} in releases.json „draft“ entfernt und gemergt wird.</template>
                    <template v-else-if="selected.push === false">Ohne Push veröffentlicht („push“: false in releases.json).</template>
                    <template v-else-if="selected.version === latestPublished?.version">Wird beim nächsten Deploy einmal verschickt (falls noch nicht geschehen).</template>
                    <template v-else>Ältere Version – wurde bereits angekündigt oder wird übersprungen.</template>
                </div>

                <button type="button" class="dv-button" :disabled="!push" @click="sendTestPush()">
                    <i class="pi pi-bell"></i> Test-Push an dieses Gerät
                </button>
                <div v-if="testMessage" class="dv-row-sub">{{ testMessage }}</div>
            </section>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PageHeader from '@/components/shared/PageHeader.vue';
import { useGrayPage } from '@/components/shared/useGrayPage';
import {
    FEATURES, buildReleasePush, devState, draftReleases, isFeatureToggledOn, isReleased, publishedReleases,
    setDevMode, setFeature, type FeatureKey,
} from '@/util/featureFlags';

useGrayPage();

// Nur was noch in Arbeit ist: Freigegebenes laesst sich nicht mehr schalten
const features = computed(() => (Object.keys(FEATURES) as FeatureKey[]).filter(key => !isReleased(key)).map(key => ({
    key,
    ...FEATURES[key],
    on: devState.enabled && isFeatureToggledOn(key),
})));

// Neueste zuerst: Entwuerfe, dann die zuletzt veroeffentlichte Version
const latestPublished = publishedReleases.at(-1);
const releases = [...[...draftReleases].reverse(), ...(latestPublished ? [latestPublished] : [])];
const selectedVersion = ref(releases[0]?.version ?? '');
const selected = computed(() => releases.find(release => release.version === selectedVersion.value));
const push = computed(() => selected.value ? buildReleasePush(selected.value) : null);

// Lokale Benachrichtigung mit denselben Daten wie der echte Push (ohne Server, nur dieses Geraet)
const testMessage = ref('');
const sendTestPush = async () => {
    if (!push.value) return;
    testMessage.value = '';
    if (!('Notification' in window)) {
        testMessage.value = 'Dieser Browser kann keine Benachrichtigungen anzeigen.';
        return;
    }
    const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
    if (permission !== 'granted') {
        testMessage.value = 'Benachrichtigungen sind für diese Seite blockiert.';
        return;
    }
    const { title, body, url, tag } = push.value;
    const options: NotificationOptions = { body, icon: '/pwa-icon-192.png', badge: '/push-badge.png', tag: `test-${tag}`, data: { url } };
    const registration = 'serviceWorker' in navigator
        ? await Promise.race([navigator.serviceWorker.ready, new Promise<null>(resolve => setTimeout(() => resolve(null), 2000))])
        : null;
    if (registration) await registration.showNotification(title, options);
    else new Notification(title, options);
    testMessage.value = 'Gesendet – schau in deine Benachrichtigungen.';
};
</script>

<style scoped>
.Developer{
    max-width: 640px;
    margin: 0 auto;
    padding: 8px 0 32px;
}
.dv-content{
    display: flex;
    flex-direction: column;
    gap: 14px;
}
.dv-card{
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    border-radius: 16px;
    background: var(--bp-surface);
    box-shadow: 0 1px 2px rgba(16, 24, 40, .06);
}
.dv-card-title{
    margin: 0;
    font-size: 17px;
    font-weight: 800;
    color: var(--bp-text-strong);
}
.dv-row{
    display: flex;
    align-items: center;
    gap: 12px;
}
.dv-row--feature{
    align-items: flex-start;
    padding-top: 12px;
    border-top: 1px solid var(--bp-border);
}
.dv-row-text--toggle{
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
}
.dv-row-text{
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: flex-start;
    gap: 3px;
    min-width: 0;
}
.dv-row-title{
    font-size: 15px;
    font-weight: 700;
    color: var(--bp-text-strong);
}
.dv-row-sub{
    font-size: 13px;
    color: var(--bp-text-muted);
}
.dv-chip{
    margin-top: 4px;
    padding: 2px 8px;
    border-radius: 999px;
    background: #FFF4DB;
    color: #9A6400;
    font-size: 11px;
    font-weight: 700;
}
.dv-switch{
    position: relative;
    flex-shrink: 0;
    width: 48px;
    height: 28px;
    padding: 0;
    border: none;
    border-radius: 999px;
    background: var(--bp-border-strong);
    transition: background .2s ease;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
}
.dv-switch::after{
    content: '';
    position: absolute;
    top: 3px;
    left: 3px;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: var(--bp-surface);
    box-shadow: 0 1px 3px rgba(0, 0, 0, .2);
    transition: transform .2s ease;
}
.dv-switch[aria-checked="true"]{
    background: var(--main-color);
}
.dv-switch[aria-checked="true"]::after{
    transform: translateX(20px);
}
.dv-switch:disabled{
    opacity: .45;
    cursor: default;
}
.dv-segmented{
    display: flex;
    gap: 4px;
    padding: 4px;
    border-radius: 12px;
    background: var(--page-gray);
}
.dv-segmented button{
    flex: 1;
    min-height: 36px;
    border: none;
    border-radius: 9px;
    background: transparent;
    color: var(--bp-text-muted);
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
}
.dv-segmented button[aria-checked="true"]{
    background: var(--bp-surface);
    color: var(--bp-text-strong);
    box-shadow: 0 1px 2px rgba(0, 0, 0, .1);
}
/* Nachbau einer Handy-Benachrichtigung */
.dv-notification{
    display: flex;
    gap: 12px;
    padding: 12px 14px;
    border-radius: 20px;
    background: #2B2D31;
    color: white;
    box-shadow: 0 6px 20px rgba(0, 0, 0, .18);
}
.dv-notification-icon{
    flex-shrink: 0;
    width: 38px;
    height: 38px;
    border-radius: 9px;
}
.dv-notification-body{
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
}
.dv-notification-app{
    font-size: 12px;
    color: #A9ACB3;
}
.dv-notification-title{
    font-size: 15px;
    font-weight: 700;
}
.dv-notification-text{
    overflow: hidden;
    font-size: 14px;
    line-height: 1.35;
    color: #E3E5E8;
}
.dv-push-status{
    font-size: 13px;
    color: var(--bp-text);
}
.dv-button{
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 46px;
    border: none;
    border-radius: 12px;
    background: var(--main-color);
    color: white;
    font-size: 15px;
    font-weight: 700;
    cursor: pointer;
}
.dv-button:disabled{
    opacity: .5;
}
</style>

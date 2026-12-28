<script setup lang="ts">
import { getMediaUrl } from '@bipo/shared';

// Kopf im Fenster eines Teams: Logo, das sich gross anzeigen laesst, Name und eine Zeile darunter
defineProps<{ team: Team }>();
const isLogoOpen = ref(false);
// Escape schliesst erst nur das grosse Logo
const onKeydown = (event: KeyboardEvent) => {
    if (!isLogoOpen.value || event.key !== 'Escape') return;
    event.stopImmediatePropagation();
    isLogoOpen.value = false;
};
onMounted(() => document.addEventListener('keydown', onKeydown, true));
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown, true));
</script>

<template>
    <div class="head">
        <!-- pointerdown.stop: sonst startet der Kopf das Ziehen des Fensters -->
        <component :is="team.logoId ? 'button' : 'span'" :type="team.logoId ? 'button' : undefined" class="logo" :aria-label="team.logoId ? `Logo von ${team.name} groß anzeigen` : undefined" @pointerdown.stop @click="isLogoOpen = !!team.logoId">
            <PlayerAvatar is-team :name="team.name" :image-id="team.logoId" />
        </component>
        <div>
            <h2 class="title">{{ team.name }}</h2>
            <p class="bp-subtitle"><slot /></p>
        </div>
        <!-- Ueber dem Fenster, Antippen schliesst -->
        <Teleport to="body">
            <Transition name="zoom">
                <div v-if="isLogoOpen && team.logoId" class="logo-overlay" role="dialog" aria-modal="true" :aria-label="`Logo von ${team.name}`" @click="isLogoOpen = false">
                    <img :src="getMediaUrl(team.logoId)" alt="">
                    <b>{{ team.name }}</b>
                </div>
            </Transition>
        </Teleport>
    </div>
</template>

<style scoped>
.head{
    display: flex;
    align-items: center;
    gap: 14px;
}
.logo{
    flex-shrink: 0;
    padding: 0;
    border: 0;
    background: none;
    line-height: 0;
    --avatar-size: 100px;
}
button.logo{
    cursor: zoom-in;
}
.title{
    color: var(--bp-text-strong);
    font-size: 22px;
    font-weight: 800;
    line-height: 1.2;
    overflow-wrap: anywhere;
}

.logo-overlay{
    position: fixed;
    z-index: 3000;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 18px;
    padding: 24px 16px;
    background: rgba(0, 0, 0, .8);
    color: white;
    font-size: 20px;
    text-align: center;
    cursor: zoom-out;
}
.logo-overlay img{
    width: min(80vw, 60vh, 420px);
    height: min(80vw, 60vh, 420px);
    object-fit: contain;
}
.zoom-enter-active, .zoom-leave-active{
    transition: opacity .18s ease;
}
.zoom-enter-from, .zoom-leave-to{
    opacity: 0;
}
.zoom-enter-active img{
    animation: pop .38s cubic-bezier(.34, 1.56, .64, 1);
}
@keyframes pop{
    from{ transform: scale(.25); }
}
@media (prefers-reduced-motion: reduce){
    .zoom-enter-active img{
        animation: none;
    }
}
</style>

<script setup lang="ts">
// Schwebender Knopf unten rechts, auf dem Handy ueber der Navigation
defineProps<{ label: string; image: string }>();
</script>

<template>
    <button type="button" class="FloatingButton"><img :src="image" alt="">{{ label }}</button>
</template>

<style scoped>
.FloatingButton{
    position: fixed;
    z-index: 98;
    right: 24px;
    bottom: 24px;
    display: flex;
    align-items: center;
    gap: 10px;
    height: 44px;
    padding: 0 24px;
    border: 0;
    border-radius: 999px;
    background: var(--bp-surface);
    box-shadow: 0 6px 18px rgba(0, 0, 0, .18);
    color: var(--main-color);
    font-weight: 700;
    line-height: 1;
    transition: background .2s ease, transform .2s ease;
}
.FloatingButton:hover{
    background: var(--bp-fill-soft);
}
.FloatingButton:active{
    transform: scale(.96);
}
img{
    width: 24px;
    height: 24px;
}
@media (width <= 900px){
    .FloatingButton{
        right: 16px;
        bottom: calc(var(--app-bottom-nav-height) + env(safe-area-inset-bottom) + 16px);
    }
}
</style>

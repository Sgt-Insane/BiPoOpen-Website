<script setup lang="ts">
const { data: places } = await usePlaces();
</script>

<template>
    <NuxtLink v-if="places.length" to="/Karte" class="HomePlacesCard bp-card">
        <MapPreview :places="places" />
        <div class="bar">
            <div class="text"><b>BiPo Karte</b><span>{{ getPlacesSummary(places) }}</span></div>
            <span class="open"><i class="pi pi-map" />Karte</span>
        </div>
    </NuxtLink>
</template>

<style scoped>
.HomePlacesCard{
    --preview-height: 150px;
    display: block;
    color: var(--bp-text-strong);
    text-decoration: none;
}
.bar{
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
}
.text{
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    line-height: 1.4;
}
.text span{
    color: var(--bp-text-muted);
    font-size: 13px;
}
.open{
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    gap: 8px;
    height: 40px;
    padding: 0 16px;
    border-radius: 999px;
    background: var(--bp-inverse-bg);
    color: var(--bp-inverse-text);
    font-size: 14px;
    font-weight: 700;
}
@media (width > 900px){
    .HomePlacesCard{
        --preview-height: 240px;
    }
}
</style>

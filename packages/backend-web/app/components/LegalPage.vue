<script setup lang="ts">
// Lesbare Textspalte fuer Impressum und Datenschutz
defineProps<{ title: string }>();
</script>

<template>
    <article class="LegalPage">
        <PageHeader :title="title" />
        <slot />
    </article>
</template>

<style scoped>
.LegalPage{
    max-width: 720px;
    margin: 0 auto;
    padding: 8px 0 20px;
    line-height: 1.5;
    overflow-wrap: anywhere;
}
:slotted(h2){
    margin: 28px 0 4px;
    font-size: 18px;
}
:slotted(p){
    margin: 0 0 8px;
}
:slotted(ul){
    margin: 0 0 8px;
    padding-left: 20px;
}
:slotted(li){
    margin-bottom: 4px;
}
:slotted(mark){
    padding: 1px 6px;
    border-radius: 6px;
    background: var(--bp-gold-weak);
    color: var(--bp-gold);
    font-weight: 700;
}
</style>

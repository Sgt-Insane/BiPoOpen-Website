<script setup lang="ts">
const { games } = useLiveGames();
</script>

<template>
    <section v-if="games.length">
        <h2><span class="dot" />Live</h2>
        <div class="games"><LiveGameCard v-for="live in games" :key="live.id" :live="live" /></div>
    </section>
</template>

<style scoped>
h2{
    display: flex;
    align-items: center;
    gap: 9px;
    margin-bottom: 12px;
    color: var(--bp-text-strong);
    font-size: 22px;
    font-weight: 800;
}
.dot{
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #E5484D;
    animation: pulse 1.6s infinite;
}
@keyframes pulse{
    0%{ box-shadow: 0 0 0 0 rgba(229, 72, 77, .6); }
    70%, 100%{ box-shadow: 0 0 0 9px rgba(229, 72, 77, 0); }
}
@media (prefers-reduced-motion: reduce){
    .dot{
        animation: none;
    }
}
.games{
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
    column-gap: 10px;
}
@media (width <= 900px){
    h2{
        font-size: 20px;
    }
    .games{
        grid-template-columns: minmax(0, 1fr);
    }
}
</style>

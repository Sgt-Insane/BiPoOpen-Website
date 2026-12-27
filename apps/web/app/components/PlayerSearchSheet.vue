<script setup lang="ts">
const { isSearchOpen } = useSheets();
</script>

<template>
    <BottomSheet v-model:visible="isSearchOpen" flush>
        <template #header><h2 class="sheet-title">Spieler suchen</h2></template>
        <PlayerSearch @done="isSearchOpen = false" />
    </BottomSheet>
</template>

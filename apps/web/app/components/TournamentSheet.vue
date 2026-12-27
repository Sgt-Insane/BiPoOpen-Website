<script setup lang="ts">
const { isTournamentsOpen } = useSheets();
</script>

<template>
    <BottomSheet v-model:visible="isTournamentsOpen" fit flush>
        <template #header><h2 class="sheet-title">Turnier wählen</h2></template>
        <TournamentList @done="isTournamentsOpen = false" />
    </BottomSheet>
</template>

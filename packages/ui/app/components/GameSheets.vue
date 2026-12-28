<script setup lang="ts">
const { entry, transfer } = useGameSheets();
const isEntryOpen = ref(false);
const isTransferOpen = ref(false);
watch(entry, () => {
  isEntryOpen.value = true;
});
watch(transfer, () => {
  isTransferOpen.value = true;
});
</script>

<template>
  <GameEntrySheet
    v-if="entry"
    v-model:visible="isEntryOpen"
    :entry="entry.value"
    @saved="entry.done()"
  />
  <TransferSheet
    v-if="transfer"
    v-model:visible="isTransferOpen"
    :game="transfer.game"
    @saved="transfer.done()"
  />
</template>

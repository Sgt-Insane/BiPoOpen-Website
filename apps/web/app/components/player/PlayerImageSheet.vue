<script setup lang="ts">
import type { Player } from "@bipo/shared";

const visible = defineModel<boolean>("visible", { required: true });
const props = defineProps<{ player: Player }>();
const emit = defineEmits<{ changed: [] }>();
const api = useApi();
const { isBusy, run } = useAction();
const change = async (action: () => Promise<unknown>, message: string) => {
  if (!(await run(action, message))) return;
  visible.value = false;
  emit("changed");
};
const setImage = (image: File) =>
  change(
    () => unwrap(api["player-images"]({ id: props.player.id }).put({ image })),
    "Bild gespeichert",
  );
const removeImage = () =>
  change(
    () => unwrap(api["player-images"]({ id: props.player.id }).delete()),
    "Bild entfernt",
  );
</script>

<template>
  <BottomSheet v-model:visible="visible">
    <template #header><h2 class="sheet-title">Profilbild ändern</h2></template>
    <p class="bp-help">Wähle ein Bild aus oder mach ein Foto.</p>
    <ImagePicker
      :name="player.name"
      :image-id="player.imageId"
      can-remove
      :disabled="isBusy"
      class="picker"
      @picked="setImage"
      @removed="removeImage"
    />
  </BottomSheet>
</template>

<style scoped>
.picker {
  padding: 14px 0 8px;
}
</style>

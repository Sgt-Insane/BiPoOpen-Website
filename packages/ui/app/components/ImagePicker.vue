<script setup lang="ts">
import { IMAGE_TYPES } from "@bipo/shared";
import Dialog from "primevue/dialog";
import { CircleStencil, Cropper, RectangleStencil } from "vue-advanced-cropper";
import "vue-advanced-cropper/dist/style.css";

// Bild waehlen und zuschneiden. Zum Server geht nur das fertige, verkleinerte Bild
const props = defineProps<{
  name: string;
  imageId?: string | null;
  isTeam?: boolean;
  canRemove?: boolean;
  disabled?: boolean;
}>();
const emit = defineEmits<{ picked: [image: File]; removed: [] }>();

const MAX_SIZE = 600;
const input = useTemplateRef("input");
const cropper = useTemplateRef<InstanceType<typeof Cropper>>("cropper");
const source = ref<string>();

const open = (event: Event) => {
  const target = event.target as HTMLInputElement;
  const [file] = target.files ?? [];
  if (file) source.value = URL.createObjectURL(file);
  target.value = "";
};
const close = () => {
  if (source.value) URL.revokeObjectURL(source.value);
  source.value = undefined;
};
onBeforeUnmount(close);

const crop = () => {
  const canvas = cropper.value?.getResult().canvas;
  if (!canvas) return;
  const scale = Math.min(1, MAX_SIZE / Math.max(canvas.width, canvas.height));
  const resized = document.createElement("canvas");
  resized.width = Math.round(canvas.width * scale);
  resized.height = Math.round(canvas.height * scale);
  const context = resized.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(canvas, 0, 0, resized.width, resized.height);
  // Logos behalten ihren durchsichtigen Hintergrund
  const type = props.isTeam ? "image/png" : "image/jpeg";
  resized.toBlob(
    (blob) => {
      if (blob)
        emit(
          "picked",
          new File([blob], props.isTeam ? "logo.png" : "bild.jpg", { type }),
        );
      close();
    },
    type,
    0.85,
  );
};
</script>

<template>
  <div class="ImagePicker">
    <PlayerAvatar :name="name || '?'" :image-id="imageId" :is-team="isTeam" />
    <div class="ip-actions">
      <button
        type="button"
        class="bp-btn bp-btn--small"
        :disabled="disabled"
        @click="input?.click()"
      >
        <i class="pi pi-camera" />{{
          imageId ? "Ändern" : isTeam ? "Logo wählen" : "Bild wählen"
        }}
      </button>
      <button
        v-if="canRemove && imageId"
        type="button"
        class="bp-btn bp-btn--small bp-btn--danger"
        :disabled="disabled"
        @click="emit('removed')"
      >
        Entfernen
      </button>
    </div>
    <input
      ref="input"
      type="file"
      :accept="IMAGE_TYPES.join()"
      hidden
      @change="open"
    />

    <Dialog
      :visible="!!source"
      modal
      header="Zuschneiden"
      :draggable="false"
      :style="{ width: 'min(95vw, 500px)' }"
      @update:visible="close"
    >
      <Cropper
        ref="cropper"
        class="ip-cropper"
        :src="source"
        :stencil-component="isTeam ? RectangleStencil : CircleStencil"
        :resize-image="{ adjustStencil: false }"
        image-restriction="stencil"
      />
      <template #footer>
        <button type="button" class="bp-btn" @click="close">Abbrechen</button>
        <button type="button" class="bp-btn bp-btn--primary" @click="crop">
          Übernehmen
        </button>
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
.ImagePicker {
  --avatar-size: 72px;
  display: flex;
  align-items: center;
  gap: 14px;
}
.ip-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.ip-cropper {
  height: min(55vh, 380px);
  overflow: hidden;
  border-radius: 8px;
}
/* Schachbrett statt Schwarz, damit durchsichtige Bereiche als solche erkennbar sind */
.ip-cropper :deep(.vue-advanced-cropper__background),
.ip-cropper :deep(.vue-circle-stencil__preview),
.ip-cropper :deep(.vue-rectangle-stencil__preview) {
  background: repeating-conic-gradient(#ccc 0 25%, var(--bp-surface) 0 50%) 0 /
    16px 16px;
}
</style>

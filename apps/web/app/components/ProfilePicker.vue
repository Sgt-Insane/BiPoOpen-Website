<script setup lang="ts">
// Wer spielt auf diesem Handy?
const emit = defineEmits<{ saved: [] }>();
const { name, player, setName } = useProfile();
const isEditing = ref(!name.value);
const draft = ref("");
watch(name, (value) => {
  if (value) isEditing.value = false;
});

const edit = () => {
  draft.value = name.value ?? "";
  isEditing.value = true;
};
const save = () => {
  if (!draft.value.trim()) return;
  setName(draft.value);
  isEditing.value = false;
  emit("saved");
};
const pick = (picked: string) => {
  draft.value = picked;
  save();
};
const remove = () => {
  setName(null);
  draft.value = "";
};
</script>

<template>
  <div class="ProfilePicker bp-card">
    <div v-if="name && !isEditing" class="current">
      <PlayerAvatar :name="name" :image-id="player?.imageId" />
      <div class="text">
        <b v-fit-text>{{ name }}</b>
        <span>Spielt auf diesem Handy</span>
      </div>
      <button type="button" class="bp-btn bp-btn--small" @click="edit">
        Ändern
      </button>
    </div>
    <form v-else class="edit" @submit.prevent="save">
      <span class="question">Wer spielt auf diesem Handy?</span>
      <PlayerInput
        v-model="draft"
        placeholder="Deinen Namen suchen …"
        label="Dein Name"
        @picked="pick($event.name)"
      />
      <p class="bp-help">
        Schon gespielt? Dann such dich, damit deine Spiele zu deinem Profil
        zählen. Du brauchst kein Konto, der Name bleibt auf diesem Handy.
      </p>
      <div class="buttons">
        <button v-if="name" type="button" class="bp-btn remove" @click="remove">
          Entfernen
        </button>
        <button
          v-if="name"
          type="button"
          class="bp-btn"
          @click="isEditing = false"
        >
          Abbrechen
        </button>
        <button
          type="submit"
          class="bp-btn bp-btn--primary"
          :disabled="!draft.trim()"
        >
          Speichern
        </button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.ProfilePicker {
  --avatar-size: 52px;
  padding: 16px;
}
.current {
  display: flex;
  align-items: center;
  gap: 12px;
}
.text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  color: var(--bp-text-muted);
  font-size: 13px;
}
.text b {
  overflow: hidden;
  color: var(--bp-text-strong);
  font-size: 18px;
  white-space: nowrap;
}
.edit {
  --avatar-size: 28px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.question {
  color: var(--bp-text-strong);
  font-weight: 800;
}
.buttons {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.remove {
  margin-right: auto;
}
</style>

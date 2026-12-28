<script setup lang="ts">
defineProps<{ followName?: string; isBusy: boolean }>();
const emit = defineEmits<{ activate: [] }>();

// Texte wie in apps/api/src/push/gameMessage.ts
const EXAMPLES = [
  {
    title: "🍺 Mia & Jonte gewinnen 10 : 9",
    body: "gegen Emil & Lotta · Offenes Spiel · Stammhaus",
  },
  {
    title: "🏆 Don Promillo 10 : 3 BPC Likör",
    body: "1. Liga · BiPo League · Stammhaus",
  },
];
</script>

<template>
  <div>
    <div class="preview" aria-hidden="true">
      <div v-for="{ title, body } in EXAMPLES" :key="title" class="message">
        <img src="/pwa-icon-192.png" alt="" />
        <div>
          <small>Weck BiPo Open<span>jetzt</span></small
          ><b>{{ title }}</b
          >{{ body }}
        </div>
      </div>
    </div>
    <button
      type="button"
      class="bp-btn bp-btn--primary bp-btn--wide activate"
      :disabled="isBusy"
      @click="emit('activate')"
    >
      <i v-if="isBusy" class="pi pi-spin pi-spinner" /><BellIcon v-else />
      {{
        followName
          ? `Einschalten und ${followName} folgen`
          : "Benachrichtigungen einschalten"
      }}
    </button>
    <p class="note">Dein Browser fragt danach einmal nach der Erlaubnis.</p>
  </div>
</template>

<style scoped>
/* Sperrbildschirm, in beiden Designs gleich */
.preview {
  padding: 22px 16px 20px;
  border-radius: 20px;
  background:
    radial-gradient(
      circle at 85% 30%,
      rgba(255, 255, 255, 0.08) 0 22%,
      transparent 23%
    ),
    linear-gradient(160deg, #1f3a6b 0%, #142650 55%, #0f1d3f 100%);
}
.message {
  display: flex;
  gap: 10px;
  padding: 12px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.88);
  color: #3a3f47;
  font-size: 13px;
}
.message + .message {
  margin: 12px 8px 0;
  background: rgba(255, 255, 255, 0.66);
}
.message img {
  width: 34px;
  height: 34px;
  border-radius: 9px;
}
.message div {
  flex: 1;
  min-width: 0;
}
.message small {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 700;
}
.message small span {
  font-weight: 400;
}
.message b {
  display: block;
  color: #15181d;
  font-size: 14px;
  font-weight: 800;
}
.activate {
  min-height: 52px;
  margin-top: 20px;
  font-size: 16px;
}
.note {
  margin: 12px 0 0;
  color: var(--bp-text-muted);
  font-size: 12px;
  text-align: center;
}
</style>

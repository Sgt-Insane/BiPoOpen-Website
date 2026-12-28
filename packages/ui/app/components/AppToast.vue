<script setup lang="ts">
import Toast from "primevue/toast";

// Knopf unter dem Text: fuehrt auf eine Seite oder tut etwas
type ToastAction = { label: string; to?: string; run?: () => unknown };
declare module "primevue/toast" {
  interface ToastMessageOptions {
    action?: ToastAction;
  }
}
const runAction = async ({ to, run }: ToastAction, close: () => void) => {
  close();
  await run?.();
  if (to) await navigateTo(to);
};
</script>

<template>
  <Toast position="bottom-right">
    <template #container="{ message, closeCallback }">
      <div
        class="app-toast"
        :class="`app-toast--${message.severity ?? 'info'}`"
      >
        <span class="app-toast-icon">
          <i v-if="message.severity === 'success'" class="pi pi-check" />
          <template v-else>!</template>
        </span>
        <div class="app-toast-text">
          <div class="app-toast-summary">{{ message.summary }}</div>
          <div v-if="message.detail" class="app-toast-detail">
            {{ message.detail }}
          </div>
          <button
            v-if="message.action"
            type="button"
            class="app-toast-action"
            @click="runAction(message.action, closeCallback)"
          >
            {{ message.action.label }}
          </button>
        </div>
        <!-- Restlaufzeit, schrumpft ueber die Lebensdauer -->
        <span
          v-if="message.life"
          class="app-toast-progress"
          :style="{ animationDuration: `${message.life}ms` }"
        />
      </div>
    </template>
  </Toast>
</template>

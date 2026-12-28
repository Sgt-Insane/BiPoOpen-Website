<script setup lang="ts">
import { PUSH_SETTINGS_PATH, type Player } from "@bipo/shared";
import { useToast } from "primevue/usetoast";

// Ohne Benachrichtigungen fuehrt der Knopf auf die Seite zum Einschalten, dort wird danach gleich gefolgt
const props = defineProps<{ player: Player }>();
const toast = useToast();
const {
  status,
  settings,
  isFollowing,
  usesFollowed,
  load,
  follow,
  unfollow,
  followOnly,
} = usePush();
watch(status, load, { immediate: import.meta.client });

const isActive = computed(
  () => status.value === "active" && isFollowing(props.player),
);
const isBusy = ref(false);

const showOnlyFollowed = async () => {
  if (await followOnly())
    toast.add({
      severity: "success",
      summary: "Nur noch gefolgte Spieler",
      detail: "Du bekommst nur noch Spiele der Spieler, denen du folgst.",
      action: { label: "Einstellungen ›", to: PUSH_SETTINGS_PATH },
      life: 5000,
    });
};
const toggle = async () => {
  if (status.value !== "active")
    return navigateTo({
      path: PUSH_SETTINGS_PATH,
      query: { folgen: props.player.slug },
    });
  const firstName = props.player.name.split(" ")[0];
  isBusy.value = true;
  if (isActive.value) {
    if (await unfollow(props.player))
      toast.add({
        severity: "info",
        summary: `Du folgst ${firstName} nicht mehr`,
        life: 3000,
      });
  } else if (await follow(props.player)) {
    toast.add(
      usesFollowed.value
        ? {
            severity: "success",
            summary: `Du folgst jetzt ${firstName}`,
            detail:
              "Du bekommst eine Nachricht, sobald ein Spiel eingetragen wird.",
            life: 5000,
          }
        : {
            severity: "success",
            summary: `Du folgst jetzt ${firstName}`,
            detail:
              "Du bekommst gerade alle Spiele. Ab jetzt nur noch die der Spieler, denen du folgst?",
            action: { label: "Nur gefolgte Spieler", run: showOnlyFollowed },
            life: 8000,
          },
    );
  }
  isBusy.value = false;
};
</script>

<template>
  <button
    type="button"
    class="PlayerFollowButton"
    :class="{ 'is-active': isActive }"
    :aria-pressed="isActive"
    :disabled="isBusy || (status === 'active' && !settings)"
    @click="toggle"
  >
    <BellIcon :is-filled="isActive" /><span>{{
      isActive ? "Folge ich" : "Folgen"
    }}</span>
  </button>
</template>

<style scoped>
.PlayerFollowButton {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  margin-left: auto;
  padding: 0 14px;
  border: 1px solid var(--bp-border-strong);
  border-radius: 999px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
}
.is-active {
  border-color: var(--main-color);
  background: var(--bp-primary-faint);
  color: var(--main-color);
}
.PlayerFollowButton:disabled {
  opacity: 0.6;
}
</style>

<script setup lang="ts">
import type { Player, PushCategory } from "@bipo/shared";
import { useToast } from "primevue/usetoast";

definePageMeta({ isGray: true });
usePageMeta(
  "Benachrichtigungen",
  "Neue Ergebnisse direkt aufs Handy: von allen oder nur von deinen Spielern",
  { icon: "bell" },
);

const route = useRoute();
const toast = useToast();
const {
  status,
  settings,
  preferences,
  usesFollowed,
  load,
  activate,
  follow,
  setPreferences,
} = usePush();
const { isBusy, run } = useAction();
const { data: players } = usePlayers();

// ?folgen=<Spieler> vom Profil, ?kategorie=tournamentResults von der Turnierseite. Gilt einmal, danach steht die Adresse ohne da
const followed = computed(() =>
  players.value.find(({ slug }) => slug === route.query.folgen),
);
const category = (
  [
    "openGames",
    "leagueGames",
    "tournamentResults",
    "liveGames",
    "livestreams",
    "highlights",
    "appUpdates",
  ] satisfies PushCategory[]
).find((key) => key === route.query.kategorie);
const clearQuery = () => navigateTo({ path: route.path }, { replace: true });

const getPlayer = ({ id, name, slug, imageId }: Player): Player => ({
  id,
  name,
  slug,
  imageId,
});
const start = () =>
  run(async () => {
    const player = followed.value && getPlayer(followed.value);
    if (!(await activate(player))) return;
    toast.add({
      severity: "success",
      summary: player
        ? `Du folgst jetzt ${player.name}`
        : "Benachrichtigungen sind an",
      life: 4000,
    });
    await clearQuery();
  });

watch(status, load, { immediate: import.meta.client });
// Schon eingeschaltet: Wunsch aus der Adresse gleich uebernehmen
watch(
  [settings, followed],
  async () => {
    if (
      !settings.value ||
      isBusy.value ||
      !Object.keys(route.query).length ||
      (route.query.folgen && !followed.value)
    )
      return;
    const player = followed.value && getPlayer(followed.value);
    await clearQuery();
    if (category && preferences.value[category] === "off")
      await setPreferences({ [category]: "all" });
    if (player && (await follow(player)))
      toast.add({
        severity: "success",
        summary: `Du folgst jetzt ${player.name}`,
        detail: usesFollowed.value
          ? undefined
          : "Du bekommst gerade ohnehin alle Spiele.",
        life: 5000,
      });
  },
  { immediate: import.meta.client },
);
</script>

<template>
  <div class="notifications">
    <PageHeader title="Benachrichtigungen" />
    <div
      v-if="status === 'loading' || (status === 'active' && !settings)"
      aria-busy="true"
    >
      <div class="bp-skeleton" style="height: 64px" />
      <div class="bp-skeleton" style="height: 260px; margin-top: 24px" />
    </div>
    <PushSettings v-else-if="status === 'active'" :highlighted="category" />
    <PushIntro
      v-else-if="status === 'inactive'"
      :follow-name="followed?.name.split(' ')[0]"
      :is-busy="isBusy"
      @activate="start"
    />
    <PushUnavailable v-else :status="status" />
  </div>
</template>

<style scoped>
.notifications {
  max-width: 560px;
  margin: 0 auto;
  padding-top: 8px;
}
</style>

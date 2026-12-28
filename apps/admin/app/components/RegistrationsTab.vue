<script setup lang="ts">
import { getPlayerKey, type Registration } from "@bipo/shared";

const props = defineProps<{ data: CompetitionData }>();
const emit = defineEmits<{ changed: [] }>();
const api = useApi();
const ask = useAsk();
const { isBusy, run } = useAction();
const { data: players, refresh: reloadPlayers } = usePlayers();
const competition = computed(() => props.data.detail.competition);
const { data: registrations, refresh } = useAsyncData(
  `registrations-${competition.value.slug}`,
  () =>
    unwrap(
      api.competitions({ slug: competition.value.slug }).registrations.get(),
    ),
);

const known = computed(
  () => new Set(players.value.map(({ name }) => getPlayerKey(name))),
);
const isNew = (name: string) =>
  !!players.value.length && !known.value.has(getPlayerKey(name));

const change = async (action: () => Promise<unknown>, message: string) => {
  await run(action, message);
  await refresh();
  emit("changed");
};
const accept = ({ id, teamName }: Registration) =>
  change(async () => {
    await unwrap(api.manage.registrations({ id }).accept.post());
    void reloadPlayers();
  }, `${teamName} ist dabei`);
const remove = async ({ id, teamName }: Registration) => {
  if (
    !(await ask(
      "Anmeldung löschen?",
      `Die Anmeldung von „${teamName}“ wird gelöscht. Das Team bekommt davon keine Nachricht.`,
      "Löschen",
    ))
  )
    return;
  await change(
    () => unwrap(api.manage.registrations({ id }).delete()),
    "Anmeldung gelöscht",
  );
};
</script>

<template>
  <div class="RegistrationsTab">
    <p class="bp-help">
      Die Anmeldung ist
      {{ competition.isRegistrationOpen ? "geöffnet" : "geschlossen" }}, ändern
      kannst du das unter „Einstellungen“. Angenommene Anmeldungen werden zu
      einem Team.
    </p>
    <div
      v-if="!registrations"
      aria-busy="true"
      class="bp-skeleton"
      style="height: 220px"
    />
    <p v-else-if="!registrations.length" class="bp-empty">
      Keine offenen Anmeldungen
    </p>
    <div v-else class="bp-card">
      <div
        v-for="registration in registrations"
        :key="registration.id"
        class="entry"
      >
        <PlayerAvatar
          is-team
          :name="registration.teamName"
          :image-id="registration.logoId"
        />
        <span class="bp-row-main">
          <span class="bp-row-title">{{ registration.teamName }}</span>
          <span
            v-for="player in registration.players"
            :key="player"
            class="bp-row-text"
            >{{ player
            }}<b v-if="isNew(player)" class="new"> neuer Spieler</b></span
          >
          <span class="bp-row-text">{{
            formatGameTime(registration.createdAt)
          }}</span>
        </span>
        <span class="actions">
          <button
            type="button"
            class="bp-btn bp-btn--small bp-btn--primary"
            :disabled="isBusy"
            @click="accept(registration)"
          >
            Annehmen
          </button>
          <button
            type="button"
            class="bp-btn bp-btn--small bp-btn--danger"
            :disabled="isBusy"
            @click="remove(registration)"
          >
            Löschen
          </button>
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.RegistrationsTab {
  --avatar-size: 40px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.entry {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
}
.entry + .entry {
  border-top: 1px solid var(--bp-border);
}
.new {
  color: var(--bp-secondary-text);
}
.actions {
  display: flex;
  flex-shrink: 0;
  gap: 8px;
}
@media (width <= 600px) {
  .actions {
    flex-direction: column;
  }
}
</style>

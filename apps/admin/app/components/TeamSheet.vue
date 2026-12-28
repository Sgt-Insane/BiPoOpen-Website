<script setup lang="ts">
import type { CompetitionDetail } from "@bipo/shared";

// Team hinzufuegen oder aendern. Neuer Name oder neue Spieler gelten nur fuer diesen Wettbewerb
const visible = defineModel<boolean>("visible", { required: true });
const props = defineProps<{ detail: CompetitionDetail; team?: Team }>();
const emit = defineEmits<{ changed: [] }>();

const api = useApi();
const ask = useAsk();
const { isBusy, run } = useAction();
const { refresh: reloadPlayers } = usePlayers();
const manage = computed(() =>
  api.manage.competitions({ id: props.detail.competition.id }),
);

const name = ref("");
const shortName = ref("");
const players = ref<string[]>([]);
const withdrawn = ref(false);
const logo = shallowRef<File>();
const logoPreview = ref<string>();
const isLeague = computed(() => props.detail.competition.type !== "tournament");

const setLogo = (image?: File) => {
  if (logoPreview.value) URL.revokeObjectURL(logoPreview.value);
  logo.value = image;
  logoPreview.value = image && URL.createObjectURL(image);
};
watch(visible, (isVisible) => {
  setLogo();
  if (!isVisible) return;
  name.value = props.team?.name ?? "";
  shortName.value = props.team?.shortName ?? "";
  players.value =
    props.team?.players.map((player) => player.name) ??
    (isLeague.value ? [""] : ["", ""]);
  withdrawn.value = props.team?.withdrawn ?? false;
});

const save = async () => {
  const input = {
    name: name.value,
    shortName: shortName.value || null,
    players: players.value,
    withdrawn: withdrawn.value,
  };
  const isSaved = await run(
    async () => {
      const detail = await unwrap(
        props.team
          ? manage.value.teams({ teamId: props.team.id }).put(input)
          : manage.value.teams.post(input),
      );
      if (logo.value) {
        // Mit neuem Namen oder neuen Spielern hat das Team eine neue id
        const key = (value: string) =>
          value.trim().replace(/\s+/g, " ").toLowerCase();
        const team = detail.teams.find(
          ({ name }) => key(name) === key(input.name),
        );
        if (team)
          await unwrap(
            manage.value
              .teams({ teamId: team.id })
              .logo.put({ image: logo.value }),
          );
      }
      void reloadPlayers();
    },
    props.team ? "Team geändert" : "Team hinzugefügt",
  );
  // Auch nach einem Fehler neu laden: Das Team kann schon gespeichert sein, nur das Logo nicht
  emit("changed");
  if (isSaved) visible.value = false;
};
const remove = async () => {
  const team = props.team!;
  if (
    !(await ask(
      "Team entfernen?",
      `„${team.name}“ nimmt dann nicht mehr an diesem Wettbewerb teil.`,
      "Entfernen",
    ))
  )
    return;
  if (
    !(await run(
      () => unwrap(manage.value.teams({ teamId: team.id }).delete()),
      "Team entfernt",
    ))
  )
    return;
  visible.value = false;
  emit("changed");
};
</script>

<template>
  <BottomSheet v-model:visible="visible">
    <template #header
      ><h2 class="sheet-title">
        {{ team ? "Team bearbeiten" : "Team hinzufügen" }}
      </h2></template
    >
    <form class="TeamSheet" @submit.prevent="save">
      <div class="logo">
        <img v-if="logoPreview" :src="logoPreview" alt="Neues Logo" />
        <ImagePicker
          is-team
          :name="name"
          :image-id="logoPreview ? null : team?.logoId"
          :disabled="isBusy"
          :class="{ 'has-preview': logoPreview }"
          @picked="setLogo"
        />
      </div>
      <label class="bp-field"
        ><span class="bp-label">Teamname</span
        ><input
          v-model="name"
          class="bp-input"
          required
          maxlength="80"
          autocomplete="off"
      /></label>
      <div v-for="(_, index) in players" :key="index" class="bp-field">
        <span class="bp-label">{{
          players.length > 1 ? `Spieler ${index + 1}` : "Spieler"
        }}</span>
        <PlayerInput
          v-model="players[index]!"
          :excluded-names="players.filter((_, other) => other !== index)"
          :label="`Spieler ${index + 1}`"
        />
      </div>
      <label v-if="isLeague" class="bp-field"
        ><span class="bp-label"
          >Kürzel für die Tabelle (nur bei langen Namen)</span
        ><input
          v-model="shortName"
          class="bp-input"
          maxlength="20"
          autocomplete="off"
      /></label>
      <label v-if="team" class="check"
        ><input v-model="withdrawn" type="checkbox" /> Team hat sich
        zurückgezogen</label
      >
      <button
        class="bp-btn bp-btn--primary bp-btn--wide"
        :disabled="
          isBusy || !name.trim() || players.some((player) => !player.trim())
        "
      >
        <i v-if="isBusy" class="pi pi-spin pi-spinner" />Speichern
      </button>
      <button
        v-if="team"
        type="button"
        class="bp-btn bp-btn--danger bp-btn--wide"
        :disabled="isBusy"
        @click="remove"
      >
        Aus dem Wettbewerb entfernen
      </button>
    </form>
  </BottomSheet>
</template>

<style scoped>
.TeamSheet {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.logo {
  display: flex;
  align-items: center;
  gap: 14px;
}
.logo > img {
  width: 72px;
  height: 72px;
  object-fit: contain;
}
.has-preview > :deep(.PlayerAvatar) {
  display: none;
}
</style>

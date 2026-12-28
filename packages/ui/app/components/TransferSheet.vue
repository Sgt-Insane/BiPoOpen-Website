<script setup lang="ts">
import type { CompetitionDetail, Game, GameUpdate } from "@bipo/shared";
import Select from "primevue/select";

// Verschiebt ein 1-gegen-1-Spiel zwischen offenen Spielen, Liga und Pokal. Wuerfe und Ergebnis bleiben
const visible = defineModel<boolean>("visible", { required: true });
const props = defineProps<{ game: Game }>();
const emit = defineEmits<{ saved: [] }>();

const api = useApi();
const { isBusy, run } = useAction();
const { data: competitions } = useCompetitions();

const OPEN = "open";
const target = ref<string>();
const detail = shallowRef<CompetitionDetail>();
const winners = shallowRef(new Map<string, string | null>());
const teamIds = ref<[string | null, string | null]>([null, null]);

const targets = computed(() =>
  [
    { value: OPEN, label: "Offenes Spiel" },
    ...competitions.value
      .filter(({ type }) => type !== "tournament")
      .map(({ slug, name }) => ({ value: slug, label: name })),
  ].filter(({ value }) => value !== (props.game.competition?.slug ?? OPEN)),
);

watch(
  [visible, () => props.game],
  () => {
    if (!visible.value) return;
    target.value = undefined;
    detail.value = undefined;
  },
  { immediate: true },
);

watch(target, async (slug) => {
  detail.value = undefined;
  if (!slug || slug === OPEN) return;
  await run(async () => {
    const [loaded, standings] = await Promise.all([
      unwrap(api.competitions({ slug }).get()),
      unwrap(api.competitions({ slug }).standings.get()),
    ]);
    if (target.value !== slug) return;
    winners.value = new Map(
      standings.matchups.map(({ matchupId, winnerTeamId }) => [
        matchupId,
        winnerTeamId,
      ]),
    );
    // Wer in diesem Wettbewerb ein Team hat, ist schon ausgewaehlt
    teamIds.value = props.game.sides.map(
      ({ players: [entry] }) =>
        loaded.teams.find(
          ({ withdrawn, players }) =>
            !withdrawn && players.some(({ id }) => id === entry?.player?.id),
        )?.id ?? null,
    ) as [string | null, string | null];
    detail.value = loaded;
  });
});

// Die Teams bestimmen die Runde: eine noch offene Paarung, sonst die Hauptrunde der Liga
const place = computed(() => {
  const [team1, team2] = teamIds.value;
  if (!detail.value || !team1 || !team2) return undefined;
  for (const stage of detail.value.stages) {
    const matchup = stage.matchups.find(
      ({ id, team1Id, team2Id }) =>
        !winners.value.get(id) &&
        [team1Id, team2Id].includes(team1) &&
        [team1Id, team2Id].includes(team2),
    );
    if (matchup) return { stage, matchupId: matchup.id };
  }
  const stage = detail.value.stages.find(({ type }) => type === "season");
  return stage && { stage, matchupId: null };
});
const isReady = computed(() => target.value === OPEN || !!place.value);

const save = async () => {
  const update = toGameUpdate(props.game);
  const [side1, side2] = update.sides.map((side, index) => ({
    ...side,
    teamId: target.value === OPEN ? null : teamIds.value[index],
    // Im Wettbewerb gilt der Spieler des Teams
    players: side.players.map((player) =>
      target.value === OPEN ? player : { ...player, name: "" },
    ),
  }));
  const isSaved = await run(
    () =>
      unwrap(
        api.games({ id: props.game.id }).put({
          ...update,
          stageId: target.value === OPEN ? null : place.value!.stage.id,
          matchupId: target.value === OPEN ? null : place.value!.matchupId,
          sides: [side1, side2] as GameUpdate["sides"],
        }),
      ),
    "Spiel übertragen",
  );
  if (!isSaved) return;
  visible.value = false;
  emit("saved");
};
</script>

<template>
  <BottomSheet v-model:visible="visible">
    <template #header><h2 class="sheet-title">Spiel übertragen</h2></template>
    <form class="TransferSheet" @submit.prevent="save">
      <MatchElement :match="game" show-chip timestamp="date" compact />
      <div class="bp-field">
        <span class="bp-label">Übertragen nach</span>
        <Select
          v-model="target"
          :options="targets"
          option-label="label"
          option-value="value"
          placeholder="Wählen"
          aria-label="Übertragen nach"
          fluid
        />
      </div>
      <template v-if="detail">
        <div v-for="side in [0, 1] as const" :key="side" class="bp-field">
          <span class="bp-label"
            >{{ getSideName(game.sides[side]) || `Seite ${side + 1}` }} spielte
            für</span
          >
          <TeamSelect
            v-model="teamIds[side]"
            :teams="detail.teams.filter((team) => !team.withdrawn)"
            :excluded-ids="[teamIds[side ? 0 : 1]]"
          />
        </div>
        <p v-if="place" class="bp-help">
          Kommt in: <b>{{ place.stage.name }}</b>
        </p>
        <p v-else-if="teamIds.every(Boolean)" class="bp-notice">
          Diese Teams haben dort keine offene Paarung.
        </p>
      </template>
      <button
        class="bp-btn bp-btn--primary bp-btn--wide"
        :disabled="!isReady || isBusy"
      >
        Übertragen
      </button>
    </form>
  </BottomSheet>
</template>

<style scoped>
.TransferSheet {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
</style>

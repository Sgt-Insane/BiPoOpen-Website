<script setup lang="ts">
import { getByeCount, getCupRoundName } from "@bipo/shared";

const props = defineProps<{ data: CompetitionData }>();
const emit = defineEmits<{ changed: [] }>();
const api = useApi();
const ask = useAsk();
const { isBusy, run } = useAction();
const manage = computed(() =>
  api.manage.competitions({ id: props.data.detail.competition.id }),
);

const stages = computed(() => props.data.detail.stages);
const lastRound = computed(() => stages.value.at(-1));
const getWinner = (id: string) =>
  props.data.standings.matchups.find(({ matchupId }) => matchupId === id)
    ?.winnerTeamId;

// Wer in der naechsten Runde steht. Das Finale liefert am Ende nur noch den Sieger
const remaining = computed(() => {
  const { teams } = props.data.detail;
  if (!lastRound.value) return teams.filter((team) => !team.withdrawn);
  const winners = lastRound.value.matchups.map(({ id }) => getWinner(id));
  return teams.filter(({ id }) => winners.includes(id));
});
const isComplete = computed(
  () =>
    !lastRound.value ||
    lastRound.value.matchups.every(({ id }) => getWinner(id)),
);
const winner = computed(() =>
  lastRound.value && isComplete.value && remaining.value.length === 1
    ? remaining.value[0]
    : undefined,
);
const canDraw = computed(() => isComplete.value && remaining.value.length > 1);
const canRemove = computed(
  () =>
    !!lastRound.value &&
    !props.data.games.some((game) => game.stage?.id === lastRound.value!.id),
);

const byeCount = computed(() => getByeCount(remaining.value.length));
const roundName = computed(() =>
  getCupRoundName(remaining.value.length, stages.value.length),
);
const byes = ref<string[]>([]);
const pairings = ref<[string | null, string | null][]>([]);
watch(
  remaining,
  () => {
    byes.value = [];
    pairings.value = Array.from(
      { length: (remaining.value.length - byeCount.value) / 2 },
      () => [null, null],
    );
  },
  { immediate: true },
);

const toggleBye = (id: string) => {
  if (byes.value.includes(id))
    byes.value = byes.value.filter((other) => other !== id);
  else if (byes.value.length < byeCount.value) {
    byes.value = [...byes.value, id];
    pairings.value = pairings.value.map(
      (pairing) =>
        pairing.map((other) => (other === id ? null : other)) as [
          string | null,
          string | null,
        ],
    );
  }
};
const shuffle = (ids: string[]) =>
  ids
    .map((id) => ({ id, order: Math.random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ id }) => id);
const drawByes = () => {
  byes.value = shuffle(remaining.value.map(({ id }) => id)).slice(
    0,
    byeCount.value,
  );
  pairings.value = pairings.value.map(() => [null, null]);
};
const players = computed(() =>
  remaining.value.filter(({ id }) => !byes.value.includes(id)),
);
const drawPairings = () => {
  const ids = shuffle(players.value.map(({ id }) => id));
  pairings.value = pairings.value.map((_, index) => [
    ids[index * 2]!,
    ids[index * 2 + 1]!,
  ]);
};
const used = computed(() => pairings.value.flat());
const blocker = computed(() => {
  if (byes.value.length < byeCount.value)
    return `Noch ${byeCount.value - byes.value.length} Freilose wählen`;
  return used.value.includes(null) ? "Paarungen auslosen oder wählen" : "";
});
const save = async () => {
  const input = {
    pairings: pairings.value as [string, string][],
    byes: byes.value,
  };
  if (
    await run(
      () => unwrap(manage.value.rounds.post(input)),
      `${roundName.value} steht fest`,
    )
  )
    emit("changed");
};
const remove = async () => {
  if (
    !(await ask(
      "Runde zurücknehmen?",
      `Die Auslosung von „${lastRound.value!.name}“ wird gelöscht.`,
      "Zurücknehmen",
    ))
  )
    return;
  if (
    await run(
      () => unwrap(manage.value.rounds.last.delete()),
      "Runde zurückgenommen",
    )
  )
    emit("changed");
};
</script>

<template>
  <div class="CupTab">
    <p v-if="winner" class="bp-notice">
      Pokalsieger: <b>{{ winner.name }}</b>
    </p>
    <p v-else-if="!stages.length && remaining.length < 2" class="bp-empty">
      Trage erst die Teams ein, dann kannst du auslosen.
    </p>

    <form v-if="canDraw" class="bp-card draw" @submit.prevent="save">
      <div>
        <h2 class="sheet-title">{{ roundName }} auslosen</h2>
        <p class="bp-subtitle">
          {{ remaining.length }} Teams{{
            byeCount
              ? ` · ${byeCount} Freilose, damit danach ${(remaining.length + byeCount) / 2} übrig bleiben`
              : ""
          }}
        </p>
      </div>
      <div v-if="byeCount" class="bp-field">
        <div class="line">
          <span class="bp-label"
            >Freilose ({{ byes.length }} von {{ byeCount }})</span
          ><button type="button" class="bp-btn bp-btn--small" @click="drawByes">
            Auslosen
          </button>
        </div>
        <div class="byes">
          <button
            v-for="team in remaining"
            :key="team.id"
            type="button"
            class="bye"
            :aria-pressed="byes.includes(team.id)"
            :disabled="!byes.includes(team.id) && byes.length >= byeCount"
            @click="toggleBye(team.id)"
          >
            <PlayerAvatar is-team :name="team.name" :image-id="team.logoId" />{{
              team.name
            }}
          </button>
        </div>
      </div>
      <div class="bp-field">
        <div class="line">
          <span class="bp-label">Paarungen</span
          ><button
            type="button"
            class="bp-btn bp-btn--small"
            :disabled="byes.length < byeCount"
            @click="drawPairings"
          >
            Auslosen
          </button>
        </div>
        <div v-for="(pairing, index) in pairings" :key="index" class="pairing">
          <TeamSelect
            v-for="side in [0, 1] as const"
            :key="side"
            v-model="pairing[side]"
            :teams="players"
            :excluded-ids="used"
            :label="`Paarung ${index + 1}, Team ${side + 1}`"
            show-clear
          />
        </div>
      </div>
      <button
        class="bp-btn bp-btn--primary bp-btn--wide"
        :disabled="!!blocker || isBusy"
      >
        {{ blocker || "Runde festlegen" }}
      </button>
    </form>

    <section v-for="stage in [...stages].reverse()" :key="stage.id">
      <header class="line">
        <h2 class="bp-section-title">
          {{ stage.name
          }}{{ stage.bestOf > 1 ? ` · Best of ${stage.bestOf}` : "" }}
        </h2>
        <button
          v-if="stage === lastRound && canRemove"
          type="button"
          class="bp-btn bp-btn--small"
          :disabled="isBusy"
          @click="remove"
        >
          Zurücknehmen
        </button>
      </header>
      <div class="matchups">
        <MatchupCard
          v-for="matchup in stage.matchups"
          :key="matchup.id"
          :data="data"
          :stage="stage"
          :matchup="matchup"
          @changed="emit('changed')"
        />
      </div>
    </section>
  </div>
</template>

<style scoped>
.CupTab {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.draw {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 16px;
}
.line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 34px;
}
section > .line {
  margin-bottom: 8px;
}
.byes {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.bye {
  --avatar-size: 22px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 12px 0 8px;
  border: 1px solid var(--bp-border-strong);
  border-radius: 999px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font-size: 13px;
  font-weight: 600;
}
.bye:disabled {
  opacity: 0.5;
}
.bye[aria-pressed="true"] {
  border-color: var(--main-color);
  background: var(--bp-primary-weak);
}
.pairing {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
/* Schmal untereinander, sonst passen die Teamnamen nicht */
@media (max-width: 560px) {
  .pairing {
    grid-template-columns: minmax(0, 1fr);
    gap: 4px;
  }
  .pairing + .pairing {
    margin-top: 10px;
  }
}
.matchups {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
  align-items: start;
  column-gap: 14px;
}
</style>

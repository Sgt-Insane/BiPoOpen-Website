<script setup lang="ts">
import type { Player } from "@bipo/shared";

definePageMeta({ isGray: true });

const api = useApi();
const route = useRoute();
const SIDES = [0, 1] as const;
const slugs = computed(
  () =>
    [route.query.a, route.query.b].map((value) => String(value ?? "")) as [
      string,
      string,
    ],
);
const setSlugs = ([a, b]: [string, string]) =>
  navigateTo(
    { query: { ...(a && { a }), ...(b && { b }) } },
    { replace: true },
  );

// Unbekannte Namen aus alten Links zeigen wieder das Suchfeld
const load = async (slug: string) => {
  if (!slug) return null;
  return unwrap(
    api.players({ slug: encodeURIComponent(slug) }).get({ query: {} }),
  ).catch((reason) => {
    if (reason instanceof ApiRequestError && reason.status === 404) return null;
    throw reason;
  });
};
const { data, status, error } = await useAsyncData(
  "compare",
  async () => {
    const [a, b] = await Promise.all(slugs.value.map(load));
    const duel =
      a && b
        ? await unwrap(
            api
              .players({ slug: a.player.slug })
              .duel({ other: b.player.slug })
              .get(),
          )
        : null;
    return { profiles: [a ?? null, b ?? null] as const, duel };
  },
  { watch: [slugs] },
);
const profiles = computed(() => data.value?.profiles ?? [null, null]);
const duel = computed(() => data.value?.duel);
const groups = computed(() => {
  const [a, b] = profiles.value;
  return a && b ? getCompareGroups([a, b]) : [];
});

const editing = reactive([false, false]);
const drafts = reactive(["", ""]);
const choose = async (side: 0 | 1, player: Player) => {
  await setSlugs(
    side ? [slugs.value[0], player.slug] : [player.slug, slugs.value[1]],
  );
  editing[side] = false;
  drafts[side] = "";
};

const duelText = computed(() => {
  if (!duel.value?.against.games) return "Noch kein Spiel gegeneinander";
  const { games, wins, losses } = duel.value.against;
  return `${formatCount(games, "Spiel", "Spiele")} gegeneinander – ${wins === losses ? "ausgeglichen" : `${profiles.value[wins > losses ? 0 : 1]!.player.name} führt`}`;
});
const teamText = computed(() => {
  if (!duel.value?.together.games) return "";
  const { games, wins, losses } = duel.value.together;
  return `Zusammen im Team: ${formatCount(wins, "Sieg", "Siege")}, ${formatCount(losses, "Niederlage", "Niederlagen")} (${formatCount(games, "Spiel", "Spiele")})`;
});

usePageMeta(
  () => {
    const [a, b] = profiles.value;
    return a && b ? `${a.player.name} gegen ${b.player.name}` : "Vergleich";
  },
  () =>
    duel.value
      ? [duelText.value, teamText.value].filter(Boolean).join(". ")
      : "Zwei Spieler im direkten Vergleich: Elo, Siegquote, Treffer und die Duelle gegeneinander.",
  () => {
    const [a, b] = profiles.value;
    if (!a || !b) return { icon: "versus" };
    return {
      text: duelText.value,
      versus: [a, b].map(({ player }) => ({
        name: player.name,
        imageId: player.imageId,
      })) as [PreviewFace, PreviewFace],
    };
  },
);
</script>

<template>
  <div class="Vergleich">
    <PageHeader title="Vergleich" />
    <div class="players card bp-card">
      <div v-for="side in SIDES" :key="side" class="player">
        <template v-if="profiles[side] && !editing[side]">
          <NuxtLink :to="getPlayerPath(profiles[side].player)"
            ><PlayerAvatar
              :name="profiles[side].player.name"
              :image-id="profiles[side].player.imageId"
            /><span v-fit-text class="name">{{
              profiles[side].player.name
            }}</span></NuxtLink
          >
          <button type="button" class="change" @click="editing[side] = true">
            ändern
          </button>
        </template>
        <PlayerInput
          v-else
          v-model="drafts[side]!"
          only-existing
          :label="side ? 'Zweiter Spieler' : 'Erster Spieler'"
          placeholder="Spieler suchen"
          class="input"
          @picked="choose(side, $event)"
        />
      </div>
      <button
        type="button"
        class="swap"
        aria-label="Seiten tauschen"
        @click="setSlugs([slugs[1], slugs[0]])"
      >
        <i class="pi pi-arrow-right-arrow-left" />
      </button>
    </div>

    <p v-if="error" class="card bp-card none">
      Die Statistiken konnten nicht geladen werden.
    </p>
    <p v-else-if="!duel" class="card bp-card none">
      {{
        status === "pending"
          ? "Statistiken werden geladen …"
          : profiles[0] || profiles[1]
            ? "Wähle noch einen zweiten Spieler zum Vergleichen."
            : "Wähle zwei Spieler, um sie zu vergleichen."
      }}
    </p>
    <div v-else :class="{ 'is-loading': status === 'pending' }">
      <section class="card bp-card">
        <h2>Gegeneinander</h2>
        <div v-if="duel.against.games" class="duel">
          <span
            :class="{ 'is-better': duel.against.wins > duel.against.losses }"
            >{{ duel.against.wins }}</span><small>:</small
          ><span
            :class="{ 'is-better': duel.against.losses > duel.against.wins }"
            >{{ duel.against.losses }}</span
          >
        </div>
        <p>{{ duelText }}</p>
        <p v-if="teamText">{{ teamText }}</p>
      </section>
      <section v-for="group in groups" :key="group.title" class="card bp-card">
        <h2>{{ group.title }}</h2>
        <div
          v-for="{ label, texts, shares, better } in group.rows"
          :key="label"
          class="row"
        >
          <span class="value" :class="{ 'is-better': better === 0 }">{{
            texts[0]
          }}</span>
          <div>
            <span class="label">{{ label }}</span>
            <div class="bar">
              <span :style="{ width: `${shares[0]}%` }" /><span
                :style="{ width: `${shares[1]}%` }"
              />
            </div>
          </div>
          <span class="value" :class="{ 'is-better': better === 1 }">{{
            texts[1]
          }}</span>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.Vergleich {
  max-width: 640px;
  margin: 0 auto;
}
.card {
  margin-bottom: 14px;
  padding: 16px;
}
.players {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 44px;
  overflow: visible;
}
.player {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: 0;
}
.player a {
  --avatar-size: 64px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  color: var(--bp-text-strong);
  text-decoration: none;
}
.name {
  max-width: 100%;
  overflow: hidden;
  font-size: 16px;
  font-weight: 800;
  white-space: nowrap;
}
.input {
  width: 100%;
}
.change {
  border: 0;
  background: none;
  color: var(--bp-text-muted);
  font-size: 12px;
  text-decoration: underline;
}
.swap {
  position: absolute;
  top: 38px;
  left: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  margin-left: -18px;
  border: 0;
  border-radius: 50%;
  background: var(--bp-fill);
  color: var(--bp-text-strong);
}
.none {
  color: var(--bp-text-muted);
  font-size: 14px;
  text-align: center;
}
.is-loading {
  opacity: 0.6;
}
h2 {
  margin: 0 0 10px;
  color: var(--bp-text-strong);
  font-size: 16px;
  font-weight: 800;
}
section p {
  margin: 4px 0 0;
  color: var(--bp-text-muted);
  font-size: 13px;
  text-align: center;
}
.duel {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 10px;
  color: var(--bp-text-muted);
  font-size: 44px;
  font-weight: 900;
  line-height: 1.2;
}
.duel .is-better {
  color: var(--main-color);
}
.duel small {
  font-size: 32px;
}
.row {
  display: grid;
  grid-template-columns: 64px 1fr 64px;
  align-items: center;
  gap: 10px;
}
.row + .row {
  margin-top: 10px;
}
.value {
  color: var(--bp-text-muted);
  font-size: 15px;
  font-weight: 700;
}
.value:last-child {
  text-align: right;
}
.value.is-better {
  color: var(--bp-text-strong);
  font-weight: 900;
}
.label {
  display: block;
  margin-bottom: 4px;
  font-size: 12px;
  font-weight: 700;
  text-align: center;
}
.bar {
  display: flex;
  justify-content: space-between;
  height: 6px;
  overflow: hidden;
  border-radius: 3px;
  background: var(--bp-fill);
}
.bar span:first-child {
  background: var(--main-color);
}
.bar span:last-child {
  background: var(--secondary-color);
}
</style>

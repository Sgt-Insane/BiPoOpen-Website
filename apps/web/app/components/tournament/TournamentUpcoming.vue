<script setup lang="ts">
// Turnier, bevor die Gruppen ausgelost sind: Eckdaten, Anmeldung und wer schon dabei ist
const props = defineProps<{ data: CompetitionData }>();
const api = useApi();
const competition = computed(() => props.data.detail.competition);
const [{ data: registrations }, { data: places }] = await Promise.all([
  useAsyncData(
    `registrations-${competition.value.slug}`,
    () =>
      unwrap(
        api.competitions({ slug: competition.value.slug }).registrations.get(),
      ),
    { default: () => [] },
  ),
  usePlaces(),
]);
const place = computed(() =>
  places.value.find(({ id }) => id === competition.value.locationId),
);
const now = useState("home-now", Date.now);
const isOpen = computed(
  () =>
    competition.value.isRegistrationOpen &&
    (!competition.value.startsAt ||
      competition.value.startsAt.getTime() > now.value),
);
const teams = computed(() => [
  ...props.data.detail.teams.map(({ id, name, logoId, players }) => ({
    id,
    name,
    logoId,
    players: players.map((player) => player.name),
    isIn: true,
  })),
  ...registrations.value.map(({ id, teamName, logoId, players }) => ({
    id,
    name: teamName,
    logoId,
    players,
    isIn: false,
  })),
]);
// Links in den Hinweisen anklickbar machen
const infoParts = computed(() =>
  (competition.value.info ?? "")
    .split(/(https:\/\/[^\s<>"]+)/)
    .map((text) => ({ text, isLink: text.startsWith("https://") })),
);

usePageMeta(
  () => `${competition.value.name}${isOpen.value ? " – Anmeldung" : ""}`,
  () =>
    [
      ...(competition.value.startsAt
        ? [formatTournamentStart(competition.value.startsAt)]
        : []),
      ...(place.value ? [place.value.name] : []),
      ...(isOpen.value ? ["Jetzt Team anmelden"] : []),
    ].join(" · ") || "Teams und Spielplan folgen",
  () => ({
    icon: "calendar",
    title: competition.value.name,
    kicker: isOpen.value ? "Anmeldung offen" : "Nächstes Turnier",
  }),
);
</script>

<template>
  <div class="TournamentUpcoming">
    <section class="bp-card facts">
      <p v-if="competition.startsAt">
        <i class="pi pi-calendar" />{{
          formatTournamentStart(competition.startsAt)
        }}
      </p>
      <p v-if="place">
        <i class="pi pi-map-marker" /><NuxtLink :to="getPlacePath(place)"
          >{{ place.name
          }}<small v-if="place.address">{{ place.address }}</small></NuxtLink
        >
      </p>
      <p><i class="pi pi-book" /><NuxtLink to="/Regeln">Regeln</NuxtLink></p>
      <p v-if="competition.info" class="info">
        <template v-for="({ text, isLink }, index) in infoParts" :key="index"
          ><a v-if="isLink" :href="text" target="_blank" rel="noopener">{{
            text
          }}</a
          ><template v-else>{{ text }}</template></template
        >
      </p>
    </section>
    <TournamentRegistration
      v-if="isOpen"
      :slug="competition.slug"
      @registered="registrations = $event"
    />
    <section>
      <div class="bp-section-head">
        <h2>Teams</h2>
        <span v-if="teams.length" class="count">{{ teams.length }}</span>
      </div>
      <p v-if="!teams.length" class="bp-empty">
        {{ isOpen ? "Noch keine Anmeldungen" : "Teams und Spielplan folgen" }}
      </p>
      <div v-else class="bp-card">
        <div v-for="team in teams" :key="team.id" class="team">
          <PlayerAvatar is-team :name="team.name" :image-id="team.logoId" />
          <span class="names"
            ><b>{{ team.name }}</b
            ><span>{{ team.players.join(" & ") }}</span></span
          >
          <span class="state" :class="{ 'is-in': team.isIn }">{{
            team.isIn ? "dabei" : "angemeldet"
          }}</span>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.TournamentUpcoming {
  display: flex;
  flex-direction: column;
  gap: 24px;
  max-width: 720px;
  margin: 0 auto;
  padding-top: 16px;
}
.facts {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
}
.facts p {
  display: flex;
  gap: 12px;
  margin: 0;
  color: var(--bp-text-strong);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
}
.facts .pi {
  width: 18px;
  color: var(--main-color);
  line-height: 1.4;
  text-align: center;
}
.facts a {
  color: inherit;
  text-decoration: none;
}
small {
  display: block;
  color: var(--bp-text-muted);
  font-size: 13px;
  font-weight: 400;
}
.facts .info {
  display: block;
  padding-top: 12px;
  border-top: 1px solid var(--bp-border);
  font-size: 14px;
  font-weight: 400;
  line-height: 1.6;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.facts .info a {
  color: var(--main-color);
  font-weight: 700;
}
.count {
  color: var(--bp-text-muted);
  font-size: 13px;
}
.team {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  --avatar-size: 40px;
}
.team + .team {
  border-top: 1px solid var(--bp-border);
}
.names {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  color: var(--bp-text-muted);
  font-size: 13px;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.names b {
  color: var(--bp-text-strong);
  font-size: 15px;
}
.state {
  flex-shrink: 0;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--bp-fill);
  color: var(--bp-text-secondary);
  font-size: 12px;
  font-weight: 700;
}
.state.is-in {
  background: var(--bp-success-weak);
  color: var(--bp-success-strong);
}
</style>

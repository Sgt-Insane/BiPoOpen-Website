<script setup lang="ts">
import { ROLES, type Account, type PlayerRequest } from "@bipo/shared";

const api = useApi();
const ask = useAsk();
const { isBusy, run } = useAction();
const { data: requests, refresh: refreshRequests } = usePlayerRequests();
const { refresh: refreshPlayers } = usePlayers();
const {
  data: accounts,
  status,
  refresh: refreshAccounts,
} = useAsyncData("accounts", () => unwrap(api.manage.accounts.get()), {
  default: () => [],
});
const reload = () => Promise.all([refreshRequests(), refreshAccounts()]);

// Hier wird gerade ein anderer Spieler festgelegt
const changingId = ref<string>();
const onPlayerSaved = async () => {
  changingId.value = undefined;
  await reload();
};
const answer = async (request: PlayerRequest, isAccepted: boolean) => {
  if (
    !isAccepted &&
    !(await ask(
      "Konto ablehnen?",
      `Das Konto ${request.email ?? ""} wird gelöscht und überall abgemeldet. Spieler und Spiele bleiben.`,
      "Ablehnen",
    ))
  )
    return;
  const route = api.manage["player-requests"]({ id: request.userId });
  await run(
    () => unwrap(isAccepted ? route.accept.post() : route.reject.post()),
    isAccepted
      ? `${request.name} ist bestätigt`
      : "Konto abgelehnt und gelöscht",
  );
  await reload();
  if (isAccepted && !request.player) await refreshPlayers();
};
const formatDate = (date: Date) =>
  date.toLocaleDateString("de-DE", { dateStyle: "medium" });

const search = ref("");
const results = computed(() => {
  const query = search.value.trim().toLowerCase();
  return accounts.value.filter(({ name, email }) =>
    `${name ?? ""} ${email ?? ""}`.toLowerCase().includes(query),
  );
});
const selectedId = ref<string>();
const selected = computed(() =>
  accounts.value.find(({ id }) => id === selectedId.value),
);
const isOpen = ref(false);
const open = ({ id }: Account) => {
  selectedId.value = id;
  isOpen.value = true;
};
</script>

<template>
  <div class="accounts">
    <header>
      <h1 class="bp-title">Konten</h1>
    </header>
    <section>
      <h2 class="bp-section-title">Neue Konten</h2>
      <div class="bp-card">
        <div v-for="request in requests" :key="request.userId" class="request">
          <PlayerAvatar
            :name="request.name"
            :image-id="request.player?.imageId"
          />
          <p class="text">
            <b>{{ request.email ?? "Ein Konto ohne E-Mail" }}</b>
            möchte <b>{{ request.name }}</b> sein ·
            {{ formatDate(request.createdAt) }}
            <span v-if="!request.player" class="bp-tag">neuer Spieler</span>
            <span v-if="request.isTaken" class="taken"
              >Dieser Spieler gehört schon einem anderen Konto.</span
            >
          </p>
          <div class="buttons">
            <button
              type="button"
              class="bp-btn"
              :disabled="isBusy"
              @click="answer(request, false)"
            >
              Ablehnen
            </button>
            <button
              type="button"
              class="bp-btn accept"
              :disabled="isBusy || request.isTaken"
              @click="answer(request, true)"
            >
              Bestätigen
            </button>
          </div>
          <AccountPlayerForm
            v-if="changingId === request.userId"
            class="change"
            :user-id="request.userId"
            @saved="onPlayerSaved"
          />
          <button
            v-else
            type="button"
            class="other"
            @click="changingId = request.userId"
          >
            Ist jemand anderes?
          </button>
        </div>
        <p v-if="!requests.length" class="bp-empty">Keine neuen Konten</p>
      </div>
    </section>

    <section class="list">
      <h2 class="bp-section-title">Alle Konten ({{ accounts.length }})</h2>
      <SearchField v-model="search" placeholder="Name oder E-Mail suchen" />
      <div
        v-if="status === 'pending' && !accounts.length"
        class="bp-skeleton"
        style="height: 240px"
      />
      <p v-else-if="!results.length" class="bp-empty">Kein Konto gefunden</p>
      <div v-else class="bp-card">
        <button
          v-for="account in results"
          :key="account.id"
          type="button"
          class="bp-row"
          @click="open(account)"
        >
          <PlayerAvatar
            :name="account.name ?? account.email ?? '?'"
            :image-id="account.player?.imageId"
          />
          <span class="bp-row-main"
            ><span class="bp-row-title">{{
              account.name ?? "Noch kein Spieler"
            }}</span
            ><span class="bp-row-text">{{ account.email }}</span></span
          >
          <span class="tags"
            ><span v-if="account.isPending" class="bp-tag">neu</span
            ><span v-if="!account.isActive" class="bp-tag">gesperrt</span
            ><span v-for="role in account.roles" :key="role" class="bp-tag">{{
              ROLES[role].label
            }}</span></span
          >
          <i class="pi pi-chevron-right" />
        </button>
      </div>
    </section>
    <AccountSheet
      v-if="selected"
      v-model:visible="isOpen"
      :account="selected"
      @changed="reload"
    />
  </div>
</template>

<style scoped>
.accounts {
  display: flex;
  flex-direction: column;
  gap: 22px;
}
.request {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--bp-border);
}
.request:last-child {
  border-bottom: 0;
}
.text {
  flex: 1 1 200px;
  min-width: 0;
  font-size: 14px;
  overflow-wrap: anywhere;
}
.text b {
  color: var(--bp-text-strong);
}
.taken {
  display: block;
  color: var(--bp-danger-strong);
}
.buttons {
  display: flex;
  flex: 1 1 240px;
  gap: 8px;
}
.change,
.other {
  flex: 1 1 100%;
}
.other {
  padding: 4px;
  border: 0;
  background: none;
  color: var(--bp-text-muted);
  font-size: 13px;
}
.buttons .bp-btn {
  flex: 1;
}
.accept,
.accept:hover:not(:disabled) {
  border-color: #1a8449;
  background: #1a8449;
  color: white;
}
.list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.list .bp-section-title {
  margin: 0;
}
.tags {
  display: flex;
  flex-shrink: 0;
  max-width: 40%;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px;
}
</style>

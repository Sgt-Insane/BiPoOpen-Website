<script setup lang="ts">
import {
  getKnechtJoinPath,
  LOBBY_PATH,
  type LocationInput,
} from "@bipo/shared";
import { useToast } from "primevue/usetoast";

// Lobby vor einem Spiel mit mehreren Handys. Sind alle bereit, legt der Server das Spiel an und es geht im Knecht weiter.
// Die Adresse traegt die PIN, damit Teilen und Neuladen funktionieren. Fester Schluessel: Sie wechselt, ohne dass die Seite neu aufgeht
definePageMeta({ isGray: true, key: "mitspielen" });

const CHEERS_MS = 1700;
const RESULT_MS = 3000;

const route = useRoute();
const code = computed(() => String(route.params.code ?? "").replace(/\D/g, ""));
usePageMeta(
  () => (code.value ? "Spiel mit uns BiPo!" : "Mit anderen spielen"),
  () =>
    code.value
      ? `Komm in die Lobby, PIN ${code.value}`
      : "Jeder trägt seine Würfe selbst ein",
  { icon: "phones" },
);

const api = useApi();
const toast = useToast();
const { isBusy, run } = useAction();
const { name, setLobbyName } = useProfile();
const { ensureViewer } = useViewer();
const {
  lobby,
  storedCode,
  isOffline,
  create,
  join,
  resume,
  bump,
  leave,
  forget,
  suspend,
  swap,
  setKind,
  setReady,
  addGuest,
  removePlayer,
} = useLobby();
const isLoading = ref(true);

// ─── Anstossen, auch in der Lobby: So kommen weitere Handys dazu ───
const bumpState = ref<"idle" | "searching" | "none">("idle");
const isCheering = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;
const showFor = (ms: number, end: () => void) => {
  clearTimeout(timer);
  timer = setTimeout(end, ms);
};
const search = async () => {
  if (!name.value || isBusy.value || lobby.value?.live) return;
  bumpState.value = "searching";
  const playerCount = lobby.value?.players.length ?? 0;
  // Ein neuer Stoss ersetzt auf dem Server den alten
  const isFound = await bump().catch((error: Error) => {
    toast.add({ severity: "error", summary: error.message, life: 5000 });
    return false;
  });
  bumpState.value = isFound ? "idle" : "none";
  if (isFound && lobby.value && lobby.value.players.length > playerCount) {
    navigator.vibrate?.([60, 40, 60]);
    isCheering.value = true;
  }
  showFor(isFound ? CHEERS_MS : RESULT_MS, () => {
    isCheering.value = false;
    bumpState.value = "idle";
  });
};
const {
  sensor,
  sway,
  bumpedAt,
  direction,
  start: startSensor,
} = useBump(() => {
  if (bumpState.value !== "searching") void search();
});

// ─── Beitreten ───
const enter = async (pin: string) => {
  await run(async () => {
    if ((await resume(pin)) || !name.value) return;
    try {
      await join(pin);
    } catch (error) {
      // Ohne Lobby gestartetes Spiel: Der Knecht fragt dort, wer man ist
      const isGame =
        error instanceof ApiRequestError &&
        error.status === 404 &&
        (await unwrap(api.live.peek.post({ code: pin })).catch(() => null));
      if (!isGame) throw error;
      window.location.assign(getKnechtJoinPath({ code: pin }));
    }
  });
};
const enterFromRoute = async () => {
  if (code.value) return enter(code.value);
  // Aus "Spiel eintragen": immer eine neue Runde, die alte Lobby steht dort extra
  if (route.query.neu !== undefined) setLobbyName(null);
  else if (storedCode.value) await resume(storedCode.value).catch(() => {});
};
onMounted(async () => {
  // Ohne Netz geht es ohne Konto weiter
  await ensureViewer().catch(() => {});
  await enterFromRoute();
  isLoading.value = false;
});
onBeforeUnmount(() => {
  clearTimeout(timer);
  suspend();
});
watch(
  () => lobby.value?.code,
  (next, old) => {
    if (!isLoading.value || next)
      void navigateTo(next ? `${LOBBY_PATH}/${next}` : LOBBY_PATH, {
        replace: true,
      });
    if (old && !next && !isLeaving)
      toast.add({
        severity: "info",
        summary: "Du bist nicht mehr in dieser Lobby",
        life: 4000,
      });
  },
);

let isLeaving = false;
const quit = async () => {
  isLeaving = true;
  await run(leave);
  isLeaving = false;
};
const share = async () => {
  const url = `${window.location.origin}${LOBBY_PATH}/${lobby.value!.code}`;
  if (navigator.share)
    return navigator
      .share({
        title: "Spiel mit uns BiPo!",
        text: `Komm in die Lobby, PIN ${lobby.value!.code}`,
        url,
      })
      .catch(() => {});
  await run(() => navigator.clipboard.writeText(url), "Link kopiert");
};

// ─── Start ───
const location = ref<LocationInput | null>(null);
const locationField = useTemplateRef("locationField");
const changeReady = (isReady: boolean) =>
  run(async () => {
    if (isReady) await locationField.value?.settle();
    await setReady(isReady, location.value);
  });
const isStarting = ref(false);
watch(lobby, (current) => {
  if (!current?.live || isStarting.value) return;
  isStarting.value = true;
  const path = getKnechtJoinPath({ ...current.live, lobby: current.code });
  forget();
  rememberPlayers(current.players.map(({ name }) => name));
  window.location.assign(path);
});
</script>

<template>
  <div class="lobby">
    <PageHeader
      title="Mit anderen spielen"
      subtitle="Jeder trägt seine Würfe selbst ein"
    >
      <template v-if="lobby && isOffline" #actions
        ><span class="bp-tag">Offline</span></template
      >
    </PageHeader>
    <p v-if="isStarting" class="bp-empty">
      <i class="pi pi-spin pi-spinner" /> Spiel wird gestartet …
    </p>
    <div
      v-else-if="isLoading"
      class="bp-skeleton"
      style="height: 420px"
      aria-busy="true"
    />
    <template v-else-if="!name && !lobby">
      <p v-if="code" class="invite">
        Du bist in die Lobby <b>{{ code }}</b> eingeladen.
      </p>
      <LobbyName
        @saved="
          setLobbyName($event);
          if (code) enter(code);
          startSensor();
        "
      />
    </template>
    <LobbyRoom
      v-else-if="lobby"
      :lobby="lobby"
      :is-busy="isBusy"
      @share="share"
      @swap="run(swap)"
      @kind="run(() => setKind($event))"
      @ready="changeReady"
      @leave="quit"
      @add="(guest, side) => run(() => addGuest(guest, side))"
      @remove="run(() => removePlayer($event))"
    >
      <LocationField
        v-if="lobby.isHost"
        ref="locationField"
        v-model="location"
        detect
      />
    </LobbyRoom>
    <LobbyConnect
      v-else
      :state="bumpState"
      :sensor="sensor"
      :bumped-at="bumpedAt"
      :sway="sway"
      :direction="direction"
      :is-busy="isBusy"
      @activate="startSensor"
      @bump="search"
      @create="run(create)"
      @join="enter"
    />

    <Transition name="cheers">
      <div v-if="isCheering" class="cheers" aria-live="polite">
        <div class="cups">
          <LobbyCup :side="0" is-sloshing :direction="1" /><LobbyCup
            :side="1"
            is-sloshing
          />
        </div>
        <b>Prost!</b>
        <span>Ihr seid in einer Lobby</span>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.lobby {
  max-width: 560px;
  margin: 0 auto;
  padding-top: 8px;
}
.invite {
  margin: 0 0 12px;
  color: var(--bp-text-strong);
}
.cheers {
  position: fixed;
  z-index: 1500;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: var(--bp-surface);
  color: var(--bp-text-secondary);
  font-weight: 600;
}
.cheers b {
  color: var(--bp-text-strong);
  font-size: 40px;
  font-weight: 900;
}
.cups {
  display: flex;
  gap: 14px;
}
.cups svg {
  width: 96px;
  height: 116px;
}
.cheers-enter-active,
.cheers-leave-active {
  transition: opacity 0.25s ease;
}
.cheers-enter-from,
.cheers-leave-to {
  opacity: 0;
}
</style>

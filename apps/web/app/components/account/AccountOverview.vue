<script setup lang="ts">
import {
  ADMIN_PATH,
  getPlayerPath,
  PUSH_SETTINGS_PATH,
  ROLES,
  type Viewer,
} from "@bipo/shared";

defineProps<{ user: NonNullable<Viewer["user"]> }>();
const api = useApi();
const { can, updateViewer } = useViewer();
const { run } = useAction();

// Neue Konten warten auf einen Super-Admin
const requestCount = ref(0);
onMounted(async () => {
  if (!can("account.manage")) return;
  const requests = await unwrap(api.manage["player-requests"].get()).catch(
    () => [],
  );
  requestCount.value = requests.length;
});
const leave = () =>
  run(() => updateViewer(unwrap(api.auth.logout.post())), "Abgemeldet");
</script>

<template>
  <div class="AccountOverview">
    <div class="bp-card head">
      <PlayerAvatar
        v-if="user.player"
        :name="user.player.name"
        :image-id="user.player.imageId"
      />
      <span v-else class="empty"><i class="pi pi-user" /></span>
      <div class="text">
        <h1>{{ user.name ?? "Mein Konto" }}</h1>
        <p v-if="user.email">{{ user.email }}</p>
        <p v-if="user.roles.length" class="roles">
          <span
            v-for="role in user.roles"
            :key="role"
            :class="`role role-${role}`"
            >{{ ROLES[role].label }}</span
          >
        </p>
      </div>
    </div>

    <div v-if="user.isPending || !user.player" class="bp-notice player">
      <p v-if="user.isPending">
        <b>Wartet auf Bestätigung.</b> Ein Super-Admin prüft noch, ob du
        wirklich {{ user.name }} bist. Bis dahin kannst du alles ganz normal
        nutzen.
      </p>
      <p v-else><b>Wer bist du?</b> Verknüpfe dein Konto mit deinem Spieler.</p>
      <NuxtLink
        to="/Profil/Spieler"
        class="bp-btn bp-btn--small"
        :class="{ 'bp-btn--primary': !user.isPending }"
        >{{ user.isPending ? "Das bin ich nicht" : "Spieler wählen" }}</NuxtLink
      >
    </div>

    <div class="bp-card">
      <!-- Ohne Spieler fuehrt er zur Auswahl. Ein neuer Spieler hat erst nach der Bestaetigung ein Profil -->
      <AccountRow
        :to="
          user.player
            ? getPlayerPath(user.player)
            : user.isPending
              ? undefined
              : '/Profil/Spieler'
        "
        :text="
          user.player
            ? undefined
            : user.isPending
              ? 'Gibt es, sobald du bestätigt bist'
              : 'Wähle zuerst deinen Spieler'
        "
        icon="pi-user"
        tone="red"
        title="Mein Spielerprofil"
      />
      <AccountRow
        to="/Profil/Einstellungen"
        icon="pi-cog"
        title="Konto & Einstellungen"
      />
      <AccountRow
        :to="PUSH_SETTINGS_PATH"
        icon="pi-bell"
        tone="gold"
        title="Benachrichtigungen"
      />
      <AccountRow
        to="/Profil/Darstellung"
        icon="pi-palette"
        tone="violet"
        title="Darstellung"
      />
    </div>

    <section v-if="can('competition.manage') || can('developer.use')">
      <h2 class="bp-section-title">Verwaltung</h2>
      <div class="bp-card">
        <AccountRow
          v-if="can('competition.manage')"
          :href="requestCount ? `${ADMIN_PATH}konten` : ADMIN_PATH"
          icon="pi-shield"
          tone="blue"
          title="Admin-Bereich"
          :badge="requestCount"
        />
        <AccountRow
          v-if="can('developer.use')"
          to="/Profil/Entwickler"
          icon="pi-code"
          tone="violet"
          title="Entwickler"
        />
        <AccountRow
          v-if="can('account.manage')"
          to="/Profil/Aufnahmen"
          icon="pi-video"
          tone="red"
          title="Aufnahmen"
        />
      </div>
    </section>

    <AccountAbout />
    <button type="button" class="bp-btn bp-btn--wide" @click="leave">
      <i class="pi pi-sign-out" />Abmelden
    </button>
  </div>
</template>

<style scoped>
.AccountOverview {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding-top: 12px;
}
.head {
  --avatar-size: 64px;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px;
}
.empty {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  background: var(--bp-fill);
  color: var(--bp-text-muted);
}
.empty .pi {
  font-size: 26px;
}
.text {
  min-width: 0;
  color: var(--bp-text-muted);
  font-size: 14px;
  overflow-wrap: anywhere;
}
h1 {
  color: var(--bp-text-strong);
  font-size: 20px;
  font-weight: 800;
  line-height: 1.25;
}
.roles {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}
.role {
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--bp-primary-weak);
  color: var(--bp-primary-text);
  font-size: 12px;
  font-weight: 700;
}
.role-crew {
  background: var(--bp-gold-weak);
  color: var(--bp-gold);
}
.role-developer {
  background: var(--bp-violet-weak);
  color: var(--bp-violet);
}
.player {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
}
</style>

<script setup lang="ts">
import { LOBBY_PATH } from "@bipo/shared";

definePageMeta({ isGray: true });
usePageMeta("Mein Profil", "Wer auf diesem Handy spielt", { icon: "profile" });
const { player } = useProfile();
const { storedCode } = useLobby();
// Gefilmte Spiele liegen nur auf diesem Handy, auch wenn gerade kein Spiel laeuft
const recordingCount = ref(0);
onMounted(async () => {
  recordingCount.value = (await listRecordings().catch(() => [])).length;
});
</script>

<template>
  <div class="profile">
    <PageHeader title="Mein Profil" />
    <ProfilePicker />
    <div class="bp-card links">
      <NuxtLink v-if="player" :to="getPlayerPath(player)" class="bp-row">
        <span class="bp-row-main"
          ><span class="bp-row-title">Meine Statistiken</span
          ><span class="bp-row-text">Spiele, Elo und Abzeichen</span></span
        ><i class="pi pi-chevron-right" />
      </NuxtLink>
      <NuxtLink
        :to="storedCode ? `${LOBBY_PATH}/${storedCode}` : LOBBY_PATH"
        class="bp-row"
        @click="requestBumpPermission"
      >
        <span class="bp-row-main"
          ><span class="bp-row-title">{{
            storedCode
              ? `Zurück in die Lobby ${storedCode}`
              : "Mit anderen spielen"
          }}</span
          ><span class="bp-row-text"
            >Jeder trägt seine Würfe selbst ein</span
          ></span
        ><i class="pi pi-chevron-right" />
      </NuxtLink>
      <NuxtLink v-if="recordingCount" to="/Aufnahme" class="bp-row">
        <span class="bp-row-main"
          ><span class="bp-row-title">Aufnahmen ({{ recordingCount }})</span
          ><span class="bp-row-text"
            >Gefilmte Spiele, nur auf diesem Handy</span
          ></span
        ><i class="pi pi-chevron-right" />
      </NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.profile {
  max-width: 560px;
  margin: 0 auto;
  padding-top: 8px;
}
.links {
  margin-top: 14px;
}
</style>

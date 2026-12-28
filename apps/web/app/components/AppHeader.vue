<script setup lang="ts">
import { LOBBY_PATH, PROFILE_PATH, PUSH_SETTINGS_PATH } from "@bipo/shared";
import logoDark from "../assets/logo-dark.svg";

const route = useRoute();
const { isSearchOpen, isTournamentsOpen, isAddGameOpen } = useSheets();
const { isDark, toggleColorScheme } = useColorScheme();
const { canInstall, install } = usePwaInstall();
const { isWinter } = useWinter();
const { status: pushStatus } = usePush();
const { name: profileName, player } = useProfile();
const { storedCode } = useLobby();
</script>

<template>
  <header class="AppHeader">
    <NuxtLink to="/" class="logo" aria-label="Startseite">
      <AppLogo class="logo-light" />
      <img :src="logoDark" alt="" class="logo-dark" />
    </NuxtLink>

    <!-- Am Handy steht die Navigation unten (AppBottomNav) -->
    <nav class="nav" aria-label="Hauptnavigation">
      <template v-for="item in MAIN_NAV_ITEMS" :key="item.label">
        <NuxtLink
          v-if="item.to"
          :to="item.to"
          class="nav-item"
          :class="{
            'is-active': isNavItemActive(item, route, isTournamentsOpen),
          }"
          ><img :src="item.icon" alt="" />{{ item.label }}</NuxtLink
        >
        <button
          v-else
          type="button"
          class="nav-item"
          :class="{
            'is-active': isNavItemActive(item, route, isTournamentsOpen),
          }"
          @click="isTournamentsOpen = true"
        >
          <img :src="item.icon" alt="" />{{ item.label }}
        </button>
      </template>
    </nav>
    <button
      type="button"
      class="add"
      aria-label="Spiel eintragen"
      @click="isAddGameOpen = true"
    >
      <i class="pi pi-plus" /><span>Spiel eintragen</span>
    </button>

    <div class="actions">
      <button
        v-if="canInstall"
        type="button"
        class="install"
        aria-label="App installieren"
        @click="install"
      >
        <i class="pi pi-download" /><span>App</span>
      </button>
      <button
        type="button"
        class="bp-round-btn"
        :aria-label="isDark ? 'Helles Design' : 'Dunkles Design'"
        @click="toggleColorScheme"
      >
        <i class="pi" :class="isDark ? 'pi-sun' : 'pi-moon'" />
      </button>
      <NuxtLink
        :to="PUSH_SETTINGS_PATH"
        class="bp-round-btn"
        aria-label="Benachrichtigungen"
        ><BellIcon :is-filled="pushStatus === 'active'"
      /></NuxtLink>
      <button
        type="button"
        class="bp-round-btn"
        aria-label="Spieler suchen"
        @click="isSearchOpen = true"
      >
        <i class="pi pi-search" />
      </button>
      <NuxtLink
        :to="storedCode ? `${LOBBY_PATH}/${storedCode}` : PROFILE_PATH"
        class="bp-round-btn profile"
        :aria-label="
          storedCode
            ? 'Zurück in die Lobby'
            : profileName
              ? `Profil von ${profileName}`
              : 'Profil'
        "
      >
        <PlayerAvatar
          v-if="profileName"
          :name="profileName"
          :image-id="player?.imageId"
        /><i v-else class="pi pi-user" />
        <span v-if="storedCode" class="dot" />
      </NuxtLink>
    </div>
    <LazyWinterLights v-if="isWinter" />
  </header>
</template>

<style scoped>
.AppHeader {
  position: fixed;
  z-index: 99;
  top: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  height: var(--app-header-height);
  padding: 0 5%;
  background: var(--bp-surface);
}
/* Gibt als Einziges nach, wenn es eng wird */
.logo {
  flex: 0 1 auto;
  min-width: 0;
}
.logo img {
  display: block;
  width: 210px;
  max-width: 100%;
  height: 33px;
  object-fit: contain;
}
.logo .logo-dark,
:global(html.bp-dark .AppHeader .logo-light) {
  display: none;
}
:global(html.bp-dark .AppHeader .logo .logo-dark) {
  display: block;
}
.nav {
  display: flex;
  flex-shrink: 0;
  gap: 6px;
  margin-left: auto;
}
.nav-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border: 0;
  border-radius: 999px;
  background: none;
  color: var(--bp-text);
  font-size: 15px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
}
.nav-item:hover {
  background: var(--bp-fill-soft);
}
.nav-item img {
  width: 32px;
  height: 32px;
  object-fit: contain;
  filter: grayscale(1) contrast(1.3) brightness(0.85);
  opacity: 0.8;
}
.nav-item.is-active {
  background: none;
  color: var(--main-color);
}
.nav-item.is-active img {
  filter: none;
  opacity: 1;
}
.add,
.install {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 38px;
  padding: 0 16px;
  border: 0;
  border-radius: 999px;
  background: var(--main-color);
  color: white;
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
}
.add:hover,
.install:hover {
  background: #d4434f;
}
.add .pi,
.install .pi {
  font-size: 12px;
  font-weight: 700;
}
.actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
}
.profile {
  --avatar-size: 100%;
  position: relative;
}
.profile .PlayerAvatar {
  font-size: 13px;
}
.dot {
  position: absolute;
  top: 0;
  right: 0;
  width: 11px;
  height: 11px;
  border: 2px solid var(--bp-surface);
  border-radius: 50%;
  background: var(--main-color);
}

/* App-Button nur als Symbol, wo der Platz fuer die Beschriftung fehlt */
@media (width <= 460px) or (900px < width < 1440px) {
  .install {
    width: 38px;
    padding: 0;
  }
  .install span {
    display: none;
  }
}
@media (900px < width < 1440px) {
  .AppHeader {
    padding: 0 2.5%;
  }
}
@media (900px < width < 1280px) {
  .nav-item img {
    display: none;
  }
}
@media (900px < width < 1150px) {
  .nav-item {
    padding: 8px 10px;
  }
  .add {
    width: 38px;
    padding: 0;
  }
  .add span {
    display: none;
  }
}
@media (width < 1024px) {
  .logo img {
    width: 150px;
    height: 25px;
  }
}
@media (width <= 900px) {
  .AppHeader {
    padding: 0 2.5%;
  }
  .nav,
  .add {
    display: none;
  }
  .actions {
    margin-left: auto;
  }
  .install {
    height: 34px;
  }
}
@media (width <= 460px) {
  .install {
    width: 34px;
  }
}
</style>

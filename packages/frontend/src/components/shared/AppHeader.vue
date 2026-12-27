<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import router from '@/router.js';
import { MAIN_NAV_ITEMS, MainNavItem, isMainNavItemActive } from './mainNav';
import { useTournamentPicker } from './useTournamentPicker';
import { usePwaInstall } from './usePwaInstall';
import { useAddGame } from './GameEntry/useAddGame';
import { usePlayerSearch } from './usePlayerSearch';
import { PUSH_SETTINGS_PATH, usePushNotifications } from './usePushNotifications';
import { useColorScheme } from './useColorScheme';
import BellIcon from './BellIcon.vue';
import Avatar from './Avatar.vue';
import { useProfile } from '@/components/frontend/multiplayer/useProfile';
import { useMultiplayerSession } from '@/components/frontend/multiplayer/useMultiplayerSession';
import WinterLights from './winter/WinterLights.vue';
import { winterThemeActive } from './winter/winterTheme';

const route = useRoute();
const { tournamentPickerVisible, openTournamentPicker } = useTournamentPicker();
const { openAddGame } = useAddGame();
const { openPlayerSearch } = usePlayerSearch();
const { canInstall, isInstalled, installPwa } = usePwaInstall();
const { isActive: isPushActive } = usePushNotifications();
const { isDark, toggleColorScheme } = useColorScheme();
const { profileName } = useProfile();
const { storedCode } = useMultiplayerSession();

const scrollToTop = () => {
	if((router as any).path == "/"){
		document.getElementsByTagName("html")[0].style.scrollBehavior = "smooth";
		setTimeout(() => { window.scrollTo(0, 0); }, 0);
		setTimeout(() => { document.getElementsByTagName("html")[0].style.scrollBehavior = ""; }, 1000);
	}
}

const onNavClick = (item: MainNavItem) => {
	if(item.to)
		router.push(item.to);
	else
		openTournamentPicker();
}

// Dark Mode: Schriftzug hell statt dunkelblau
const logoLight = new URL(`/src/assets/Logo_Website.svg`, import.meta.url).href;
const logoDark = new URL(`/src/assets/Logo_Website_Dark.svg`, import.meta.url).href;
const logo = computed(() => isDark.value ? logoDark : logoLight);
</script>

<template>
	<div class="AppHeader">

		<div class="ap-header">
			<div class="ap-logo">
				<router-link to="/" @click="scrollToTop()">
					<img :src="logo" alt="">
				</router-link>
			</div>

			<!-- Desktop navigation (mobile uses AppBottomNav) -->
			<nav class="ap-nav">
				<button
					v-for="item in MAIN_NAV_ITEMS"
					:key="item.label"
					type="button"
					class="ap-nav-item"
					:class="{ 'ap-nav-item-active': isMainNavItemActive(item, route, tournamentPickerVisible) }"
					@click="onNavClick(item)"
				>
					<img :src="item.icon" alt="" class="ap-nav-icon">
					{{ item.label }}
				</button>
			</nav>

			<!-- Spiel eintragen (mobil: Plus in AppBottomNav) -->
			<button type="button" class="ap-add-btn" aria-label="Spiel eintragen" @click="openAddGame()">
				<i class="pi pi-plus ap-add-icon"></i>
				<span class="ap-add-label">Spiel eintragen</span>
			</button>

			<div class="ap-actions">
				<!-- PWA install -->
				<button
					v-if="canInstall && !isInstalled"
					type="button"
					class="ap-install-btn"
					aria-label="App installieren"
					@click="installPwa"
				>
					<i class="pi pi-download ap-install-icon"></i>
					<span class="ap-install-label">App</span>
				</button>

				<!-- Hell / Dunkel: ohne Klick folgt die Seite dem System, die Wahl bleibt gespeichert -->
				<button
					type="button"
					class="ap-round-btn"
					:aria-label="isDark ? 'Helles Design' : 'Dunkles Design'"
					@click="toggleColorScheme()"
				>
					<i class="pi" :class="isDark ? 'pi-sun' : 'pi-moon'"></i>
				</button>

				<!-- Benachrichtigungen: Kontur = aus, gefuellt = aktiv.
				     Spaeter: roter Punkt bei Neuem und Liste der letzten Pushes, bis dahin direkt die Einstellungen -->
				<router-link
					:to="PUSH_SETTINGS_PATH"
					class="ap-round-btn"
					:class="{ 'ap-round-btn--active': route.path === PUSH_SETTINGS_PATH }"
					:aria-label="isPushActive ? 'Benachrichtigungen (aktiv)' : 'Benachrichtigungen'"
				>
					<BellIcon :filled="isPushActive"/>
				</router-link>

				<!-- Spielersuche -->
				<button type="button" class="ap-round-btn" aria-label="Spieler suchen" @click="openPlayerSearch()">
					<i class="pi pi-search"></i>
				</button>

				<!-- Profil: Standard-Spieler dieses Handys, von dort aus Spiel starten -->
				<router-link
					to="/Profil"
					class="ap-round-btn ap-profile-btn"
					:class="{ 'ap-round-btn--active': route.path === '/Profil' || route.path.startsWith('/Mitspielen') }"
					:aria-label="profileName ? `Profil von ${profileName}` : 'Profil'"
				>
					<Avatar v-if="profileName" :name="profileName" class="ap-profile-avatar" :lazy="false"/>
					<i v-else class="pi pi-user"></i>
					<span v-if="storedCode" class="ap-profile-badge" aria-label="Laufendes Spiel">🎯</span>
				</router-link>
			</div>
		</div>

		<!-- Winter-Theme: Lichterkette unter dem Header -->
		<WinterLights v-if="winterThemeActive"/>

	</div>
</template>

<style scoped>
.AppHeader{
	width: 100%;
	height: var(--app-header-height);
	z-index: 99;
	position: fixed;
	top: 0px;
	filter: drop-shadow(0px 0px 100px rgba(255, 255, 255, 0.295));
	padding: 0 5%;
	background: var(--bp-surface);
	display: flex;
	align-items: center;
}
/* Heller Schein unter dem Header wirkt im Dark Mode wie ein grauer Schleier */
:global(html.bp-dark .AppHeader){
	filter: none;
}

.ap-header{
	width: 100%;
	display: flex;
	align-items: center;
	gap: 12px;
}

/* LOGO + NAME: gibt als Einziges nach, wenn es eng wird (Seitenverhaeltnis bleibt) */
.ap-logo{
	flex: 0 1 auto;
	min-width: 0;
}
.ap-logo a{
	display: flex;
	justify-content: center;
	align-items: center;
}
.ap-logo img{
	width: 210px;
	height: 33px;
	max-width: 100%;
	object-fit: contain;
}

/* NAV (Desktop) */
.ap-nav{
	margin-left: auto;
	display: flex;
	flex-shrink: 0;
	gap: 6px;
}
.ap-nav-item{
	display: flex;
	align-items: center;
	gap: 6px;
	padding: 8px 14px;
	border: none;
	border-radius: 999px;
	background: transparent;
	color: var(--bp-text);
	font-weight: 600;
	font-size: 15px;
	white-space: nowrap;
	transition: .2s background ease, .2s color ease;
}
.ap-nav-item:hover{
	background: var(--bp-fill-soft);
}
.ap-nav-item-active,
.ap-nav-item-active:hover{
	color: var(--main-color);
	background: transparent;
}
.ap-nav-icon{
	width: 32px;
	height: 32px;
	object-fit: contain;
	filter: grayscale(1) contrast(1.3) brightness(.85);
	opacity: .8;
	transition: .2s filter ease, .2s opacity ease;
}
.ap-nav-item-active .ap-nav-icon{
	filter: grayscale(0) contrast(1) brightness(1);
	opacity: 1;
}

/* SPIEL EINTRAGEN (Desktop) */
.ap-add-btn{
	display: flex;
	align-items: center;
	flex-shrink: 0;
	gap: 6px;
	padding: 9px 16px;
	border: none;
	border-radius: 999px;
	background: var(--main-color);
	color: white;
	font-weight: 700;
	font-size: 14px;
	line-height: 1;
	white-space: nowrap;
	transition: .2s background ease;
}
.ap-add-btn:hover{
	background: #d4434f;
}
.ap-add-icon{
	font-size: 12px;
	font-weight: 700;
}

/* PWA INSTALL + SPIELERSUCHE */
.ap-actions{
	display: flex;
	align-items: center;
	flex-shrink: 0;
	gap: 8px;
}

.ap-install-btn{
	display: flex;
	align-items: center;
	gap: 6px;
	padding: 7px 14px;
	border: none;
	border-radius: 999px;
	background: var(--main-color);
	color: white;
	font-weight: 700;
	font-size: 14px;
	line-height: 1;
	transition: .2s background ease;
}
.ap-install-btn:hover{
	background: #d4434f;
}
.ap-install-icon{
	font-size: 13px;
	font-weight: 700;
}

.ap-round-btn{
	display: flex;
	align-items: center;
	justify-content: center;
	width: 38px;
	height: 38px;
	padding: 0;
	border: none;
	border-radius: 50%;
	background: var(--bp-fill-soft);
	color: var(--bp-text-strong);
	transition: .2s background ease;
}
.ap-round-btn:hover{
	background: var(--bp-fill-strong);
	color: var(--bp-text-strong);
}
.ap-round-btn .pi{
	font-size: 15px;
	font-weight: 700;
}
.ap-round-btn .BellIcon{
	font-size: 18px;
}
.ap-round-btn--active{
	color: var(--main-color);
}
.ap-profile-btn{
	position: relative;
	overflow: visible;
}
.ap-profile-avatar{
	width: 100% !important;
	height: 100% !important;
	font-size: 13px;
}
.ap-round-btn--active .ap-profile-avatar{
	box-shadow: 0 0 0 2px var(--main-color);
	border-radius: 50%;
}
.ap-profile-badge{
	position: absolute;
	right: -4px;
	bottom: -4px;
	font-size: 12px;
	line-height: 1;
}

/* App-Button nur als Symbol, wo der Platz fuer die Beschriftung fehlt */
@media (width <= 460px) or (900px < width < 1440px){
	.ap-install-label{
		display: none;
	}
	.AppHeader .ap-install-btn{
		justify-content: center;
		width: 38px;
		height: 38px;
		padding: 0;
	}
}

/* DESKTOP SCHMAL: stufenweise Platz sparen, damit nichts ueber das Logo laeuft */
@media (900px < width < 1440px){
	.AppHeader{
		padding: 0 2.5%;
	}
}
@media (900px < width < 1280px){
	.ap-nav-icon{
		display: none;
	}
}
@media (900px < width < 1150px){
	.ap-nav-item{
		padding: 8px 10px;
	}
	.ap-add-label{
		display: none;
	}
	.ap-add-btn{
		justify-content: center;
		width: 38px;
		height: 38px;
		padding: 0;
	}
}
@media (900px < width < 1024px){
	.ap-logo img{
		width: 150px;
		height: 25px;
	}
}

/*MOBILE*/
@media (width <= 900px){
	.AppHeader{
		padding: 0 2.5%;
	}
	.ap-logo img{
		width: 150px;
		height: 25px;
	}
	.ap-nav,
	.ap-add-btn{
		display: none;
	}
	.ap-actions{
		margin-left: auto;
	}
	.ap-install-btn{
		padding: 6px 12px;
		font-size: 13px;
	}
	.ap-round-btn{
		width: 34px;
		height: 34px;
	}
	.ap-round-btn .pi{
		font-size: 14px;
	}
	.ap-round-btn .BellIcon{
		font-size: 17px;
	}
}

/*MOBILE S: Platz fuer App-Button und vier runde Buttons*/
@media (width <= 460px){
	.ap-header{
		gap: 8px;
	}
	.AppHeader .ap-install-btn{
		width: 34px;
		height: 34px;
	}
}
@media (width <= 360px){
	.ap-logo img{
		width: 128px;
		height: 21px;
	}
	.ap-actions{
		gap: 5px;
	}
}
</style>

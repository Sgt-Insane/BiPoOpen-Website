<script setup lang="ts">

const { viewer, logout } = useViewer();
const { isDark, toggleColorScheme } = useColorScheme();
const { run } = useAction();

const LINKS = [
    { to: '/', label: 'Spiele', icon: 'pi-list' },
    { to: '/wettbewerbe', label: 'Wettbewerbe', icon: 'pi-trophy' },
    { to: '/spieler', label: 'Spieler', icon: 'pi-users' },
    { to: '/orte', label: 'Orte', icon: 'pi-map-marker' },
    { to: '/meilen', label: 'Meilen', icon: 'pi-flag' },
];
const route = useRoute();
const isActive = (to: string) => (to === '/' ? route.path === '/' : route.path.startsWith(to));
const leave = async () => {
    if (await run(logout)) await navigateTo('/login');
};
</script>

<template>
    <div class="layout">
        <header class="head">
            <a href="/" aria-label="Zur Webseite"><AppLogo class="logo" /></a>
            <nav class="nav" aria-label="Verwaltung">
                <NuxtLink v-for="{ to, label, icon } in LINKS" :key="to" :to="to" class="nav-link" :class="{ 'nav-link--active': isActive(to) }" :aria-current="isActive(to) ? 'page' : undefined">
                    <i class="pi" :class="icon" />{{ label }}
                </NuxtLink>
            </nav>
            <button type="button" class="round" :aria-label="isDark ? 'Helles Design' : 'Dunkles Design'" @click="toggleColorScheme"><i class="pi" :class="isDark ? 'pi-sun' : 'pi-moon'" /></button>
            <button type="button" class="round" :aria-label="`${viewer?.user?.name} abmelden`" title="Abmelden" @click="leave"><i class="pi pi-sign-out" /></button>
        </header>
        <main class="page"><slot /></main>
        <GameSheets />
        <InfoBubble />
    </div>
</template>

<style scoped>
.head{
    position: sticky;
    z-index: 10;
    top: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    height: var(--app-header-height);
    padding: 0 max(16px, calc((100vw - 860px) / 2));
    border-bottom: 1px solid var(--bp-border);
    background: var(--bp-surface);
}
.logo{
    display: block;
    height: 32px;
}
.nav{
    display: flex;
    flex: 1;
    justify-content: center;
    gap: 24px;
}
.nav-link{
    display: flex;
    align-items: center;
    gap: 8px;
    height: var(--app-header-height);
    border-bottom: 3px solid transparent;
    color: var(--bp-text-muted);
    font-weight: 700;
    text-decoration: none;
}
.nav-link:hover{
    color: var(--bp-text-strong);
}
.nav-link--active,
.nav-link--active:hover{
    border-color: var(--main-color);
    color: var(--main-color);
}
.round{
    display: flex;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    border: 0;
    border-radius: 50%;
    background: var(--bp-fill-soft);
    color: var(--bp-text-strong);
}
.round:hover{
    background: var(--bp-fill-strong);
}
.page{
    max-width: 860px;
    margin: 0 auto;
    padding: 28px 16px 60px;
}

/* Handy: Navigation unten wie auf der Webseite */
@media (width <= 900px){
    .head{
        justify-content: flex-end;
    }
    .head > a{
        margin-right: auto;
    }
    .logo{
        height: 26px;
    }
    .nav{
        position: fixed;
        z-index: 10;
        right: 0;
        bottom: 0;
        left: 0;
        justify-content: stretch;
        gap: 0;
        height: calc(var(--app-bottom-nav-height) + env(safe-area-inset-bottom));
        padding-bottom: env(safe-area-inset-bottom);
        border-top: 1px solid var(--bp-border);
        background: var(--bp-surface);
    }
    .nav-link{
        flex: 1;
        flex-direction: column;
        justify-content: center;
        gap: 4px;
        height: auto;
        border: 0;
        font-size: 12px;
    }
    .nav-link .pi{
        font-size: 18px;
    }
    .page{
        padding: 18px 12px calc(var(--app-bottom-nav-height) + env(safe-area-inset-bottom) + 28px);
    }
}
</style>

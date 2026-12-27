import type { RouteLocationNormalizedLoaded } from 'vue-router';
import league from '../assets/nav/league.webp';
import rules from '../assets/nav/regeln.webp';
import tournament from '../assets/nav/turnier.webp';
import ranking from '../assets/nav/weltrangliste.webp';

// Ohne Adresse: oeffnet die Auswahl der Turniere
export type MainNavItem = { label: string; icon: string; to?: string };
export const MAIN_NAV_ITEMS: MainNavItem[] = [
    { label: 'BiPo League', icon: league, to: '/League' },
    { label: 'BiPo Open', icon: tournament },
    { label: 'Weltrangliste', icon: ranking, to: '/Weltrangliste' },
    { label: 'Regeln', icon: rules, to: '/Regeln' },
];

export const isNavItemActive = ({ to }: MainNavItem, route: RouteLocationNormalizedLoaded, isPickerOpen: boolean) => {
    if (!to) return isPickerOpen || /^\/20\d\d(\/|$)/.test(route.path);
    return !isPickerOpen && route.path.toLowerCase().startsWith(to.toLowerCase());
};

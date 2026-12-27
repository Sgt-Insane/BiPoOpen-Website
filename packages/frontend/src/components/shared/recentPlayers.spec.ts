import { beforeEach, describe, expect, it } from 'vitest';
import { getDeviceStorage } from '@/util/deviceStorage';
import { rankPlayerNames } from './playerNameSearch';
import { getRecentPlayers, rememberPlayers } from './recentPlayers';

const names = ['Thomas Mann', 'Matthias Weck', 'Simon Weck', 'Jonas Weck'];
const counts = { 'Simon Weck': 300, 'Matthias Weck': 200, 'Jonas Weck': 100, 'Thomas Mann': 1 };

describe('Zuletzt eingetragene Spieler', () => {
    beforeEach(() => getDeviceStorage().clear());

    it('stellt den zuletzt eingetragenen Spieler nach vorne, ohne doppelte Namen', () => {
        rememberPlayers(['Simon Weck', 'Jonas Weck']);
        rememberPlayers(['Thomas Mann', ' simon weck ']);
        expect(getRecentPlayers()).toEqual(['simon weck', 'Thomas Mann', 'Jonas Weck']);
    });

    it('sortiert die Vorschlaege danach, der Rest bleibt nach Spielen', () => {
        rememberPlayers(['Jonas Weck', 'Thomas Mann']);
        expect(rankPlayerNames(names, '', counts, getRecentPlayers())).toEqual(['Thomas Mann', 'Jonas Weck', 'Simon Weck', 'Matthias Weck']);
        // Beim Tippen bleibt der Wortanfang wichtiger
        expect(rankPlayerNames(names, 's', counts, getRecentPlayers())).toEqual(['Simon Weck', 'Thomas Mann', 'Jonas Weck', 'Matthias Weck']);
        expect(rankPlayerNames(names, 'weck', counts, getRecentPlayers())).toEqual(['Jonas Weck', 'Simon Weck', 'Matthias Weck']);
    });

    it('kommt mit kaputten gespeicherten Daten zurecht', () => {
        getDeviceStorage().setItem('bipo_recent_players', '{kaputt');
        expect(getRecentPlayers()).toEqual([]);
        getDeviceStorage().setItem('bipo_recent_players', '[1, "Jonas Weck", null]');
        expect(getRecentPlayers()).toEqual(['Jonas Weck']);
    });
});

import { afterEach, describe, expect, it } from 'vitest';
import { createApp, h, type App } from 'vue';
import KnechtTurnEditor from './KnechtTurnEditor.vue';
import { useBiPoKnecht } from './useBiPoKnecht';

const team = (...names: string[]): Team => ({ _id: 'placeholder', players: names.map(name => ({ _id: 'placeholder', name, score: 0 })) });

let app: App | null = null;
afterEach(() => { app?.unmount(); app = null; });

describe('Ergebnisse im Wurf-Editor', () => {
    it('haben alle ein Symbol, auch „Vom Tisch“', () => {
        const root = document.createElement('div');
        app = createApp({
            setup() {
                const game = useBiPoKnecht({ _id: 'placeholder', team1: team('A', 'B'), team2: team('C', 'D') } as Match);
                game.start(0);
                game.throwMiss('miss');
                return () => h(KnechtTurnEditor, { game, turnIndex: 0 });
            },
        });
        app.mount(root);
        const outcomes = [...root.querySelectorAll('.kn-edit-section')][1].querySelectorAll('.kn-edit-chip');
        expect([...outcomes].some(chip => chip.textContent?.includes('Vom Tisch'))).toBe(true);
        outcomes.forEach(chip => expect(chip.querySelector('svg')?.childElementCount, chip.textContent ?? '').toBeGreaterThan(0));
    });
});

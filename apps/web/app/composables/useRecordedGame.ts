import type { LiveGame } from '@bipo/shared';

const RETRY_MS = 1500;

// Verfolgt das gefilmte Live-Spiel, nur lesend und auch im Hintergrund, damit kein Wurf fehlt. Bei einer Revanche geht es
// mit dem naechsten Spiel weiter
export const useRecordedGame = (onUpdate: (game: LiveGame, seenAt: number) => void) => {
    const api = useApi();
    const game = shallowRef<LiveGame | null>(null);
    const problem = ref<'missing' | 'offline' | null>(null);
    let run = 0;

    const watchGame = async (id: string) => {
        const current = ++run;
        game.value = null;
        problem.value = null;
        let since: number | undefined;
        for (;;) {
            // Jede Anfrage wartet beim Server, bis sich etwas aendert
            const result = await unwrap(api.live({ id }).get({ query: { since } })).catch((error: unknown) => error as Error);
            if (current !== run) return;
            if (result instanceof Error) {
                problem.value = result instanceof ApiRequestError && result.status === 404 ? 'missing' : 'offline';
                await new Promise(resolve => setTimeout(resolve, RETRY_MS));
                if (current !== run) return;
                continue;
            }
            problem.value = null;
            const { live } = result;
            if (!live) continue;
            game.value = live;
            since = live.version;
            onUpdate(live, Date.now());
            if (live.nextId) {
                id = live.nextId;
                since = undefined;
            } else if (live.status === 'done' || live.status === 'aborted') return;
        }
    };
    const stop = () => {
        run++;
        game.value = null;
        problem.value = null;
    };
    onBeforeUnmount(stop);
    return { game, problem, watchGame, stop };
};

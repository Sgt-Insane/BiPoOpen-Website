const MIN_DISTANCE = 60;

// Wischen nach links oder rechts, ohne das Scrollen nach unten zu stoeren. v-on="useSwipe(...)"
export const useSwipe = (onSwipe: (direction: 1 | -1) => void) => {
    let start: Touch | undefined;
    return {
        touchstart: ({ touches }: TouchEvent) => { start = touches.length === 1 ? touches[0] : undefined; },
        touchend: ({ changedTouches }: TouchEvent) => {
            const end = changedTouches[0];
            if (!start || !end) return;
            const x = end.clientX - start.clientX;
            const y = end.clientY - start.clientY;
            start = undefined;
            if (Math.abs(x) >= MIN_DISTANCE && Math.abs(x) > 2 * Math.abs(y)) onSwipe(x < 0 ? 1 : -1);
        },
    };
};

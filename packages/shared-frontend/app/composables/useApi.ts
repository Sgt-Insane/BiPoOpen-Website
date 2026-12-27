import type { App } from '@bipo/backend-api';
import { treaty } from '@elysiajs/eden';

// Typisierter Client: Pfade, Eingaben und Antworten kommen aus packages/backend-api
export const useApi = () =>
    treaty<App>(import.meta.server ? useRuntimeConfig().apiUrl : window.location.origin).api;

import type { GameDetail } from '@bipo/shared';

// Ergebniskarte im Push
export default defineEventHandler(async (event) => {
    const id = getRouterParam(event, 'image')!.replace(/\.png$/, '');
    if (!/^[0-9a-f-]{36}$/.test(id)) throw createError({ statusCode: 404 });
    const response = await fetch(`${useRuntimeConfig().apiUrl}/api/games/${id}`);
    if (!response.ok) throw createError({ statusCode: 404 });
    const image = await drawResult(await response.json() as GameDetail);
    setHeaders(event, { 'content-type': 'image/png', 'cache-control': 'public, max-age=300' });
    return image;
});

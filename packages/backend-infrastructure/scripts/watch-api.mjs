// Baut die API bei jeder Aenderung direkt in den Stack und startet nur ihren Container neu
import { join } from 'node:path';
import { buildOptions } from '@bipo/backend-api/build';
import { context } from 'esbuild';
import { compose, target } from './paths.mjs';

const restartApi = {
    name: 'restart-api',
    setup(build) {
        build.onEnd(({ errors }) => {
            if (errors.length) return;
            // --no-deps: Datenbank und die anderen Dienste laufen weiter
            compose(['up', '-d', '--no-deps', 'api']);
            compose(['restart', '--no-deps', 'api']);
        });
    },
};

compose(['up', '-d']);
const watcher = await context({ ...buildOptions, outfile: join(target, 'apps/api/server.mjs'), logLevel: 'info', plugins: [restartApi] });
await watcher.watch();

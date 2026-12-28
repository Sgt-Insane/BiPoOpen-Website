import { cpSync } from 'node:fs';
import { dirname } from 'node:path';
import { build, context } from 'esbuild';
import { fileURLToPath } from 'node:url';

// Alles in eine Datei: Der Container braucht kein node_modules
const root = fileURLToPath(new URL('.', import.meta.url));
const buildOptions = {
    absWorkingDir: root,
    entryPoints: ['src/server.ts'],
    outfile: 'dist/server.mjs',
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node26',
    sourcemap: true,
    external: ['pg-native'],
    // CommonJS-Pakete im Bundle rufen require() auf, das es in ES-Modulen nicht gibt
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
};

// Braucht die API beim Start neben server.mjs (src/tasks/setup.ts)
const copyFiles = (folder) => {
    cpSync(`${root}../../packages/db/prisma/migrations`, `${folder}/migrations`, { recursive: true });
    cpSync(`${root}../../packages/frontend/src/assets/league/teams`, `${folder}/league-logos`, { recursive: true });
};

// Fuer "pnpm build:watch:api"
export const watch = async (options) => {
    copyFiles(dirname(options.outfile));
    await (await context({ ...buildOptions, ...options })).watch();
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    copyFiles(`${root}dist`);
    await build(buildOptions);
}

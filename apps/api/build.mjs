import { build, context } from 'esbuild';
import { fileURLToPath } from 'node:url';

// Alles in eine Datei: Der Container braucht kein node_modules
const buildOptions = {
    absWorkingDir: fileURLToPath(new URL('.', import.meta.url)),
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

// Fuer "pnpm build:watch:api"
export const watch = async options => (await context({ ...buildOptions, ...options })).watch();

if (process.argv[1] === fileURLToPath(import.meta.url)) await build(buildOptions);

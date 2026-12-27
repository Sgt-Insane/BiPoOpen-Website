import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('.', import.meta.url));

rmSync(`${root}dist`, { recursive: true, force: true });
// Alles in eine Datei: Der Container braucht kein node_modules
await build({
    absWorkingDir: root,
    entryPoints: ['src/setup.ts'],
    outfile: 'dist/setup.mjs',
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node26',
    external: ['pg-native'],
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
});
cpSync(`${root}prisma/migrations`, `${root}dist/migrations`, { recursive: true });

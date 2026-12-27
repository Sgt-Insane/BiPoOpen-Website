import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../../../', import.meta.url));
export const target = fileURLToPath(new URL('../../../infrastructure/', import.meta.url));

// Feste Ports der Dev-Server, wie im dev-Skript der jeweiligen App
export const APPS = { web: 3001, knecht: 3002, admin: 3003 };

export const compose = (args, env = {}) =>
    execFileSync('docker', ['compose', '--project-directory', target, ...args], { stdio: 'inherit', env: { ...process.env, ...env } });

// shell: pnpm ist unter Windows ein .cmd-Skript. Es kommen nur feste Argumente an.
export const pnpm = (args) => spawn(`pnpm ${args}`, { cwd: root, stdio: 'inherit', shell: true });

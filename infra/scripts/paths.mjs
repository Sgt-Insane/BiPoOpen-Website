import { execFileSync, spawn } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../../", import.meta.url));
export const target = fileURLToPath(new URL("../../dist/", import.meta.url));

// Feste Ports der Dev-Server, wie im dev-Skript der jeweiligen App
export const APPS = { web: 3001, knecht: 3002, admin: 3003 };

export const COMPOSE_FILE = "docker-compose-local.yml";
export const ENV_FILE = ".env.local";

export const compose = (args, env = {}) =>
  execFileSync(
    "docker",
    [
      "compose",
      "--project-directory",
      target,
      "-f",
      join(target, COMPOSE_FILE),
      "--env-file",
      join(target, ENV_FILE),
      ...args,
    ],
    { stdio: "inherit", env: { ...process.env, ...env } },
  );

// shell: pnpm ist unter Windows ein .cmd-Skript. Es kommen nur feste Argumente an.
export const pnpm = (args) =>
  spawn(`pnpm ${args}`, { cwd: root, stdio: "inherit", shell: true });

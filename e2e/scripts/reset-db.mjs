#!/usr/bin/env node
// Drops and recreates the E2E database, then applies the api's migrations to it.
//   node scripts/reset-db.mjs <database-url>
// Runs as the first step of the api's webServer command: Playwright starts webServers before
// globalSetup, so a reset there would race the running api.

import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';

const databaseUrl = new URL(process.argv[2] ?? '');
const name = databaseUrl.pathname.slice(1);
if (!/^[a-z_]+_e2e$/.test(name)) throw new Error(`Refusing to reset "${name}": the name must end in _e2e`);

const adminUrl = new URL(databaseUrl);
adminUrl.pathname = '/postgres';
const admin = postgres(adminUrl.href, { max: 1, onnotice: () => {} });
try {
  await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await admin.unsafe(`CREATE DATABASE "${name}"`);
} finally {
  await admin.end();
}

execFileSync('pnpm', ['--filter', '@you-are/api', 'exec', 'tsx', 'scripts/migrate.ts'], {
  cwd: fileURLToPath(new URL('../..', import.meta.url)),
  env: { ...process.env, DATABASE_URL: databaseUrl.href },
  stdio: 'inherit',
});

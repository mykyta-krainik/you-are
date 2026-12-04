import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { createDb } from '../src/repositories/db';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');

const { db, close } = createDb(databaseUrl);
const migrationsFolder = fileURLToPath(new URL('../src/repositories/migrations', import.meta.url));

try {
  await migrate(db, { migrationsFolder });
  console.log('migrations applied');
} finally {
  await close();
}

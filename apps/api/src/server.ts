import type { Env } from './env';
import { createDb } from './repositories/db';
import { createSessionsRepository } from './repositories/sessions-repository';
import { createUsersRepository } from './repositories/users-repository';
import { createHttpApp } from './routes/app';
import { createAuthService } from './services/auth/auth-service';

/** Wires repositories into services and services into routes. */
export function buildServer(env: Env) {
  const { db, close } = createDb(env.databaseUrl);
  const auth = createAuthService({
    users: createUsersRepository(db),
    sessions: createSessionsRepository(db),
  });
  const app = createHttpApp({ auth, appOrigin: env.appOrigin, cookieSecure: env.cookieSecure });
  app.addHook('onClose', close);
  return app;
}

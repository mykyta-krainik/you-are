import { loadEnv } from './env';
import { buildServer } from './server';

const env = loadEnv(process.env);
const app = buildServer(env);
await app.listen({ port: env.port, host: 'localhost' });

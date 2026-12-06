import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadEnv } from './env';
import { buildServer } from './server';

const app = buildServer(loadEnv(process.env));
const ready = app.ready();

/** Vercel Node function: every path is routed here by the build output (scripts/build-vercel.ts) and handed to Fastify. */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await ready;
  app.server.emit('request', req, res);
}

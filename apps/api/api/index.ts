import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadEnv } from '../src/env';
import { buildServer } from '../src/server';

const app = buildServer(loadEnv(process.env));
const ready = app.ready();

/** Vercel Node function: every path is rewritten here (vercel.json) and handed to Fastify. */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await ready;
  app.server.emit('request', req, res);
}

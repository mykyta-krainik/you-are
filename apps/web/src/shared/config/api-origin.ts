/** Where the API listens. The browser reaches it through the `/api/*` rewrite; the server renders talk to it directly. */
export function apiOrigin(): string {
  const fromEnv = process.env.API_URL;
  if (fromEnv) return fromEnv.replace(/\/+$/, '');
  if (process.env.VERCEL) throw new Error('API_URL must be set on Vercel');
  return 'http://localhost:4000';
}

# Deploy checklist

Not deployed yet. Everything below has only been verified locally. Work through this list on the first deploy.

## Setup

1. Create a Neon project. Copy the **pooled** connection string. `createDb` sets `prepare: false` so queries work behind the pooler.
2. Apply migrations from your machine: `DATABASE_URL=<neon-url> pnpm db:migrate`. Rerun it after pulling new migrations.
3. Create the Vercel project **api** with root directory `apps/api`. `apps/api/vercel.json` sends every path to `api/index.ts` with `maxDuration: 300`. Set `DATABASE_URL`, `APP_ORIGIN` (the web project's https origin, exact, no trailing slash), `WIKI_USER_AGENT`, `LLM_*` and the API key of each configured provider. Leave `CLIENT_IP_HEADER` empty until the client IP check below. Never set `WIKI_BASE_URL_OVERRIDE`: the api refuses to start with it when `NODE_ENV=production`. See `apps/api/.env.example`.
4. Create the Vercel project **web** with root directory `apps/web`. Set `API_URL` to the api project's https origin. Rewrites are fixed at build time, so redeploy web after changing it.

## Verify first (SPEC section 3)

- [ ] **Streaming arrives incrementally through the rewrite.** Run `scripts/smoke.sh https://<web-origin>`. It fails if the `/api/health/stream` frames arrive less than 1.5 s apart from first to last. Also open `https://<web-origin>/dev/stream` in a browser, log in, and run the probe. The arrival times should climb about 400 ms per event.
- [ ] **Cookies work.** The same script must pass register, me, logout, me (401) and login. The `set-cookie` line it prints must include `Secure; HttpOnly; SameSite=Lax`. `Secure` is set because `APP_ORIGIN` is https.
- [ ] **The API receives a trustworthy client IP.** See the next section. Until it is done, every per-IP limit counts the proxy's address, so all users share 5 register or login attempts per minute.

## Client IP for rate limits

Per-IP limits (register and login, 5 per minute) key on one address per request. `apps/api/src/routes/client-ip.ts` takes it from the header named in `CLIENT_IP_HEADER`, using the left-most address in it. With the variable empty it uses the socket address, which is right for local runs and wrong behind Vercel.

Why a header variable and not Fastify's `trustProxy`: the browser reaches the api through two Vercel hops, the web project's edge and its `/api` rewrite to the api project. Which header still carries the browser's address after both hops, and whether Vercel overwrites a client-supplied value, is only known by measuring. `trustProxy: true` would trust the left-most `X-Forwarded-For` whatever its source. The variable lets you pick the header that measures correctly without a code change.

1. Sign in on `https://<web-origin>` and open `https://<web-origin>/api/health/ip`. It returns `clientIp`, `socketIp` and the values of `x-forwarded-for`, `x-real-ip` and `x-vercel-forwarded-for`.
2. Compare them with your public IP. Pick a header whose **left-most** value is your IP. `x-forwarded-for` is the expected answer.
3. Try to spoof it: send the same request with your session cookie and `-H 'X-Forwarded-For: 203.0.113.9'` and `-H 'X-Real-IP: 203.0.113.9'`. The chosen header must still start with your real IP. If it starts with `203.0.113.9`, the header is spoofable: try another one.
4. Set `CLIENT_IP_HEADER` on the api project to that header name, redeploy, and check that `clientIp` now equals your IP.
5. If no header passes, leave the variable empty and note in the README that per-IP limits are shared by all users.

## Also check

- [ ] The api function resolves `@you-are/shared`. It is exported as TypeScript source, with no build step. If the Vercel bundle fails on it, add a build for the package.
- [ ] A request with a foreign `Origin` gets 403. The smoke script covers this.
- [ ] Function logs show no passwords, tokens or cookies.
- [ ] `maxDuration: 300` is accepted on the current plan. If not, lower it, but keep it above 90 s: one story turn plus its repair call is bounded at 85 s (`apps/api/src/integrations/llm/ai-sdk-provider.ts`).
- [ ] After a client disconnects mid-stream, the server still finishes and saves the turn (SPEC section 8). Start a decision, close the tab after the first words, wait a minute, reload: the round should be complete. Locally this is covered by `apps/api/test/generation.test.ts`. Vercel may stop the function when the response closes, in which case the turn is left `generating` and becomes retryable after the 90 s lock.
- [ ] Once streaming and the client IP are confirmed, remove the deploy probes: `apps/api/src/routes/health-routes.ts` (both `/api/health/stream` and `/api/health/ip`) and the web page at `/dev/stream`.

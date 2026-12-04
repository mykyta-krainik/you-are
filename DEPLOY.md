# Deploy checklist

Not deployed yet. Everything below has only been verified locally. Work through this list on the first deploy.

## Setup

1. Create a Neon project. Copy the **pooled** connection string. `createDb` sets `prepare: false` so queries work behind the pooler.
2. Apply migrations from your machine: `DATABASE_URL=<neon-url> pnpm db:migrate`.
3. Create the Vercel project **api** with root directory `apps/api`. `apps/api/vercel.json` sends every path to `api/index.ts` with `maxDuration: 300`. Set `DATABASE_URL`, `APP_ORIGIN` (the web project's https origin, exact, no trailing slash), `WIKI_USER_AGENT`, `LLM_*` and the API key of each configured provider. See `apps/api/.env.example`.
4. Create the Vercel project **web** with root directory `apps/web`. Set `API_URL` to the api project's https origin. Rewrites are fixed at build time, so redeploy web after changing it.

## Verify first (SPEC section 3)

- [ ] **Streaming arrives incrementally through the rewrite.** Run `scripts/smoke.sh https://<web-origin>`. It fails if the `/api/health/stream` frames arrive less than 1.5 s apart from first to last. Also open `https://<web-origin>/dev/stream` in a browser, log in, and run the probe. The arrival times should climb about 400 ms per event.
- [ ] **Cookies work.** The same script must pass register, me, logout, me (401) and login. The `set-cookie` line it prints must include `Secure; HttpOnly; SameSite=Lax`. `Secure` is set because `APP_ORIGIN` is https.
- [ ] **The API receives a trustworthy client IP.** Before building rate limits, log `request.ip`, `x-forwarded-for`, `x-real-ip` and `x-vercel-forwarded-for` on one request through the web rewrite. Compare them with your real IP. Then try to spoof the value by sending your own `X-Forwarded-For`. Choose Fastify's `trustProxy` setting and the header to key on from what you see.

## Also check

- [ ] The api function resolves `@you-are/shared`. It is exported as TypeScript source, with no build step. If the Vercel bundle fails on it, add a build for the package.
- [ ] A request with a foreign `Origin` gets 403. The smoke script covers this.
- [ ] Function logs show no passwords, tokens or cookies.
- [ ] `maxDuration: 300` is accepted on the current plan. If not, lower it, but keep it above the longest model stream.
- [ ] After a client disconnects mid-stream, the server still finishes and saves the turn (SPEC section 8, phase 2).
- [ ] Once streaming is confirmed, remove the deploy probe: `apps/api/src/routes/health-routes.ts` and the web page at `/dev/stream`.

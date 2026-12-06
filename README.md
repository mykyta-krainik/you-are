# You Are: interactive business leader stories

Pick a well-known business leader, choose a real turning point from their career, and play through an AI-generated story by typing your own decisions. Stories are saved and can be resumed. Every story is labelled a fictional simulation and links to its Wikipedia source (CC BY-SA 4.0).

**Demo:** _not deployed yet_. See [DEPLOY.md](DEPLOY.md) for the checklist.

## Run locally

Requirements: Node 22.18+, pnpm, Docker.

```bash
pnpm install
cp apps/api/.env.example apps/api/.env      # defaults to the mock LLM provider
pnpm db:up && pnpm db:migrate               # Postgres 17 on :5433
node scripts/mock-wikipedia.mjs &           # fixture leaders on :4200 (optional)
# in apps/api/.env set WIKI_BASE_URL_OVERRIDE=http://localhost:4200 to use the fixtures
pnpm dev                                    # api on :4000, web on :3000
```

To use a real model, set `LLM_PROVIDER` (`openrouter` or `gemini`), `LLM_MODEL` and the matching API key in `apps/api/.env`. Model IDs are never hardcoded. Without `WIKI_BASE_URL_OVERRIDE` the api talks to the real Wikipedia, so set `WIKI_USER_AGENT` to a real contact first.

| Command | What it does |
|---|---|
| `pnpm lint` | ESLint with layer boundaries (api) and Steiger (web) |
| `pnpm typecheck` | `tsc` in every package |
| `pnpm test` | Vitest: unit tests and HTTP-level API tests against a real local Postgres |
| `pnpm test:e2e` | Playwright against the mock LLM and mock Wikipedia |
| `pnpm --filter @you-are/api build:vercel` | Bundles the api into the Vercel function in `apps/api/.vercel/output` |
| `scripts/smoke.sh [web-url]` | Auth and streaming check through the web rewrite |
| `node scripts/demo-stories.mjs <api-url>` | Plays a full win, loss, endless, `uk` and `pt` story against a running api |

## Architecture

```
Browser -> Next.js (apps/web) --/api/* rewrite--> Fastify (apps/api)
                                                    |- Postgres (Neon in production)
                                                    |- Wikipedia API (en, uk, pt)
                                                    |- LLM provider (Vercel AI SDK)
packages/shared   Zod schemas, types and game constants used by both apps
```

- **Backend layers** (`apps/api/src`): `routes -> services -> repositories / integrations`, with a pure `domain`. Services get repositories and integrations as injected interfaces. `eslint-plugin-boundaries` fails the build on a wrong import.
- **Frontend**: Feature-Sliced Design, checked by Steiger. Controls are shadcn/ui components on Base UI in `apps/web/src/shared/ui`. Those, the header, the page layouts and the story view are styled with Tailwind v4 utilities in their components (no preflight). Only the theme toggle, the tokens and the element defaults are hand-written CSS in `src/app/styles/globals.css`, in cascade layers below Tailwind's utilities. Every radius is one token (22px, so buttons and fields are pills), and icons come from `lucide-react`. The header lives in the root layout. The story page keeps its decision form in view, follows the stream after a submit, and has a Rounds menu. See [apps/web/BRAND.md](apps/web/BRAND.md).
- **Contract first**: every request, response and SSE event is a Zod schema in `packages/shared`. Both apps parse against it.

Key decisions and their trade-offs:

| Decision | Why | Cost |
|---|---|---|
| `/api/*` rewrite instead of CORS | Cookies stay first-party and there is no CORS surface | Streaming and the client IP have to survive a proxy hop. Both are in the deploy checklist |
| SSE over `fetch` | `EventSource` cannot POST | A small hand-written frame reader, tested with frames split at every byte |
| The model only proposes score changes | The server clamps (+-20 per round, 0-100) and decides win or loss, so a model cannot end or skip a game | Metadata must be validated, with one repair call and then a failed, retryable turn |
| Running summary returned with each turn | No separate summarising call, so fewer provider requests | The summary quality depends on the model |
| Per-user generation lock as a lease | A stale generation cannot overwrite a retry, and a crashed turn becomes retryable after 90 s | Needs the deploy check that the function keeps running after the client disconnects |
| Rate limits in Postgres, fixed windows | No extra service on the free tier | A burst at a window edge can pass twice the limit |
| `postgres` driver, not Neon's HTTP driver | Generation needs real multi-statement transactions | Pooled connection string on Neon, `prepare: false` |
| `LLM_PROVIDER=mock` is a real provider | Deterministic E2E and demos with no key. Markers in a decision such as `[mock:lose]` or `[mock:fail-once]` force edge cases | One more adapter to maintain |
| Tailwind for everything but the theme toggle, the tokens and the element defaults, which are CSS in layers below its utilities | The toggle follows `data-theme` on `<html>`, which a utility would only wrap, and no page rule can override a component | Two ways to style. `cn` does not merge Tailwind classes (saves 11 KB gzip), so a caller may only add properties the component leaves unset |
| The api is bundled into one Vercel function | `vercel build` type-checks and emits the api with Node's ESM rules, where extensionless imports and `@you-are/shared` (TypeScript source in `node_modules`) cannot load. `apps/api/scripts/build-vercel.ts` bundles `src/handler.ts` with esbuild into a Build Output v3 function and routes every path to it. `vercel.json` sets `framework: null` so Vercel does not add its Fastify builder, which wants an entry file that imports `fastify` | The function is a 4 MB bundle with no `node_modules` to trace, and the build depends on `esbuild`. Checked with the real `vercel build` and by serving requests through the bundle locally, not yet on Vercel |
| Story turns use minimal reasoning and a per-language output cap | OpenRouter's Sonnet cannot turn reasoning off, and reasoning tokens counted against the output cap, so a turn could end before its metadata. `effort: 'minimal'` measured 0 reasoning tokens. Caps are 1500 (`en`), 1700 (`pt`) and 2600 (`uk`) tokens for a turn, with a smaller one for the repair call. A reply cut off at the cap is its own failure, not "invalid data" | Ukrainian text takes more tokens, so the caps differ by language and need raising for a model that writes longer. The Gemini provider has not been changed |
| The story language Select loads on its own chunk | Base UI's Select is about 35 KB gzip, more than the rest of shadcn/ui on the page | Until the chunk arrives a look-alike placeholder holds its place and cannot be opened |
| Search takes only an exact title | Wikipedia gives the best-known person the bare title ("Tim Cook") and qualifies the rest, so one exact title is a safe pick, and "Choose someone else" brings back the list. Several or no exact titles always show the list | A person known by another name ("Timothy Cook") gets the list, not a pick |
| The exact match is checked to be a person | Wikipedia's search returns each hit's Wikidata item, and one small Wikidata request (`wbgetclaims`, only "instance of") says whether the one exact title is a human. Only a confirmed human is taken without asking; a topic that is not a person ("Broom" the tool) is dropped from the list | One more request per search that has an exact title. If Wikidata cannot answer (down, throttled, no item), the page stays in the list but is not auto-picked. The other hits are not checked: asking about all 8 trips Wikimedia's rate limit for unidentified clients, so the player can still pick a non-person from the list and meet the error at the turning-point step |
| Search is one Wikipedia request for the hits | `generator=search` returns the one-line description, the lead image and the disambiguation flag with the hits. Disambiguation pages are never listed | The description replaces the search snippet, and a few articles have none |
| Thumbnails load straight from Wikimedia | The API gives ready-sized `thumb.wikimedia.org` URLs, so no image proxy or optimiser quota. The server keeps only https URLs on `wikimedia.org` | The browser contacts Wikimedia. The image licences are not shown, only the link to the article, which has them |
| The root layout reads the session on the server | A hard reload paints the signed-in header and page at once, instead of a blank header that fills in when the browser's own `/api/auth/me` returns. The browser store starts from the server's answer and does not ask again | Every route is rendered per request, and the first byte waits for one API call (1.5 s at most, then the browser asks as before) |
| Evidence check on turning points | Each turning point must quote the article, and the server drops items whose quote is not in it | Some valid turning points are lost to whitespace or translation differences |

Deviations from SPEC.md, all small:

- The error codes are extended: `invalid_credentials`, `forbidden_origin`, `email_taken`, `payload_too_large`, `internal`, and 409 is split into `wrong_round` and `generation_in_progress`. The non-business-leader code is `not_a_business_leader`.
- `POST /api/stories/:id/retry` takes `{round}`.
- `turning_points` has two extra columns (`source_wiki_lang`, `source_page_id`) so a cached English fallback remembers its source article. `wiki_cache` has `english_title`.
- The web app has no `features/*` slices for search, select-language, start, decision and retry, and no `story-setup` widget. Each would have exactly one consumer, and Steiger's `fsd/insignificant-slice` rule rejects that. The code lives in `pages/new-story` and `widgets/story-feed`.

## How AI was used

The code was written with Claude Code, working from SPEC.md. The spec was challenged with questions before any code, then built in gated phases: skeleton, shared contract and auth first, then the API and the web app in parallel against the frozen contract, then E2E. Each phase ended with commands that had to pass, and I re-ran lint, typecheck and tests after each hand-off instead of trusting the reports.

Inside the product, the model writes turning points and story turns, and nothing else. Facts come from Wikipedia on the server, the client sends only IDs, and the player's decision is passed as untrusted text inside `<decision>` tags.

Where AI was wrong, and how it was caught:

- _To be filled in by the author after the manual real-model checks (section 14 of the spec). Nothing here is invented: real-model quality has not been tested yet._

## How results were verified

- 171 API tests, 45 web tests and 32 E2E tests. The API tests run through the HTTP surface against a real Postgres with a fresh database per file. They cover ownership (404), duplicate decisions (409), retry of failed and stale turns, a client disconnecting mid-stream, and 429 with `Retry-After`. The disconnect test was checked by breaking the behaviour on purpose and watching it fail.
- The stream parser is tested with the separator split at every byte offset, so `<<<META>>>` never reaches a client.
- `scripts/demo-stories.mjs` plays full stories against a running api: a win at round 10, a loss with deltas clamped to -20, 12 endless rounds, and `uk` and `pt` stories.
- A browser run at desktop and 390px width covered register, search, 2 decisions, reload and resume, a mid-stream failure and retry, an interrupted turn, a 429 countdown, win and loss screens, and a Ukrainian story with the English-fallback note.
- A deliberate wrong import was shown to fail `pnpm lint`.
- The real `vercel build` exits 0 with no type errors, and the bundle it produces answered requests locally (`/api/auth/me` returned the 401 from the shared schemas).

**Not verified yet:** real OpenRouter or Gemini output, the production deploy (streaming through the rewrite, cookies, client IP, the function surviving a disconnect), the fact-check of turning points for 5 leaders, and the manual prompt-injection checks.

## Known limitations

- English-only UI. Stories can be in `en`, `uk` or `pt`, and quality may vary by language.
- Free-tier quotas. A provider daily cap (`LLM_DAILY_CAP`) stops generation for everyone when reached.
- Fixed-window rate limits, which allow a burst at a window edge.
- Per-IP limits depend on the client IP check in [DEPLOY.md](DEPLOY.md). If no header measures correctly, all users share the register and login limit.
- No password reset, email verification or OAuth.
- The Anthropic and OpenAI adapters are stubs behind the same interface.

## What was cut and what comes next

Cut: the Anthropic and OpenAI adapters (interface only). Out of scope by spec: reality-check comparison, OAuth, password reset, email verification, multiplayer, image generation, vector search, a translated UI.

Next: deploy and run the checks in DEPLOY.md, remove the deploy probes, run the real-model manual checks, then add a reality-check comparison.

## Time spent

_To be filled in by the author, including the time spent preparing the spec._

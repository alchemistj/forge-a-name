# Fluid Frame Domain Finder (forge-a-name)

A production-ready, BustAName-style domain-name generator and availability-search tool.

Generate deterministic domain combinations from word groups, optionally expand ideas with AI, and check availability through a private Namecheap proxy. **AI never decides availability.**

## 1. Product overview

Users can:

1. Enter 2–5 word groups
2. Generate deterministic domain combinations
3. Optionally ask AI for related words and brand ideas
4. Check domains via the Namecheap API (through a private proxy)
5. Filter, sort, favorite, copy, and open available domains at Namecheap

The tool never registers domains or makes purchases.

## 2. Architecture

```
Browser
  → Same-origin Next.js API routes (apps/web)
    → Private Namecheap proxy (services/namecheap-proxy)
      → Namecheap API (sandbox or production)
```

| Layer | Owns |
| --- | --- |
| `apps/web` | UI, combination engine usage, AI route, domain-check route, rate limits, localStorage |
| `services/namecheap-proxy` | Namecheap credentials, XML handling, batching, cache, shared-secret auth |
| `packages/domain-core` | Normalization, combination, filtering, sorting (no React/Namecheap/OpenAI) |
| `packages/shared-types` | Zod schemas and shared TypeScript types |

The browser never calls Namecheap or OpenAI directly and never receives API keys or the proxy shared secret.

## 3. Local development

### Prerequisites

- Node.js 20+
- pnpm 9+

### Install

```bash
pnpm install
pnpm --filter @forge/shared-types build
pnpm --filter @forge/domain-core build
```

### Environment

```bash
cp apps/web/.env.example apps/web/.env.local
cp services/namecheap-proxy/.env.example services/namecheap-proxy/.env
```

Defaults run fully in **mock mode** without real API keys.

### Run

```bash
# Web app (http://localhost:3000)
pnpm dev:web

# Namecheap proxy (http://localhost:3001) — optional in mock mode
pnpm dev:proxy

# Both
pnpm dev
```

## 4. Mock mode

With empty credentials and `DOMAIN_CHECK_MODE=auto` / `AI_MODE=auto`:

- Domain checks use a deterministic mock provider (`source: "mock"`)
- AI suggestions use a local synonym/transform mock
- Development diagnostics show mock vs live status
- Mock domain results are labeled “Test data” in development

## 5. Namecheap sandbox setup

1. Create or access a Namecheap sandbox account
2. Enable API access
3. Deploy the proxy to a host with a **static public IPv4**
4. Whitelist that IPv4 in Namecheap
5. Set proxy env:
   - `NAMECHEAP_ENV=sandbox`
   - `NAMECHEAP_API_USER`, `NAMECHEAP_API_KEY`, `NAMECHEAP_USERNAME`
   - `NAMECHEAP_CLIENT_IP=<droplet public IPv4>`
   - `DOMAIN_PROXY_SHARED_SECRET=<strong secret>`
6. Point the web app at the proxy:
   - `DOMAIN_PROXY_URL=https://your-proxy-host`
   - `DOMAIN_PROXY_SHARED_SECRET=<same secret>`
   - `DOMAIN_CHECK_MODE=auto` or `live`

## 6. Namecheap production setup

1. Obtain production API access from Namecheap
2. Whitelist the same Droplet IPv4 for production
3. Update proxy credentials
4. Set `NAMECHEAP_ENV=production`
5. Confirm checks against real domains
6. Keep `DOMAIN_CHECK_MODE=live` or `auto` on Vercel

## 7. OpenAI setup

1. Create an OpenAI API key
2. Add it **only** to the web app server environment (`OPENAI_API_KEY`) — never `NEXT_PUBLIC_`
3. Set `OPENAI_MODEL` (example: `gpt-4o-mini`)
4. Set `AI_SUGGESTIONS_ENABLED=true`
5. Set `AI_MODE=live` or `auto`
6. Verify structured JSON output and rate limits
7. Confirm AI responses never include availability fields

## 8. DigitalOcean proxy deployment

See [`services/namecheap-proxy/DEPLOYMENT.md`](services/namecheap-proxy/DEPLOYMENT.md).

Summary:

```bash
# On the Droplet, in an isolated directory
docker compose -f services/namecheap-proxy/docker-compose.yml up -d --build
curl -s http://127.0.0.1:3001/health
```

- Uses its own container, port (`3001` by default), env file, and health check
- Does **not** modify other Droplet applications
- Optionally put Caddy in front (`Caddyfile.example`)

**Required later:** add the Droplet public IPv4 to the Namecheap API whitelist.

## 9. Vercel deployment

1. Import the monorepo into Vercel
2. Set **Root Directory** to `apps/web` (or configure install/build from repo root)
3. Build command (from repo root recommended):

```bash
pnpm install
pnpm --filter @forge/shared-types build
pnpm --filter @forge/domain-core build
pnpm --filter @forge/web build
```

4. Set environment variables from `apps/web/.env.example`
5. Do **not** enable static export — API routes require a Node server
6. Ensure `DOMAIN_PROXY_URL` is reachable from Vercel to your Droplet

Also see [`apps/web/VERCEL.md`](apps/web/VERCEL.md).

## 10. Environment-variable reference

### Web (`apps/web`)

| Variable | Purpose |
| --- | --- |
| `DOMAIN_CHECK_MODE` | `mock` \| `live` \| `auto` |
| `DOMAIN_PROXY_URL` | Private proxy base URL (server-only) |
| `DOMAIN_PROXY_SHARED_SECRET` | Shared secret header value (server-only) |
| `AI_SUGGESTIONS_ENABLED` | Enable AI panel/API |
| `AI_MODE` | `mock` \| `live` \| `auto` |
| `OPENAI_API_KEY` | Server-only OpenAI key |
| `OPENAI_MODEL` | Model id (configurable; not hardcoded) |
| `NEXT_PUBLIC_APP_NAME` | Public app title |
| `NEXT_PUBLIC_DEFAULT_TLDS` | Default selected TLDs |
| `NEXT_PUBLIC_SUPPORTED_TLDS` | Selectable TLD list |
| `NAMECHEAP_PURCHASE_URL_TEMPLATE` | `{domain}` registration URL template |
| `DOMAIN_CHECK_MAX_DOMAINS` | Max domains per check request |
| `DOMAIN_CHECK_RATE_LIMIT_PER_MINUTE` | Public check rate limit |
| `AI_RATE_LIMIT_PER_MINUTE` | Public AI rate limit |
| `MAX_CANDIDATES_DEFAULT` | Default generation cap |
| `NEXT_PUBLIC_BUILD_VERSION` | Diagnostics build label |

### Proxy (`services/namecheap-proxy`)

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | `development` \| `production` |
| `PORT` | Listen port (default `3001`) |
| `DOMAIN_PROXY_SHARED_SECRET` | Auth for `/v1/domains/check` |
| `NAMECHEAP_ENV` | `sandbox` \| `production` |
| `NAMECHEAP_API_USER` | Namecheap ApiUser |
| `NAMECHEAP_API_KEY` | Namecheap ApiKey |
| `NAMECHEAP_USERNAME` | Namecheap UserName |
| `NAMECHEAP_CLIENT_IP` | Whitelisted public IPv4 |
| `NAMECHEAP_TIMEOUT_MS` | Upstream timeout |
| `NAMECHEAP_CACHE_TTL_SECONDS` | Result cache TTL |
| `NAMECHEAP_MAX_REQUESTS_PER_MINUTE` | Upstream rate limit |
| `ALLOWED_WEB_APP_ORIGIN` | Optional CORS origin |
| `FORCE_MOCK` | Force mock provider |

**Mode behavior**

- `mock` — always mock
- `live` — require credentials; fail safely if incomplete
- `auto` — live when configured, otherwise mock

Missing env vars must not prevent local startup.

## 11. Testing

```bash
pnpm --filter @forge/shared-types build
pnpm --filter @forge/domain-core build
pnpm test
```

Coverage includes:

- Domain-core parsing, normalization, combinations, limits, filters, sorts
- Namecheap XML fixtures, batching, timeouts, auth, health
- Web API routes (validation, mock/auto/live, AI caps, no availability in AI schema)

## 12. Security model

- Zod validation at every API boundary
- Shared-secret auth with timing-safe comparison
- Browser never receives secrets
- Namecheap command hardcoded to `namecheap.domains.check`
- No registration, renewal, DNS, billing, or account endpoints on the proxy
- No raw XML or stack traces in public errors
- No credentials in client bundles or health payloads
- Rate limits on public and upstream paths
- Bounded timeouts and request body sizes

## 13. Troubleshooting

| Symptom | Check |
| --- | --- |
| All domains “Unable to verify” | Proxy logs (no secrets), whitelist IP, `NAMECHEAP_CLIENT_IP` |
| 401 from proxy | Matching `DOMAIN_PROXY_SHARED_SECRET` |
| 503 CONFIG_INCOMPLETE | Live mode without proxy/OpenAI config |
| AI disabled | `AI_SUGGESTIONS_ENABLED=true` |
| Candidate list truncated | Raise `MAX_CANDIDATES_DEFAULT` / UI candidate limit |
| Vercel cannot reach proxy | Firewall / HTTPS / Droplet firewall allowlist |

## 14. Switching from mock to live

### Namecheap

1. Create or access the Namecheap sandbox account
2. Enable Namecheap API access
3. Deploy the proxy to a server with a static public IPv4
4. Add that IPv4 to the Namecheap whitelist
5. Add sandbox credentials to the proxy environment
6. Set `NAMECHEAP_ENV=sandbox`
7. Confirm sandbox checks work
8. Obtain production API access
9. Add production credentials
10. Set `NAMECHEAP_ENV=production`
11. Set the web app `DOMAIN_CHECK_MODE` to `live` or `auto`
12. Verify that no credentials are exposed in browser requests (Network tab → `/api/domains/check` only)

### OpenAI

1. Create an OpenAI API key
2. Add it only to the web application’s server environment
3. Choose the model through `OPENAI_MODEL`
4. Enable AI suggestions (`AI_SUGGESTIONS_ENABLED=true`)
5. Set AI mode to `live` or `auto`
6. Verify structured output and rate limits
7. Verify that AI never controls availability status

## 15. Future improvements

- Redis / Upstash for distributed cache and rate limits
- Result virtualization for very large candidate sets
- Affiliate attribution on purchase URLs
- Additional TLDs and Namecheap pricing display
- Optional user accounts (out of scope for v1)

---

## Quick commands

```bash
pnpm install
pnpm --filter @forge/shared-types build && pnpm --filter @forge/domain-core build
pnpm dev:web
pnpm test
pnpm build:web
pnpm build:proxy
```

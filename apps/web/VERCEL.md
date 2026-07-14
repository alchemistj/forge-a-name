# Vercel deployment — Fluid Frame Domain Finder

## Project settings

- **Framework:** Next.js
- **Root Directory:** `apps/web` *or* repository root with filtered build
- **Node:** 20.x
- **Output:** Standard Next.js server (do **not** use static export)

## Recommended build (repo root)

Install command:

```bash
pnpm install
```

Build command:

```bash
pnpm --filter @forge/shared-types build && pnpm --filter @forge/domain-core build && pnpm --filter @forge/web build
```

Output directory: `apps/web/.next` (handled by Next.js when root is configured appropriately)

If Root Directory is set to `apps/web`, ensure workspace packages are still installable (pnpm workspace from monorepo root). Prefer building from the repository root with a custom install/build command.

## Environment variables

Copy from `apps/web/.env.example`. At minimum for mock production UI:

```
DOMAIN_CHECK_MODE=auto
AI_SUGGESTIONS_ENABLED=true
AI_MODE=auto
NEXT_PUBLIC_APP_NAME=Fluid Frame Domain Finder
NEXT_PUBLIC_DEFAULT_TLDS=com
NEXT_PUBLIC_SUPPORTED_TLDS=com,net,org,co,io
```

For live Namecheap checks, also set:

```
DOMAIN_PROXY_URL=https://your-proxy.example
DOMAIN_PROXY_SHARED_SECRET=...
DOMAIN_CHECK_MODE=live
```

For live AI:

```
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-4o-mini
AI_MODE=live
AI_SUGGESTIONS_ENABLED=true
```

Never set secrets as `NEXT_PUBLIC_*`.

## Post-deploy checks

1. Open the site and generate combinations (no keys required)
2. Run a mock availability check
3. Confirm browser Network requests only hit `/api/*` on your domain
4. Confirm response bodies never include API keys or proxy secrets
5. When proxy is live, verify partial results and rate-limit messaging

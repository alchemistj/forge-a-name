# @forge/web

Next.js App Router frontend for Fluid Frame Domain Finder.

See the [repository README](../../README.md) for architecture, environment variables, and deployment.

## Local

```bash
# from repo root
pnpm install
pnpm --filter @forge/shared-types build
pnpm --filter @forge/domain-core build
cp apps/web/.env.example apps/web/.env.local
pnpm dev:web
```

Open http://localhost:3000

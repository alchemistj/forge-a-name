# DigitalOcean Namecheap Proxy Deployment

## Checklist

1. SSH into the Droplet (do not replace or stop unrelated services).
2. Clone or copy this repository to a dedicated directory, e.g. `/opt/forge-a-name`.
3. Create `services/namecheap-proxy/.env` from `.env.example` with real secrets.
4. Choose a host port that does not collide with existing apps (default `3001`).
5. Build and start only this Compose stack:
   ```bash
   cd /opt/forge-a-name
   docker compose -f services/namecheap-proxy/docker-compose.yml up -d --build
   ```
6. Confirm health:
   ```bash
   curl -s http://127.0.0.1:3001/health
   ```
7. Note the Droplet’s **public IPv4** address.
8. Add that IPv4 to the Namecheap API whitelist (sandbox first, then production).
9. Set `NAMECHEAP_CLIENT_IP` to that same public IPv4.
10. Optionally terminate TLS with Caddy using `Caddyfile.example`.
11. Point the Vercel web app `DOMAIN_PROXY_URL` at the proxy HTTPS URL.
12. Set matching `DOMAIN_PROXY_SHARED_SECRET` on both sides.

## Isolation guarantees

- Own container name: `forge-namecheap-proxy`
- Own port (configurable)
- Own env file
- Own Docker network (Compose default project network)
- No volume mounts into other apps
- Restart policy: `unless-stopped`

## HTTPS

Prefer Caddy or Nginx on the host reverse-proxying `127.0.0.1:3001`.
Do not expose Namecheap credentials on a public unauthenticated endpoint —
the shared-secret header is required for `/v1/domains/check`.

## Graceful updates

```bash
docker compose -f services/namecheap-proxy/docker-compose.yml up -d --build
```

This recreates only the `namecheap-proxy` service.

# Repository-Specific Conventions

## Branches
- `dev` is disabled and does not currently exist; do not re-initialize it or commit to it. Follow the central branch contract and target PRs at `main`.

## AI Gateway
- Before making changes, read `docs/README.md` and the relevant product-policy, routing, reliability, protocol, quality, and dependency contracts.
- Upstream requests use native model IDs, not logical aliases; fallback is handled inside the gateway only. Isolate a failed Key; never return it to an exhausted candidate pool.
- Preserve the streaming-response, scheduler, cooldown, and token-metering contracts; never fake a success state or expose internal retry details to clients.
- Maintain a single current runtime and configuration contract; do not restore retired compatibility shims.

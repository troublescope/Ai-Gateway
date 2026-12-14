# Security Policy

## Supported versions

Only the current `main` branch and the latest published Release (if any) are actively maintained. Older Releases may not receive security fixes.

## Reporting vulnerabilities

Never disclose exploitable details in a public Issue. Use the repository's **Security → Report a vulnerability** flow to create a private GitHub Security Advisory.

Never include:

- API token or gateway access-key values;
- complete authorization headers;
- private upstream URLs;
- user prompts, request bodies, or personal data;
- exploitable details in public discussion threads.

When a private Advisory is unavailable, submit a public Issue limited to requesting a private reporting channel.

## Deployment responsibilities

- Store configured `AIG_ACCESS_KEY_AIR`, `AIG_ACCESS_KEY_PRO`, `AIG_ACCESS_KEY_MAX`, `AIG_ACCESS_KEY_ULTRA`, and `AIG_ACCESS_KEY_AGENT` values, plus every `AIG_TIER{1,2}_CREDENTIALS_*` shard, as Cloudflare Secrets. Store the corresponding `AIG_ACCESS_MODELS_AIR`, `AIG_ACCESS_MODELS_PRO`, `AIG_ACCESS_MODELS_MAX`, `AIG_ACCESS_MODELS_ULTRA`, and `AIG_ACCESS_MODELS_AGENT` values, and node configuration (`AIG_TIER{1,2}_NODES_*`), as non-sensitive variables. Node credentials bind by **Tier + node id**; `01..10` are only shard numbers, and Config and Secret shard suffixes are independent with no one-to-one correspondence;
- never commit `.dev.vars`, `.env`, `secrets*.json`, or `wrangler.user.jsonc`; production custom domains belong in `wrangler.user.jsonc` (git-ignored), per `wrangler.user.jsonc.example`;
- never pass credentials through URL query parameters;
- keep `/health` and `/metrics` protected;
- immediately revoke and rotate exposed or suspected-leaked credentials;
- review before publicly sharing Worker logs.

## Gateway-enforced protections

- gateway authentication with constant-time comparison (Bearer / `x-api-key`);
- a strict upstream header allowlist — client credentials, cookies, forwarding headers, and CF-private headers never relay;
- HTTPS upstreams only by default; `redirect: 'manual'`, so redirects never carry credentials;
- bounded request/response reads;
- CORS disabled unless `AIG_CORS_ORIGIN` is explicitly set;
- no credentials in any response, diagnostic endpoint, or log line.

## Rate-limit boundaries

The gateway's built-in RPM limiter (`src/ratelimit/key-rpm.ts`) is **isolate-local**: it caps each group inside a single Cloudflare Workers isolate only. Under horizontal scaling (multiple isolates), distributed clients may exceed the nominal RPM by a factor equal to the number of active isolates.

For strict account-level global rate limiting, operators should additionally pick one of:

- **Cloudflare WAF Rate Limiting** (recommended; global, edge-enforced)
- **Durable Object counters** (custom coordination, adds latency)

The limiter is **group-scoped**, not per-key: every access key in the same `AIG_ACCESS_KEY_<GROUP>` shares one RPM cap. That is deliberate, avoiding per-key state explosion; see `src/ratelimit/key-rpm.ts` for details.

`AIG_ACCESS_KEY_RPM` defaults to `0`, meaning no per-group per-minute cap; a positive value enables it.

### Authentication-failure throttling

Requests failing authentication (missing or wrong gateway key) are limited by an independent failure-attempt window (`AIG_AUTH_ATTEMPT_RPM`, default `60` per minute per isolate; `0` disables). This check runs before credential verification: over-limit requests return `429` directly with error code `gateway_auth_throttled` and a `Retry-After` header.

- **Failures only**: successfully authenticated requests consume no failure budget; once a fingerprint authenticates successfully, its failure window resets.
- **Fingerprint**: credential-less requests share the `ANON` fingerprint; credential-bearing requests use the first 16 hex characters of the submitted credential's SHA-256. Plaintext credentials are never stored or logged.
- **Known limitation**: fingerprints are per-credential, so each distinct credential owns its own window. Brute-force requests continuously rotating credentials never accumulate into one window, and this throttling does not stop them; it mainly suppresses repeated failures from one credential and credential-less high-frequency requests. Credential-brute-force defense relies on the access keys' own entropy (sufficiently long random keys recommended) plus the Cloudflare WAF rules above.
- Like the RPM cap, the window is isolate-local and cross-isolate totals are not strictly bounded.

## Public dashboard

The public dashboard (`/`) and status badge (`/readme-status.svg`) are controlled by `AIG_PUBLIC_DASHBOARD`, **on by default** (`true`); `false` makes both return 404. Anonymous visitors can see model status and usage aggregates; the dashboard **never** lists access-key group names (`AIR`, `PRO`, `MAX`, `ULTRA`, `AGENT`, etc.) — group names are operational information.

## Retired membership-subscription execution layer

Legacy Tier 2 OAuth membership proxies, subscription-proprietary adapters, and Token-refresh code are deleted from the application layer and shared packages. The new Tier 2 uses only static API Tokens read by the private execution centers; legacy OAuth node configuration and related runtime variables are rejected, and `/oauth/*` returns 404.

Historical D1 migrations are immutable; legacy data and remote Cloudflare Secrets must be handled through separately approved controlled cleanup flows, never auto-destroyed by ordinary code merges or deployments.

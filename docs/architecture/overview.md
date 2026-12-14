# Architecture Overview

AI Gateway uses a small kernel, independent capability centers, and two-tier quota scheduling. The Gateway handles only authentication, admission, routing, retries, state, and response delivery; real provider requests are executed by the private Inference, Perception, and Generation centers. The centers share protocol contracts, not runtime secrets.

## Design goals

- Unify the OpenAI Chat / Responses and Anthropic Messages entry points; keep physical upstream execution decoupled from logical attempts, hedging, and response delivery.
- Separate capabilities clearly: Gateway (policy) → Inference / Perception / Generation (execution) → Operations (statistics and maintenance).
- Fail closed: legacy three-tier configuration, membership OAuth nodes, stale permissions, and unmigrated quota budgets must never be silently ignored.
- Never put provider tokens in the public gateway's configuration parser, logs, or client responses.

## Tier roles

| Tier | Sole responsibility | Node selection |
| --- | --- | --- |
| Tier 1 | Free API Key quota pool, consumed first | P2C, TTFT, soft affinity, quota/429 recovery |
| Tier 2 | API Token quota pool, final fallback | Priority, health, cooldown, request load, and LRU |

Request order is fixed as **Tier 1 → Tier 2**. Retries and hedging obey the total request budget plus current protocol and model eligibility constraints; they must not increase the physical request budget. Tier 2 credentials come from static `AIG_TIER2_CREDENTIALS_*` Secrets; no membership login, OAuth token, subscription refresh, or third-tier compatibility route is used.

## Request flow

1. The public gateway validates the access key and logical-model permission; it reads node metadata and the global model catalog.
2. Requests try free Tier 1 first and move to Tier 2 only after satisfying timeout, quota, cooldown, and remaining-budget constraints.
3. Text-only requests are sent by the gateway with an execution ticket through the protected Inference Service Binding; image-bearing requests execute through the separate Perception Service Binding only when the model catalog explicitly marks `vision:true` and the provider profile declares image input. Image generation uses Generation.
4. The gateway settles successful results, streaming SSE, and terminal failures uniformly. Transparent switching is prohibited once the client response has started.
5. D1 usage statistics and Analytics Engine are observability only and must not change upstream request ownership.

## Module responsibilities

- `apps/gateway`: authentication, routing, node selection, hedging, rate limiting, budgets, errors, and successful responses.
- `apps/inference`: credential binding, provider HTTP requests, matrix conversion, and inference responses.
- `apps/perception` and `src/perception`: private execution entry points for existing Chat / Responses / Messages image input; they share the execution contract, budget, and usage paths and implement no dedicated OCR/audio/video handling.
- `apps/generation`: image capability checks, physical generation, and result normalization.
- `operations/`: an independent scheduled statistics-maintenance entry point; it needs the gateway's existing shared `TOKEN_STATS_DB`, has no public `fetch` route, and holds no provider credentials.
- `packages/contracts` and `packages/transport`: neutral protocol contracts and transport primitives; they hold no membership-subscription execution path.
- `src/config`, `src/reliability`: the gradually converging compatibility core and shared reliability state; OAuth implementations are not restored through a compatibility layer.

## Source code and production deployment status

This page describes in-repository responsibility boundaries and offline contracts. Real production state must be confirmed from the current Cloudflare Worker, health responses, binding identities, Secret-name ownership, D1/KV, and Cron run evidence; a source merge, mock, or configuration-API read-back alone cannot prove a production migration complete. Deployment stays manually controlled; `.github/deploy.json`'s `automatic` must remain `false`. Pre-release checks and rollback procedures are in the [capability center migration plan](../operations/center-migration-plan.md) and the [read-only environment inventory](../operations/cloudflare-read-only-inventory.md).

## Current invariants

- `Tier = 1 | 2`, `TIER_ORDER = [1, 2]`. Legacy Tier 3 configuration must not fail silently, and legacy Tier 2 membership nodes must not enter the new API Token pool.
- Every new node requires an explicit `base_url`, model mapping, and private-center static credentials. Account-level JSON must contain no Secret and must not declare protocol/surface.
- `/oauth/*` is permanently refused; no legacy membership-token storage, refresh, provider OAuth configuration, or hidden enable switch is retained.
- Legacy subscription configuration is only detected and rejected during migration; legacy Cloudflare Secrets and historical D1 records are not automatically cleared.
- Architecture changes enter `main` only through central CI, security, governance, and independent app-build verification; gates must not be loosened to make tests pass.

## Configuration authority

Node configuration comes from `AIG_TIER{1,2}_NODES_XX` and its private credentials from `AIG_TIER{1,2}_CREDENTIALS_XX`. Logical models, policies, and protocol fallbacks come from a single configuration loader; legacy `tier3` retry budgets and hedge targets must be migrated explicitly. See the [two-tier cutover](two-tier-cutover.md) and [configuration docs](../operations/configuration.md).

## Stability period

Existing request budgets, real hedge physical calls, 429 recovery, and streaming delivery behavior are preserved; changes are limited to Tier ownership and retirement of the subscription execution surface. Center migration and production deployment are accepted independently; actual Secret/binding changes must not ride along implicitly with a merge.

## Persistence boundaries

D1 usage/cache and historical subscription SQL migrations belong to different data lifecycles. Historical migration files must stay immutable to preserve database replay consistency; that does not mean retaining membership-proxy runtime code. Any future cleanup SQL or Secret deletion requires separate assessment, backup, and approval.

# Deployment

Production deployment uses the shared Action Worker execution plane. This repository owns product code, deployment manifests, validation, and the Cloudflare deployment entry. Action Worker owns source admission, CI Evidence, main-branch provenance, runner resolution, GitHub Environment binding, secret scoping, and deployment orchestration.

## Production path

```text
Pull Request
    ↓
Action Worker PR Governance
    ↓
validate-merge
    ↓
squash merge to main
    ↓
ai-gateway .github/workflows/ci.yml
    ↓ thin dispatch only
Action Worker Central CI
    ↓
CI Evidence + Main Write Guard
    ↓
.github/deploy.json
    ↓
Action Worker Deploy Source Script
    ↓ environment: production
scripts/deploy.sh
    ↓
preflight + deployment validation
    ↓
Cloudflare Worker deployment
    ↓
verify public readiness endpoint against exact source SHA
    ↓
success / Worker rollback on deployment failure
```

The source repository owns no separate production deployment workflow. The deployment contract is declared in `.github/deploy.json`:

```json
{
  "schema_version": "1",
  "adapter": "source-script",
  "automatic": false,
  "ignore_docs_only": true,
  "runner_profile": "production-deploy",
  "environment": "production",
  "entrypoint": "scripts/deploy.sh"
}
```

The manifest expresses deployment intent. It grants no runner access, credentials, or production operating rights by itself.

**Two-tier architecture switch protection**: AG #312 has merged; before production credentials and the Inference, Perception, and Generation private centers are accepted, `.github/deploy.json`'s `automatic` stays `false`, stopping automatic production-deployment dispatch after merges. On 2026-11-09, inspection found [Action Worker production-deployment run #42612960426](https://github.com/fongap-labs/action-worker/actions/runs/42612960426): its validation job passed, the actual deployment job first entered `waiting`, then failed at `Resolve deploy Secret plan` for lack of a controlled variable source for `CLOUDFLARE_ACCOUNT_ID_SECONDARY`; it therefore never reached `scripts/deploy.sh` or Cloudflare release steps. Until legacy Tier 3→new Tier 2 credential migration, private-center acceptance, rollback preparation, and independent production approval complete, production deployment must not be re-initiated merely by supplying that variable. Later deployment history still needs re-verification. See the [two-tier production switch checklist](../architecture/two-tier-cutover.md).

## Automatic deployment (disabled during the switch)

After central CI succeeds on the current default-branch HEAD, Action Worker resolves the source-owned deployment manifest. Automatic deployment proceeds only when all of the following hold:

- the source SHA is the current default-branch HEAD;
- the repository has central `deploy` capability;
- trusted Action Worker `CI Evidence` succeeds;
- Main Write Guard proves the source took a governed merge path;
- the manifest has `automatic: true`;
- the chosen runner profile resolves into a privileged trust domain;
- with `ignore_docs_only: true`, the change is not docs-only.

PR CI never triggers production deployment. Docs-only merges under `docs/` should be excluded from automatic deployment by `ignore_docs_only: true`; central dispatch logs must still be checked after merging to confirm no misclassification as deployable code changes.

## Central manual deployment

Action Worker's `Deploy Source Script` workflow can be started manually with:

```text
source_repository = fongap-labs/ai-gateway
source_sha        = <exact 40-character current main SHA>
```

Manual execution is no bypass around validation. The same checks apply in full: source, CI Evidence, Main Write Guard, deployment manifest, runner, Environment, and secret scoping.

## Single deployment layout

AI Gateway keeps only the root manifest `.github/deploy.json`, targeting the `production` environment. Product manifests such as `projects/*/deploy.json`, `projects/*/release.manifest.json`, or `projects/*/follows.json` must never coexist; `projects/model-discovery/task.json` is not a product manifest and still serves central task capability.

The legacy `inference-center-ops` source deployment contract is revoked, and the former `product=inference-center` is no longer valid. Existing `scripts/inference-center-deployment.mjs` serves only as a build-configuration preparation tool for later reuse and cannot support claiming a center is online.

Production release uses one `ai-gateway-ops` environment's Cloudflare release credentials, internal authentication keys, and provider credential shards. Gateway access keys live in Cloudflare Worker Secrets.

## Production Environment

The deployment manifest targets `production`. Action Worker reads flat configuration from the `ai-gateway-ops` GitHub Environment. Nodes and other non-sensitive configuration are stored as Variables; credentials as Secrets.

Action Worker exports resolved Variables and exposes only source-declared deployment Secrets. `.github/deploy.secrets.allowed` defines the maximal exposure scope for application secrets. Central control credentials are removed before `scripts/deploy.sh` executes.

Core production Variables include:

- optional `AIG_IS_DEPLOY_ENABLED=false` emergency kill switch;
- `CLOUDFLARE_ACCOUNT_ID`;
- `AIG_PUBLIC_URL`;
- at least one `AIG_TIER{1,2}_NODES_XX` shard; legacy `AIG_TIER3_*` must never appear in the new runtime;
- `AIG_AFFINITY_KV_ID`, required when configuring Tier 1 nodes (GitHub deployment preflight enforces it; missing at runtime auto-disables affinity with the main path intact);
- optional `AIG_ALLOW_DEGRADED=true`: explicitly allow deploying with excluded nodes (default deny);
- optional `AIG_USAGE_D1_ID`;
- optional `AIG_ANALYTICS_DATASET`: Workers Analytics Engine dataset name (letters, digits, underscores, max 64 characters); when set, deployment adds the `GATEWAY_EVENTS` binding — see [cross-isolate call analytics](#cross-isolate-call-analytics);
- corresponding `AIG_ACCESS_MODELS_{AIR,PRO,MAX,ULTRA,AGENT}`;
- optional `AIG_MODELS_CONFIG`, `AIG_POLICIES_CONFIG`, and other runtime Variables.

Production Environment Secrets include:

- `CLOUDFLARE_API_TOKEN`: Cloudflare release credential for deploying Workers and D1 migrations/bindings;
- `AIG_INFERENCE_AUTH_KEY`, `AIG_PERCEPTION_AUTH_KEY`, `AIG_GENERATION_AUTH_KEY`: internal service authentication keys between Gateway and the three private centers;
- `AIG_TIER{1,2}_CREDENTIALS_01` through `_10`: each used shard is one Secret whose value is a `{ "node ID": "Provider API Key" }` JSON object.

`CLOUDFLARE_ACCOUNT_ID` is a non-sensitive account identifier, mapped by central policy to `CLOUDFLARE_ACCOUNT_ID_SECONDARY`. Because `resolve-secret-scope` aliases only names declared in `.github/deploy.secrets.allowed`, the three names must agree with `.github/deploy.secrets.required`.

Deployment preflight checks every private node's credentials by Tier and node ID. Private centers receive only the node credentials their own center uses, and the three center authentication keys serve their corresponding Service Bindings.

Ordinary deployment via `wrangler secret list` reads only Secret names and types; the Gateway must simultaneously hold the `AIG_INFERENCE_SERVICE`, `AIG_PERCEPTION_SERVICE`, and `AIG_GENERATION_SERVICE` private bindings plus corresponding internal authentication Secrets, and must **no longer hold any `AIG_TIER{1,2}_CREDENTIALS_XX` upstream provider credentials**; the three capability centers each hold the static Token Secrets they need. Application access-key names are checked before release. New Gateway versions inherit current keys by name, excluding legacy subscription and provider shards. Historical versions keep their original bindings for rollback. The actual secret inventory is re-verified after release.

Pre-deployment static preflight validates Variables and bindings; post-deployment, `GET /health/ready` (needing no gateway access key) checks the online build SHA, readiness, and degraded marker. That endpoint returns only `build`, `status`, `ready`, and `degraded`, with no node or diagnostic detail. Degraded capacity is denied by default; if nodes were excluded or readiness fails, deployment rolls the Gateway back through the controlled flow. This version **must simultaneously configure** Inference, Perception, and Generation Service Bindings with their respective center authentication Secrets.

## Cross-isolate call analytics

`/health` and `/metrics` reflect only the single isolate answering them and cannot answer "how much each free key used, how often it was rate-limited, how many requests succeeded only via retry or hedge". With `AIG_ANALYTICS_DATASET` set, the gateway writes one Workers Analytics Engine datapoint per **real upstream call**; unset, unbound, or write failure leaves gateway behavior completely unchanged. This data is observability-only and never joins routing.

| Position | Content |
| --- | --- |
| `index1` | node id (sampling key) |
| `blob1`–`blob7` | node id, provider, tier, logical model, outcome (`ok` or a failure class such as `rate_limit`, `server`), role (`primary`, `hedge`, last same-key retry `retry`), routing |
| `double1`–`double4` | upstream HTTP status (0 with no response), header latency, first-meaningful-output latency, that call's duration (milliseconds, -1 when unknown) |

For streaming requests, `ok` means the first meaningful output has committed; interruptions after commit still land in gateway logs.

Query via the [Analytics Engine SQL API](https://developers.cloudflare.com/analytics/analytics-engine/sql-api/) (requiring an API Token with Account Analytics read permission). Example: per-key call outcome distribution over the last day:

```sql
SELECT blob1 AS node, blob5 AS outcome, SUM(_sample_interval) AS calls
FROM gateway_events
WHERE timestamp > NOW() - INTERVAL '1' DAY
GROUP BY node, outcome
ORDER BY node, calls DESC
```

Replace `gateway_events` with your dataset name. Grouping by `blob6` shows the extra upstream-call share from retries and hedges.

## Cloudflare free-plan budget

The gateway is designed for Workers Free. The table below lists free quotas (per account per day, resetting at UTC midnight), how the gateway consumes them, and behavior beyond them. Figures come from Cloudflare's published free quotas; the CPU row is an estimate measured on Node (V8 like workerd, but not the same runtime).

| Resource | Free quota | Gateway consumption | Beyond quota |
| --- | --- | --- | --- |
| Workers requests | 100,000/day | once per client request; `/health`, `/metrics`, and other diagnostic requests also count | requests rejected by Cloudflare until reset |
| CPU time | 10ms per request | request-body parse/rewrite overhead grows with body size: ~2–3ms/MB forwarded verbatim, ~5ms/MB requiring re-serialization (model aliasing, protocol conversion), 4 MB ≈ 22ms | that request is terminated by Cloudflare |
| KV reads | 100,000/day | session affinity: with `x-session-id` (or Claude Code's `x-claude-code-session-id`) and at least two servable Tier 1 keys, once per session per isolate, then at most one background refresh per 5 seconds; shared cooldowns: once per active isolate's first request, then at most once per 5 minutes | read failure counts as no data: no bias, no write, cooldowns apply locally only |
| KV writes | 1,000/day | session affinity: once per new session's first success, once after 30+ idle minutes on return, once on migration to another key; shared cooldowns: once only upon learning a new long cooldown | write fails; affinity and cooldown sharing degrade to local-only |
| D1 written rows (optional `AIG_USAGE_D1_ID`) | 100,000/day | usage merges inside the isolate by (category, hour, model); the first event attempts commit immediately, later events refresh every 5 minutes by default with 500 accumulated events triggering early refresh and expiry aggregate reads also triggering; failures retry after 60-second backoff. Each batch writes at most 2 rows per category globally (hour and lifetime), plus sampled model rows appearing in the batch; unwritten isolate buffers may be lost on reclamation | usage-statistics writes fail without affecting requests |
| Analytics Engine (optional `AIG_ANALYTICS_DATASET`) | 100,000 datapoints/day | one per upstream call | write failure does not affect requests |

From this:

- Long-context requests are the first limit hit on the free plan. Multi-MB requests may exceed 10ms CPU and be terminated, especially through model aliasing or protocol conversion; clients should control context size.
- A client rotating a fresh `x-session-id` per request writes KV once per request, quickly exhausting the daily 1,000 writes and taking cooldown sharing down with it. Keep session IDs stable or send no header.
- D1 total rows count all committed provider usage; model-token detail samples by `AIG_TOKEN_D1_SAMPLE_PCT` without extrapolation. Historical rows left by older versions may mix sampling calibers and cannot be restored to exact totals. Each isolate's first event attempts commit immediately; later events refresh every 5 minutes by default, the 500-event threshold triggers early, and expiry aggregate reads or explicit flushes also commit; timed retries after write failures keep the 60-second backoff. Low-traffic isolates may still lose uncommitted buffers on reclamation.
- 100,000 rows/day is the shared account quota. Actual D1 row writes depend on simultaneously active isolate counts, 5-minute batch counts, model counts, and upstream attempt counts; without production telemetry, no inference about actual quota headroom is made.

## Source-owned deployment entry

`scripts/deploy.sh` receives the admitted exact source SHA via `DEPLOY_SOURCE_SHA`. It sequentially:

1. honors the emergency deployment switch;
2. requires the full, immutable source SHA;
3. installs locked Node dependencies;
4. runs `npm run validate:deploy` and `npm run check:deploy`;
5. prepares Wrangler configuration containing only non-sensitive variables and bindings;
6. generates the Inference, Perception, and Generation centers' configurations within the same protected pipeline, verifies all nodes' provider credentials, records the Gateway's current Cloudflare version, then publishes the three **non-public** centers in order;
7. synchronizes each center's provider shards and internal authentication, then checks Cloudflare Secret names and continues to publish the Gateway only after sync completes;
8. builds an inheritance plan from the Gateway Secret inventory, excluding legacy OAuth and migrated provider credentials;
9. publishes Gateway code without `--secrets-file`, preserving application access keys already on Cloudflare;
10. verifies the online Gateway's actual Secret inventory and exact source SHA;
11. on post-deployment verification failure, rolls back only while release identity still matches, to an explicitly recorded historical version UUID, and verifies the restored version through Cloudflare.


**Unified entry**: still choose only `fongap-labs/ai-gateway` / `production` from Action Worker's `Manual · Deploy Service`, or use the originally admitted automatic-deployment trigger. Never start a separate private-center code-release workflow.

**First-migration note**: one deployment establishes the private Workers and synchronizes Provider credentials from `ai-gateway-ops`. The deploy script reports attempted center and Gateway stages on failure. Before recovery, verify every Worker's version and choose a compatible SHA.

Cloudflare is the execution target, not the canonical configuration-edit entry.

## Node credential binding

Config and Secret shards are independent partitions. Runtime binding is by **Tier + node id**, not shard-suffix matching.

To add or rotate a Provider API Key, update the same tier's `AIG_TIER{1,2}_CREDENTIALS_XX` Secret in Action Worker's `ai-gateway-ops` environment. The Secret's JSON keys use the raw `id` from the node Variable. Shard numbers may be allocated independently — for example a node in `AIG_TIER1_NODES_09` may live in `AIG_TIER1_CREDENTIALS_01`. A node ID may appear in only one credential shard. Deployment filters and synchronizes corresponding entries by center routing.

## Gateway access groups

```text
AIG_ACCESS_KEY_AIR       + AIG_ACCESS_MODELS_AIR
AIG_ACCESS_KEY_PRO       + AIG_ACCESS_MODELS_PRO
AIG_ACCESS_KEY_MAX       + AIG_ACCESS_MODELS_MAX
AIG_ACCESS_KEY_ULTRA     + AIG_ACCESS_MODELS_ULTRA
AIG_ACCESS_KEY_AGENT     + AIG_ACCESS_MODELS_AGENT
```

A configured key whose model allowlist is empty or missing fails closed and grants access to zero models.

## Verification and rollback

The deployed Git commit SHA is passed into the Worker build. Public `/health/ready` exposes that build identifier; full `/health` diagnostics still require authorized access.

Before deployment, `scripts/deployment-recovery.mjs` records the current `ai-gateway` deployment and version UUIDs with the Cloudflare API Token. The rollback target must be the single version currently carrying 100% of traffic. Legacy Worker public-readiness endpoints and source-SHA annotations do not participate in this step. Wrangler annotates this release `action-worker:deploy:<SHA>`; after release, verify that annotation, version UUID, and deployment UUID.

Post-deployment verification requires `/health/ready`'s online build SHA to match the admitted SHA; only after confirming the current Cloudflare UUID also matches this release record may success be audited. On readiness failure, first confirm the current version still belongs to this release, then pass the pre-deployment-recorded version UUID to Wrangler. Cloudflare must confirm that historical version again carries 100% of traffic. Even when old-version recovery succeeds, the release job still fails. Gateway code upload carries no Secret values.

**Boundary**: Cloudflare's version-switch interface is not a conditional atomic write; between the pre-rollback read and the real write there remains a very short external concurrent-release window. Central single-concurrency dispatch covers only the central entry and provides no distributed mutex for bypass releases. Observed production drift must refuse rollback; before exclusive control is proven, these source contracts do not constitute real production rollback acceptance.

D1 migrations are not transactionally undone by Worker rollback. Migration changes must therefore stay safe on both sides of the deployment/rollback boundary.

## Local/operator lifecycle

Direct local deployment remains the operator path, independent of the governed GitHub production path:

- `npm run deploy` — deploy directly from a configured checkout;
- `npm run cf:login`, `npm run cf:whoami`, `npm run tail` — Cloudflare operator commands.

All direct Cloudflare CLI calls go through `scripts/cloudflare-wrangler.mjs`. Version-controlled `wrangler.jsonc` remains the repository baseline; local override configuration belongs in the git-ignored `wrangler.user.jsonc`.

## Repository protection

`validate-merge` is the required merge authority at PR stage. Production deployment is a post-merge execution step, not a required PR check.

See [github-repository-settings.md](github-repository-settings.md) for repository settings; [configuration](configuration.md) for runtime-configuration semantics.

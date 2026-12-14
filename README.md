<div align="center">

# AI Gateway

**A self-hosted AI API gateway on Cloudflare Workers that routes many model providers, keys, and quotas through one unified OpenAI / Anthropic-compatible endpoint.**

[![CI Status](https://img.shields.io/github/actions/workflow/status/fongap-labs/ai-gateway/ci.yml?branch=main&label=CI&style=flat-square&labelColor=1D3F45)](https://github.com/fongap-labs/ai-gateway/actions/workflows/ci.yml)
[![License](https://img.shields.io/github/license/fongap-labs/ai-gateway?label=License&style=flat-square&labelColor=1D3F45&color=0f5d53)](LICENSE)
![Runtime: Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-0f5d53?style=flat-square&logo=cloudflare&logoColor=ffffff&labelColor=1D3F45)

[Quick Start](#quick-start) · [Configuration](docs/operations/configuration.md) · [Deployment](docs/operations/deployment.md) · [Security](SECURITY.md)

</div>

## What this is

AI Gateway targets individuals, families, and trusted small teams combining free quotas and paid API Tokens from many providers into their own gateway. Clients use one gateway address and their own access key, holding no upstream keys.

It is not a public API resale service and offers no user billing, multi-tenancy, or enterprise-grade permission management. **Self-hosting is not zero-cost**: Cloudflare resource usage, upstream API fees, and quota limits are the operator's own responsibility.

## Core capabilities

| Capability | Current implementation |
| --- | --- |
| Unified interfaces | OpenAI Chat Completions, Responses, and Anthropic Messages interfaces; protocol conversion per request capabilities |
| Tiered scheduling | Node selection by Tier 1 (free API Keys) → Tier 2 (paid API Tokens) |
| Failure recovery | Cooldowns, retries, and fallbacks driven by rate limits, quotas, and upstream failures; the same logical model may cross-protocol fall back and use compatible model-family fallback |
| Permissions and isolation | Gateway keys with independent model allowlists authorizing the AIR, PRO, MAX, ULTRA, and AGENT groups |
| Runtime observability | Health checks, runtime metrics, a dashboard, and optional D1 usage storage; statistics coverage depends on configuration and resource limits |

~~~mermaid
flowchart LR
    A["Client request"] --> B{"Key valid and<br/>model authorized?"}
    B -- No --> X["Reject request"]
    B -- Yes --> C["Tier 1<br/>free capacity"]
    C -- Success --> F["Return result"]
    C -. Unavailable .-> D["Tier 2<br/>paid API Token"]
    D -- Success --> F
    D -. Unavailable .-> G["Return error"]
    classDef primary fill:#0f5d53,stroke:#0f5d53,color:#ffffff
    classDef neutral fill:#e7f0f1,stroke:#0f5d53,color:#17211f
    class B,F primary
    class A,C,D,X,G neutral
~~~

The diagram shows capacity order, not unlimited retries. Requests share attempt counts and time budgets; **once a streaming response starts outputting, the upstream never transparently switches**. Different interfaces and model capabilities may constrain fallback paths.

## Four compute Workers + Operations (five Workers total)

```mermaid
flowchart LR
    Client[Client] --> Gateway[Gateway: auth, quota, routing]
    Gateway -->|Private Service Binding| Inference[Inference Center: text inference]
    Gateway -->|Private Service Binding| Perception[Perception Center: image understanding]
    Gateway -->|Private Service Binding| Generation[Generation Center: image generation]
    Gateway --> Stats[(Shared usage D1)]
    Operations[Operations: scheduled maintenance] --> Stats
```

- The Gateway handles only authentication, quota, scheduling, rate limiting, and failure recovery; it never requests providers directly.
- Image requests allow only models explicitly declaring vision capability, passed natively through Perception; text-only models receiving images return 400 directly, with no auto-recognition or injected recognition text.
- The Inference, Perception, and Generation private centers execute by capability and each holds its corresponding provider credentials; the Gateway calls them through Service Bindings.
- Operations runs only scheduled maintenance, aggregating and retaining usage data through the shared D1; it has no public request routes and holds no provider credentials.
- Scheduling is fixed at Tier 1 free API Keys → Tier 2 API Tokens; membership OAuth and a third tier are not part of the current runtime.

This describes repository architecture and offline release contracts. Worker existence, health, Secret ownership, Service Bindings, D1/KV, and Cron handover on production Cloudflare must be verified against the latest read-only inventory and runtime evidence; source merges or Mock passes do not equal completed production switches. This repository keeps `.github/deploy.json` at `automatic:false`. See the [four-Worker migration and rollback plan](docs/operations/center-migration-plan.md) and the [Cloudflare read-only inventory notes](docs/operations/cloudflare-read-only-inventory.md) for operating steps.

## Quick Start

Requires Node.js **22.18.0 or later**, a Cloudflare account, at least one usable upstream node, and an HTTPS domain reachable after deployment. Direct deployment additionally requires creating and binding a Cloudflare KV namespace named `TIER1_AFFINITY`; D1 usage statistics are optional.

~~~bash
git clone https://github.com/fongap-labs/ai-gateway.git
cd ai-gateway
npm ci
npm run cf:login
~~~

Configure in this order before deploying:

1. Prepare your node JSON per the [node example](config/tier1-nodes.example.json), plus a local credentials JSON for nodes needing static credentials; node configuration must contain no secrets.
2. Create an uncommitted `wrangler.user.jsonc` per the [local configuration example](wrangler.user.jsonc.example), configuring the Worker, `TIER1_AFFINITY` binding, and D1/domain as needed.
3. Configure node variables such as `AIG_TIER1_NODES_01`, credential secrets such as `AIG_TIER1_CREDENTIALS_01`, and at least one `AIG_ACCESS_KEY_<GROUP>` + `AIG_ACCESS_MODELS_<GROUP>` pair. Node Config and credential Secret shards are independent and join by **Tier + node ID**, not shard suffix; groups never inherit model permissions from one another.
4. Validate all production variables, secrets, and deployment conditions per the [configuration docs](docs/operations/configuration.md); legacy three-tier production configuration must run the two-tier migration preflight before a controlled switch.

After configuration, run with your own file paths:

~~~bash
npm run config:check -- --tier1 ./my-nodes.json --secrets ./my-secrets.json
npm run deploy
~~~

`config:check` validates only local node and credential files and never uploads them to Cloudflare automatically. `npm run deploy` is the operator's direct-deployment entry; the repository's formal production environment uses [Action Worker central CI, controlled deployment, and rollback](docs/operations/deployment.md) and must not bypass its gates with direct deployment.

### Verification and client integration

~~~bash
curl https://your-gateway.example/health/ready
curl -H "Authorization: Bearer YOUR_MAX_OR_ULTRA_KEY" https://your-gateway.example/health
curl -H "Authorization: Bearer YOUR_GATEWAY_KEY" https://your-gateway.example/v1/models
~~~

`/health/ready` publicly returns the build SHA, readiness, and degraded marker, with no node or diagnostic detail; deployment and rollback verify versions with it. Detailed `/health` and `/metrics` default to MAX/ULTRA groups only, adjustable via `AIG_DIAGNOSTICS_GROUPS`. `/v1/models` still requires a gateway access key and shows only models that key may access. Clients use logical model IDs from the current model catalog rather than necessarily upstream raw model names.

| Client protocol | Gateway address | Request entry |
| --- | --- | --- |
| OpenAI-compatible | `https://your-gateway.example/v1` | `/chat/completions`, `/responses`, `/models` |
| Anthropic-compatible | `https://your-gateway.example` | `/v1/messages`, `/v1/messages/count_tokens` |

Clients replace raw provider keys with gateway access keys. Actual environment variable names depend on the client; see the [configuration notes](docs/operations/configuration.md) for integration details.

Real upstream acceptance cannot rely on central CI alone: existing `npm run validate:merge` checks offline contracts and never touches production providers. First confirm the online `/health/ready` build SHA matches the target release, then run the existing real-HTTP acceptance scripts in a **controlled environment** (they issue real text-inference requests):

~~~bash
# Set AIG_ACCESS_KEY_MAX locally and securely first; never write the key into command arguments or logs.
node scripts/check-live-gateway-capabilities.mjs \
  --url https://your-gateway.example \
  --chat-model YOUR_LOGICAL_TEXT_MODEL
~~~

The script can verify native vision image input via `--vision-model`; `--failover-model` observes failover, but only proves multiple real dispatches inside a controlled fault-node pool together with `--expect-dispatches`. **Image generation must explicitly pass `--run-image --image-model ...` and may incur upstream charges**. These real tests need the gateway URL, the corresponding group's access key, and usable upstream nodes; the script never fetches production credentials itself nor auto-publishes. CPU, memory, and D1/KV usage still need verification against Cloudflare account-side runtime metrics; passing tests do not prove free-quota sufficiency.

To save auditable, redacted real-acceptance evidence, use the wrapper script (it still calls the existing tests above without reimplementing the request chain):

~~~bash
node scripts/run-live-acceptance-report.mjs \
  --url https://your-gateway.example \
  --chat-model YOUR_LOGICAL_TEXT_MODEL \
  --expected-sha YOUR_APPROVED_40_CHARACTER_GIT_SHA \
  --report-file ../ai-gateway-live-acceptance.json
~~~

The script first checks the public `/health/ready` actual 40-character build SHA, readiness, and degraded state; **on version mismatch it never calls upstream models**. The acceptance scope may continue adding `--vision-model` and `--failover-model` from above, and image generation starts only with explicit `--run-image`. Reports record only version, check names, HTTP status, durations, request IDs, dispatch/fallback summaries, and fixed-category failure reasons — never request bodies, raw responses, images, or keys — written locally with exclusive creation so history is never overwritten; store them outside the repository and protect them well. Real requests may consume upstream quota, and a report does not represent completed Cloudflare whole-account CPU, D1, or KV acceptance either.


## Security and runtime boundaries

Upstream credentials and gateway access keys must live in Secrets and never be written into repositories, node JSON, or request URLs. `/health/ready` publicly returns only minimal release-readiness information; detailed `/health`, `/metrics`, and model interfaces require authentication. **The dashboard `/` and status image `/readme-status.svg` are public by default**; set `AIG_PUBLIC_DASHBOARD=false` to keep them private.

Tier 2 accepts only static API Tokens, never membership logins or OAuth; availability is bounded by paid API quotas, provider limits, and upstream state. When KV, D1, or edge resources hit limits, some shared state and statistics capabilities may degrade; never treat the gateway as a zero-failure or zero-cost service.

## Documentation and contributing

| Content | Docs |
| --- | --- |
| System architecture, routing, and protocols | [Architecture overview](docs/architecture/overview.md) · [Four-Worker boundaries](docs/architecture/edge-capability-boundaries.md) · [Routing model](docs/architecture/routing-model.md) · [Protocol model](docs/architecture/protocol-model.md) · [Source migration log](docs/architecture/module-boundaries.md) |
| Configuration and troubleshooting | [Configuration](docs/operations/configuration.md) · [Troubleshooting](docs/operations/troubleshooting.md) |
| Deployment, CI, and rollback | [Deployment](docs/operations/deployment.md) |
| Contributing, security, and all docs | [Contributing guide](CONTRIBUTING.md) · [Security policy](SECURITY.md) · [Documentation index](docs/README.md) |

## License

This project is released under the [MIT License](LICENSE). Third-party components remain under their own licenses.

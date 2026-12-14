# Configuration

Production configuration is delivered to Cloudflare Workers by GitHub Actions. Non-sensitive account configuration belongs in repository Variables; credentials belong in Secrets. The Cloudflare Dashboard is not the canonical source for routine configuration.

## Native tracing (off by default)

Cloudflare Workers include built-in OpenTelemetry automatic tracing and custom Spans. This repository records at its Gateway, Inference, Perception, and Generation execution boundaries Spans containing only request ID, model, node, stage, status, and duration — never request bodies or secrets.

A deployment task may explicitly set **`AIG_TRACE_HEAD_SAMPLE_RATE=0.01`** so all four Workers' Wrangler configurations enable native tracing at 1% sampling; unset keeps the current log-only state, `0` disables, and illegal values are rejected at release preflight. This value only generates deployment configuration and is never delivered as a Worker runtime variable.

If an OpenTelemetry tracing destination has been created in Cloudflare Observability, additionally set **`AIG_TRACE_EXPORT_DESTINATION=<destination-name>`**; it requires a positive sampling ratio or is rejected. Without a destination, only Cloudflare's built-in trace storage is used. Both are non-Secret deployment parameters needing no four-way separate configuration. Production still deploys through the existing approval gates; configuration generation does not mean production has switched. Low-ratio sampling guarantees only **some** requests are captured and that all cross-Worker calls appear in one complete Trace is not guaranteed; captured Spans can be correlated by the internal `aig.request_id`.

## Configuration sources

| Source | Purpose |
| --- | --- |
| `AIG_TIER{1,2}_NODES_01..10` | current two-tier non-sensitive account/node definitions; the former Tier 3 is for historical migration preflight only and is forbidden as a runtime variable |
| `AIG_TIER{1,2}_CREDENTIALS_01..10` | static Token Secrets bound by the private execution centers by Tier + node ID; former Tier 3 shards must not be kept directly in the new runtime |
| `AIG_ACCESS_KEY_{AIR,PRO,MAX,ULTRA,AGENT}` | gateway access keys |
| `AIG_ACCESS_MODELS_{AIR,PRO,MAX,ULTRA,AGENT}` | per-group logical-model allowlists |
| `AIG_MODELS_CONFIG` | optional logical-model metadata/capability declarations |
| `AIG_POLICIES_CONFIG` | optional policy overrides; when `AIG_MODELS_CONFIG` references a non-built-in policy name, the same-named policy must be defined here |
| `AIG_DASHBOARD_MODELS` | optional public-dashboard logical-model display allowlist |
| `AIG_SESSION_HEADER_ALIASES` | optional session-header aliases, comma-separated; default `x-claude-code-session-id`, `disable` turns aliasing off |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account identifier; its value comes from the host repository Variable `CLOUDFLARE_ACCOUNT_ID_SECONDARY` (injected through central aliasing; that name must be declared in `.github/deploy.secrets.allowed`) |

Tier 1 node affinity reads `x-session-id` first, then the aliases configured in `AIG_SESSION_HEADER_ALIASES`, supporting only `x-session-id` and `x-`-prefixed aliases ending in `-session-id` or `-conversation-id`. Custom aliases replace the default; include Claude Code's compatible header in configuration to keep it. Without a valid session header, ordinary node scheduling applies, unaffected for protocol conversion or error handling.

`src/config/runtime-vars.ts` is the sole source of runtime-variable defaults and value ranges. Production release runs read-only preflight uniformly across the inference, perception, and generation centers before modifying Cloudflare. Policies `default`, `fast`, `long-reasoning`, `chat`, and `coding` are built into code and need no `AIG_POLICIES_CONFIG`; only references to other custom policies require defining them in this variable. Every center still needs at least one real node meeting capability requirements; empty nodes cannot substitute for production capability.

**Production switch status**: on 2026-11-09 the new two-tier source merged, but that does not mean online configuration has switched. The repository still retains deployment manifests, but `automatic: false` temporarily freezes automatic production dispatch; historical Environment deployment requests need independent verification. Before release, confirm legacy credentials and center bindings per the [two-tier production switch gates](../architecture/two-tier-cutover.md); do not approve pending automatic deployments directly. Edge cache may use only the separate `AIG_EDGE_CACHE_HMAC_KEY` Secret (at least 32 characters) and the legacy membership Token key must not be restored.

## Access groups

The five mutually independent groups are `AIR`, `PRO`, `MAX`, `ULTRA`, and `AGENT`. A configured group needs both of:

```text
AIG_ACCESS_KEY_<GROUP>
AIG_ACCESS_MODELS_<GROUP>
```

Groups never inherit from one another. An empty or missing model allowlist means zero model authorization for every group, including `AGENT`. Group names are authorization boundaries only and assign no priority to the Tier 1 scheduler.

## 管理面板

1. 网关保留至少一组环境访问密钥。绑定 `TOKEN_STATS_DB`，按顺序应用 D1 迁移，包括 `0014_admin_access_keys.sql` 和 `0015_provider_routes.sql`。
2. 在网关 Worker Secrets 中设置独立随机密钥 `AIG_ADMIN_KEY`，通过 HTTPS 打开 `/admin` 登录。未设置密钥或 `AIG_ADMIN_ENABLED=false` 时管理入口关闭。管理密钥仅在当前页面内存中使用。
3. 在访问密钥页创建、编辑、暂停或删除 D1 密钥。创建后立即复制，数据库只保存摘要。未勾选全部模型时，空列表表示无模型权限。`AIG_ADMIN_KEYS_ENABLED=false` 可暂停所有动态密钥及其管理。环境密钥仍由部署配置管理。
4. 提供商默认只读。设置 `AIG_ADMIN_PROVIDERS_ENABLED=true` 后可以管理网关路由。先在对应私有 Worker 部署节点和上游凭据，再在面板填写一致的节点 ID、提供商、HTTPS 地址和模型映射。每行使用 `逻辑名称=原生名称`，禁止填写凭据。网关无法验证私有 Worker 的实际配置，也不会修改私有 Worker 的地址或凭据。
5. 启用路由管理后，网关读取 D1 中的路由覆盖配置，数据库不可用时相关请求返回 503。停用或删除部署节点只影响网关调度。关闭 `AIG_ADMIN_PROVIDERS_ENABLED` 会恢复环境中的路由，包括此前在面板中删除的部署节点。关闭管理入口不会撤销已保存的路由或访问密钥。

## Node configuration

Node JSON describes an account/endpoint, not protocol implementation details.

Required fields:

```text
id
provider
base_url
models
```

Optional fields:

```text
priority
surfaces
key_group
quota_group
physical_model_quota_groups
reasoning
```

Example:

```json
{
  "id": "node-01",
  "provider": "<registered-provider-id>",
  "base_url": "https://provider.example/v1",
  "priority": 10,
  "quota_group": "shared-free-account",
  "physical_model_quota_groups": {
    "<upstream-model-id>": "model-specific-window"
  },
  "models": {
    "<logical-model-id>": "<upstream-model-id>"
  }
}
```

Rules:

- `id` must match `^[a-z0-9][a-z0-9-]{0,63}$` and be globally unique.
- `tier` is not a node field; the variable-name prefix decides its tier.
- Credentials never appear in node JSON.
- `provider`, `base_url`, and `models` are required. Every node must explicitly declare `base_url` and must not use legacy membership-subscription fallback endpoints.
- Unless insecure HTTP is explicitly enabled, `base_url` must be an absolute HTTPS address.
- When provided, `priority` must be a non-negative integer. Tier 2 may use it; Tier 1 never uses static node priority in P2C scoring.
- `models` is a mapping object from logical models to upstream models. At execution an explicit, non-empty physical model mapping must exist; same-name mappings are legal. An empty mapping `{}` parses but yields no dispatchable physical model.
- `quota_group` is a non-sensitive quota-domain identifier explicitly declared by the operator from the provider contract. Nodes sharing the same identifier under the same tier, provider, and base_url share local request-quota reservation; it lets distinct credentials share account quota. It creates no quota, raises no limits, and coordinates nothing across isolates. Unconfigured, grouping still follows actually-identical credentials, and without confirmable shared relations nodes stay isolated.
- `physical_model_quota_groups` can map configured physical models to independent quota domains. Keys must be physical model IDs actually used in `models`; values follow `quota_group` identifier rules, with identical values in the same scope meaning shared quota. Model-level declarations take precedence over node-level `quota_group`. Configure only with provider evidence; never use `key_group` as a multi-credential shared-quota declaration.
- For cross-protocol conversion to Responses, requests without a maximum output token count stay unset so the real provider handles them; explicit output caps are never lost.
- Without `AIG_USAGE_INCLUDE_MODE`, upstream streaming requests gain no `stream_options.include_usage`. Only explicit `on` or `auto` allows injection (`auto` still respects provider defaults and exclusion lists). This avoids free compatible nodes returning 422 over unsupported extra parameters.
- `protocol`, `limits`, credential fields, and any other unknown fields are rejected. `surfaces` is an optional node-level API-surface list constraining or explicitly enabling physical endpoints; model tool/reasoning capabilities must not be inferred from it.

There is currently exactly one node structure. No fallback or compatible schemas are retained.

A rejected node excludes only itself: remaining usable nodes keep serving, gateway state is `degraded` with reasons in `/health` `diagnostics`, and only with zero usable nodes is the state `invalid`. Duplicate node IDs or duplicate credential definitions are ambiguous and every copy of that ID is excluded. Any configuration error fails deployment preflight (see [troubleshooting](troubleshooting.md#gateway-is-degraded-or-invalid)).

### Tier 2 API Token nodes

Tier 2 accepts only static API Tokens. A node must declare `id`, `provider`, `base_url`, and `models`, and must contain no `auth`, OAuth login information, or directly embedded credentials. Upstream tokens live only in the corresponding private center's `AIG_TIER2_CREDENTIALS_XX` Secret shards.

**Shared-credential auto-recognition (Inference)**: text nodes need no manually filled `key_group`. The private Inference Center at execution time compares provider and actual Secrets in its own memory only, recognizing node combinations by identical credentials; through the authenticated internal Service Binding, keyless node groupings return to the Gateway with execution responses, and the Gateway strips that internal response header after consuming it. Groupings update with center Secret changes, with no new KV/D1 reads or writes. Without verified grouping information, existing node isolation is maintained and whether two keys are identical is never guessed. An existing `key_group` is retained as compatible input but is not required for shared-key recognition and does not take precedence over the center-returned real credential relation. Model-family logical fallback across Pro/Max/Ultra still must check whether the model catalog contains permitted candidates, never inferring compatibility from model names alone.

## Provider wire profiles

Provider Adapters define base protocols and default API surfaces; optional node `surfaces` declares the interfaces a physical endpoint actually provides:

- `provider: "anthropic"` → Anthropic protocol, `messages` surface.
- `provider: "openai"` → OpenAI protocol, `chat_completions` and `responses` surfaces.
- other providers → OpenAI-compatible `chat_completions` surface.

Runtime adds the default API surfaces or node-configured `surfaces` to `RuntimeNode`. Undeclared keeps legacy defaults exactly. OpenAI wire protocol (non-image-specific) may explicitly choose `chat_completions` and/or `responses`; Anthropic may choose only `messages`. Wrong surfaces, duplicates, and empty lists reject the node.

Wire protocol (`openai` / `anthropic`) is still defined by the Provider Adapter and accepts no node-level override. Only specific API endpoint availability can be overridden at node level in `surfaces`, with fixed model mappings and keys unchanged; never use that field as a static capability allowlist.

OpenAI Responses likewise joins cross-protocol translation; the three protocol surfaces convert pairwise (normalized IR matrix), with the built-in default chain:

```json
{
  "anthropic:messages": ["openai:chat_completions", "openai:responses"],
  "openai:chat_completions": ["anthropic:messages", "openai:responses"],
  "openai:responses": ["anthropic:messages", "openai:chat_completions"]
}
```

## Credential shards

Credential shards are JSON objects keyed by node ID:

```json
{
  "nvidia-01": "credential-value",
  "nvidia-02": "credential-value"
}
```

Config and Secret shard suffixes are independent. Binding is by **Tier + node id**, not by matching suffixes.

## Tier roles

Routing order is fixed:

```text
Tier 1 → Tier 2
```

- Tier 1: free or effectively free capacity; the main focus of reliability work.
- Tier 2: the static API Token quota pool, the final fallback once the free pool is exhausted.

## Legacy membership-subscription tier retirement

Legacy membership-subscription proxies, OAuth, Token refresh, and proprietary adapters are deleted. Every `/oauth/*` route returns 404. Legacy `AIG_OAUTH_*`, `AIG_TOKEN_ENCRYPTION_KEY`, and `AIG_IS_SUBSCRIPTION_ENABLED` configuration is rejected and cannot be re-enabled.

Before migrating former Tier 3 static Tokens into the new Tier 2, provide in a protected environment to `npm run config:cutover:plan` the legacy Tier 1/2/3 nodes, node-ID credential indexes, `AIG_POLICIES_CONFIG`, and `AIG_MODELS_CONFIG` (an explicit empty object when absent). The report checks Tier 2 static key retention, OAuth node retirement, ID/credential-reference conflicts, model-mapping fingerprints, and policy-quota rewrites; it outputs no upstream model names or credential values. It cannot verify whether different nodes reference the same real Secret value. The system never auto-reads, copies, or deletes legacy production Secrets and never changes historical D1 migration records.

## Runtime variables

Current numeric tunable parameters are owned by `src/config/runtime-vars.ts`:

- `AIG_UPSTREAM_HEADER_TIMEOUT_MS`
- `AIG_FIRST_EVENT_TIMEOUT_MS`
- `AIG_STREAM_IDLE_TIMEOUT_MS`
- `AIG_RATE_LIMIT_COOLDOWN_MS`
- `AIG_AUTH_FAILURE_COOLDOWN_MS`
- `AIG_REQUEST_BODY_MAX_BYTES`
- `AIG_FAILOVER_BUDGET_MS`
- `AIG_HEDGE_DELAY_MS`
- `AIG_REQUEST_HEDGE_MAX`
- `AIG_ACCESS_KEY_RPM`
- `AIG_AUTH_ATTEMPT_RPM`
- `AIG_EDGE_CACHE_TTL_SEC`

`AIG_AUTH_FAILURE_COOLDOWN_MS` defaults to one hour and is the credential-failure cooldown: 401 uses it directly; Tier 1 403s first walk the `0 -> 60s -> 10m` model-level ladder and reach it only after repeated failures (see the [reliability model](../architecture/reliability-model.md#cooldown-and-half-open-recovery)).

`AIG_REQUEST_BODY_MAX_BYTES` defaults to 20 MiB, max 32 MiB. It limits a single request; multiple large requests entering one isolate concurrently additionally share a 32 MiB "in-flight request bodies" budget (counted by declared `Content-Length`). Measured memory during one request's preparation is roughly 2–3× the body (text, parsed JSON, upstream copy), while one Worker isolate has only ~128 MB; beyond that the whole isolate is terminated with all its requests, streams, and learned Tier 1 state. New requests over budget therefore receive a retryable 503 (`Retry-After: 1`, error code `gateway_body_budget_exhausted`); with nothing else in flight, a single request at the cap always enters. Bodies with a valid `Content-Length` (finite and > 0) count by that value; bodies without a valid `Content-Length` (missing, non-numeric, or ≤ 0, e.g. chunked transfer) count by the worst case, `AIG_REQUEST_BODY_MAX_BYTES`; requests without bodies count nothing. Bodies are read as text before parsing, so oversized requests more easily hit Worker memory limits; do not raise this value unless an upstream genuinely needs it. Requests past 256 KiB never join the edge cache, and requests past 1 MiB never start a hedge. Unmodified native requests reuse the raw JSON text directly, avoiding a second `JSON.stringify`; raw text past 1 MiB is released after the first upstream request body is built or sent and never retained across streaming responses or later retries; after large streaming responses commit, parsed and protocol-converted request bodies are likewise released, avoiding prompt-tree retention for the whole stream.

Edge cache responds only to explicit `x-gateway-cache: true` requests; `temperature: 0` never auto-enables caching. `AIG_EDGE_CACHE_TTL_SEC` controls Cache API entry lifetime, defaulting to 4 hours for ordinary configuration; with `AIG_COST_GUARDS` enabled and no explicit TTL it is 1 hour, and `0` skips lookup and write. Cache keys use the current request domain and include routing, model, request body, streaming choice, key group, and a calling-credential fingerprint derived from the separate `AIG_EDGE_CACHE_HMAC_KEY`. Streaming and non-streaming responses never share entries. Only safe 200 JSON or protocol-terminal-complete SSE streams cache; tool calls, malformed/truncated/incomplete output, observation overruns, and responses past 256 KiB are never stored. Client cancellation stops cache fill. Hit and miss responses alike are sent to clients with `Cache-Control: private, no-store`, while internal entries use explicit `public, max-age`. The Cloudflare Cache API is per-datacenter local cache and never copies across datacenters; production deployment needs a custom domain supporting the Cache API. Rotating `AIG_EDGE_CACHE_HMAC_KEY` changes the calling-credential fingerprint so old cache entries no longer match.

`AIG_RATE_LIMIT_COOLDOWN_MS` is the Tier 2 node fallback wait when a 429 carries no hint at all. Tier 1 does not use it: Tier 1 keys follow the adaptive ladder `15s -> 30s -> 1m -> 2m -> 5m -> 10m -> 20m -> 30m` (see the [reliability model](../architecture/reliability-model.md#429-handling)). To change that ladder, set `AIG_RATE_LIMIT_STEPS_MS` to comma-separated milliseconds, e.g. `15000,30000,60000,300000`. Keep it unset unless a provider needs a different setting; missing or malformed values keep the default.

When a 429 classifies as short-window (minute-level throttling, from response wording or an explicit wait hint of at most 90 seconds), Tier 1 switches to the gentle five-minute-capped ladder `15s -> 30s -> 45s -> 1m -> 1.5m -> 2m -> 3m -> 5m`; to change that ladder, set `AIG_RATE_LIMIT_WINDOW_STEPS_MS` in the same comma-separated-milliseconds format (default ladder, long-quota starting point, and classification rules in the [reliability model](../architecture/reliability-model.md#429-handling)). Likewise, missing or malformed values keep the built-in window ladder.

When a 429 classifies as long-quota (hour-level and day-level windows, from response wording or an explicit wait hint of at least ten minutes), Tier 1 uses the long-quota ladder `5m -> 10m -> 20m -> 30m` and cools the whole key together. Such windows recover only at provider reset, but Tier 1 cools for at most 30 minutes: provider-declared waits (`Retry-After`, "resets in 4 hours" in the body) past 30 minutes still cool only 30 minutes, after which a single recovery probe confirms, avoiding recovered keys idling outside the pool for hours. 429s classified short-window (e.g. per-minute limits) never escalate to long-quota; they stay on the five-minute-capped window ladder. To change the long-quota ladder, set `AIG_RATE_LIMIT_QUOTA_STEPS_MS` in the same comma-separated-milliseconds format, e.g. `300000,600000,1200000,1800000`; operator-written ladders are used verbatim, and missing or malformed values keep the built-in ladder.

Built-in timeout and hedge defaults adapt to request-body size and reply mode (see the [reliability model](../architecture/reliability-model.md#adapting-to-request-body-size) and [routing model](../architecture/routing-model.md#hedge)): past 50,000 body characters, the request budget, header wait, and first-event wait each gain one second per additional 25,000 characters (45-second cap); non-streaming requests' header wait becomes the whole attempt window; the built-in 3-second hedge delay defers with large prompts, primary-node TTFT, and non-streaming replies (at least 10 seconds). Explicitly setting `AIG_HEDGE_DELAY_MS` or policy `hedge.delay_ms` is used verbatim.

`AIG_PUBLIC_DASHBOARD` (boolean, default `true`) decides whether the dashboard `/` and `/readme-status.svg` are public; `false` returns 404.

Other currently used variables include: `AIG_CORS_ORIGIN`, `AIG_USAGE_INCLUDE_MODE`, `AIG_USAGE_EXCLUDE_PROVIDERS`, `AIG_ANTHROPIC_COUNT_MODE`, `AIG_LOG_LEVEL`, `AIG_PROTOCOL_FALLBACKS`, `AIG_SHOULD_EXPOSE_UPSTREAM`, `AIG_HAS_STREAM_GUARD`, `AIG_CAN_USE_HTTP`, and `AIG_DASHBOARD_MODELS`. `AIG_OAUTH_*` belongs to retired configuration; see [legacy membership-subscription-tier retirement](#legacy-membership-subscription-tier-retirement).

`AIG_DIAGNOSTICS_GROUPS` decides which access-key groups may read detailed `/health` and `/metrics`, comma-separated and case-insensitive, e.g. `ULTRA` or `MAX,AGENT`. Unset defaults to `MAX,ULTRA`; `*` lets every valid key read. Other groups' keys receive `403` on those endpoints; `/v1/*` is unaffected. Public `/health/ready` returns only build SHA, readiness, and the degraded marker, with no node or diagnostic detail; release verification reads that endpoint directly and needs no gateway access key.

## Dashboard model display

`AIG_DASHBOARD_MODELS` is a logical-model display allowlist, comma-separated.

Example:

```text
AIG_DASHBOARD_MODELS=<comma-separated logical model IDs from the active catalog>
```

It changes no routing, authorization, `/v1/models`, fallback, D1 collection, or aggregate usage totals. It controls which public logical models appear in the model-status area and which may display by name in model-usage breakdowns; usage of models outside the allowlist rolls up into "Other".

## Capacity and reliability

Tier 1 uses observed runtime facts rather than guessed provider quotas:

- live in-flight work;
- real rate-limit responses, including quota-shaped provider errors normalized by the failure classifier;
- bounded adaptive cooldowns and `Retry-After`;
- provider-model heat;
- passive TTFT;
- soft session affinity, exploration, recovery/breaker state;
- the optional explicit `AIG_POLICIES_CONFIG.max_in_flight` safety cap.

When configuring Tier 1 nodes, GitHub deployment preflight requires `AIG_AFFINITY_KV_ID`; if runtime does not bind that KV, affinity is silently disabled and the main path still works. Production should use at least two independent Tier 1 accounts, set `AIG_ACCESS_KEY_RPM` non-zero, and give policies a finite `max_in_flight`; these are not hardcoded defaults.

Access-key groups add no routing-score factor. `AIG_ACCESS_KEY_RPM` protects gateway access keys; it is not a provider quota model. Its default is `0`, meaning unlimited; a positive value limits requests per minute per group. `AIG_AUTH_ATTEMPT_RPM` (default `60`, `0` disables) limits requests with auth failures, returning 429 (`gateway_auth_throttled`) over limit; see [SECURITY.md](../../SECURITY.md#authentication-failure-throttling) for details.

## Policies

Example:

```json
{
  "default": {
    "max_attempts": 5,
    "tier_attempts": null,
    "hedge": { "enabled": true, "tiers": ["tier1"] },
    "headers_timeout_ms": null,
    "first_event_timeout_ms": null,
    "failover_budget_ms": null,
    "max_in_flight": null
  }
}
```

Without explicit configuration, built-in `chat` and `coding` policies both allow up to 8 request-level logical attempts (the current safety cap), prioritizing rotation among Tier 1 free nodes. With both tiers available, cross-tier allocation initially reserves 1 Tier 2 fallback attempt and allocates at most 7 more to Tier 1; when Tier 1 has no schedulable nodes left, unused attempt budget may transfer to Tier 2. Success, node cooldown, retry admission, or total timeout ends earlier; the maximum is not a target to spend in full. Built-in policies disable Hedge, avoiding duplicate requests into the same free pool. Central deployment defaults for streaming and non-streaming attempt admission likewise adjust to 8; explicitly set lower caps still take precedence. `AIG_POLICIES_CONFIG` may override by name but is not a routinely required variable.

`max_attempts` is the request-level logical-attempt cap, and tier caps must fall within it. `headers_timeout_ms`, `first_event_timeout_ms`, and `failover_budget_ms` may override global timings per policy. Default policies select budgets by the built-in classification of logical model identity; operators may define policies in `AIG_POLICIES_CONFIG` and bind current logical models to them via `AIG_MODELS_CONFIG.<model>.policy`. Model-fallback candidates resolve only from the currently authorized model catalog under the per-request attempt cap; without an explicit `fallback`, a conservative family-discovery mechanism based on at least three trailing identifiers repeated across namespaces may auto-switch within the same namespace without supplementing `AIG_MODELS_CONFIG`. Models that cannot be reliably recognized still use only their own nodes; unconfigured, auto-fallback allows same-family Air → other tiers but forbids other tiers → Air (Code family likewise). When the current request model explicitly declares `fallback`, that configuration governs (including order and targets); explicit `fallback: []` performs no auto-inference. Logical model IDs and upstream mappings come from configuration and must not be copied into code or runbooks. Cross-tier supports strict Tier priority only; `budget_split`, weighted allocation, and other tier-budget modes are rejected as unknown fields.

## Request timing

Unless the resolved model policy provides `failover_budget_ms`, `AIG_FAILOVER_BUDGET_MS` is a request's global wall-clock budget. `AIG_UPSTREAM_HEADER_TIMEOUT_MS` and `AIG_FIRST_EVENT_TIMEOUT_MS` remain global stage defaults that model policies may override with `headers_timeout_ms` and `first_event_timeout_ms`. Native tiers, protocol fallback, model-family fallback, and bounded rechecks never reset the resolved budget. One physical dispatch shares a single absolute attempt deadline among header waiting, first meaningful output, response assembly, and bounded diagnostic reads. Hedge twins inherit that deadline.

Central deployment by default enables the existing request-admission, streaming-passthrough, hot-path-protection, cost-protection, and recovery-probe switches, and sets streaming and non-streaming attempt caps to 8, per-isolate in-flight request caps to 8, and the hedge cap to 0. Explicit variables at deployment may override these values; direct deployments should set the corresponding variables themselves. Model policies keep their original definitions and apply attempt caps when `AIG_REQUEST_ADMISSION` is enabled. Concurrency limits here apply inside a single isolate only and must not be taken as provider-global quota.

Agent clients should let the gateway carry a request's bounded in-request fallback and add at most one bounded client retry; retries of the same step reuse `x-gateway-deadline-ms` and obey `Retry-After`. Do not judge retryability by HTTP 503/504 alone; read the gateway error metadata. Cloudflare-returned 1102 may bypass the Worker's error handler: clients must additionally recognize resource errors, stop verbatim retries, and save progress. See the [protocol model](../architecture/protocol-model.md#error-envelopes) for the full description of protocol response headers and deadlines.

## Usage billing

Dashboard usage display deliberately separates public service volume from physical upstream work:

- token totals use real physical token consumption reported upstream, including retry/fallback/hedge attempt consumption when the upstream reported usage;
- public request counts count successfully delivered requests, so internal retries, fallbacks, or hedge twins never inflate them;
- model-usage breakdowns may show physical upstream call counts in their tool tips;
- TTFT `samples` counts successfully delivered requests carrying TTFT samples in the recent window, unaffected by model-token-detail sampling rates;
- missing upstream usage is recorded as missing and never estimated.

D1 usage and public status serve only as observability inputs; historical aggregates never affect routing decisions.

## Deployment identity

The deployment identity is the Git commit SHA, injected as `GITHUB_SHA` and exposed through public `/health/ready` as the `build` field. Named releases are created manually via Git tags / GitHub Releases when needed.

## Local validation

```bash
npm run config:check -- --tier1 <tier1-nodes.json> --secrets <secrets.json>
npm run validate:merge
```

`config:check` needs explicit file arguments: `--secrets` is required, and at least one of `--tier1`, `--tier2`; `--models` and `--policies` are optional.

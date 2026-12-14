# Repository Layout

In this repository, every kind of work has one durable owner: Worker runtime, tests, tooling, configuration examples, migrations, and docs. The physical layout should make that ownership obvious at a glance.

```text
src/                         Gateway domain tools and migration-period compatibility entries (neutral contracts in packages/)
├── config/                  Environment parsing, nodes, Model Registry, policy
├── providers/               provider → protocol/surface mapping and stream-usage exceptions
├── scheduler/               Tier 1 free-pool P2C/affinity, and Tier 2 token health/priority selection
├── reliability/             Failure classification, cooldown, quota/heat/state
├── transport/               Compatibility re-export of packages/transport; execution belongs to private Inference
├── perception/              Stable forwarding to the private Perception execution entry point
├── protocol/                Client validation, CORS, protocol-specific request/error behavior
├── conversion/              Chat / Responses / Messages compatibility re-exports; implementations in apps/inference and packages/conversion-core
├── stream/                  First-event guard, SSE parsing, stream lifecycle
├── request/                 Compatibility re-exports; actual orchestration, tier fallback, and attempts belong to apps/gateway
│   └── attempt/             dispatch, hedge, success handling, outcomes, attempt observability
├── observability/           Logs, metrics, D1/token usage, security diagnostics
├── runtime/                 Runtime availability and read-only public model status
└── dashboard/               Public/operator presentation layer

apps/                        Independent entry points: Gateway control plane, Inference/Perception inference execution, Generation image generation
packages/                    Neutral contracts, conversion IR, SSE transport, and usage-store primitives
operations/                  D1 usage maintenance and the independent Cron run entry point (release status verified separately)

tests/                       (does not exist) Controlled test suites live in action-worker: tests/packs/ai-gateway/

scripts/                     Repository/operator/CI tooling
├── README.md                Supported tool entry points and boundaries
├── cloudflare-wrangler.mjs  The only Wrangler version pin + direct CLI/deployment behavior
├── config-cli.mjs           Configuration check/diff CLI
├── node-config-shards.mjs   Node configuration planning/sharding
├── plan-node-configuration.mjs
├── github-deployment-config.mjs
├── *-check.*                Validation/operator checks
└── provider-discovery/      Read-only provider catalog/diff/report implementation

config/                      Public configuration examples
migrations/                  Ordered D1 migrations
docs/                        Long-lived current documentation
├── architecture/            Durable system boundaries and invariants
├── operations/              Current configuration/deployment/operator procedures
└── governance/              Rules followed by the change and verification system

.github/
├── workflows/               CI and PR governance dispatch (ci.yml, notify-action-worker.yml)
├── ISSUE_TEMPLATE/
├── pull_request_template.md
└── dependabot.yml
```

## Ownership rules

`src/` contains only code belonging to the Worker product/runtime. Test-only helpers and executable contracts belong in the central test pack (`action-worker:tests/packs/ai-gateway/`), never in this repository. Repository, deployment, installation, configuration, discovery, and validation tools belong in `scripts/`.

When a file's main purpose is verifying behavior and its failure is itself meaningful test evidence, it is a **test**. When an operator, CI, or maintainer invokes a file to perform an independent repository operation, it is a **script/tool**. Tests may call tools in `scripts/`, but tools never move into the test pack.

`migrations/` stays separate because migration order and immutability belong to the deployment contract, not to test fixtures.

Repository governance is enforced jointly by GitHub rules/workflows and executable checks. Developers may use local Git hooks, but `.githooks/` is not a repository-owned contract because machine-specific hook behavior is not portable and may rewrite commits outside CI review.

## Tool entry-point ownership

- Direct local code deployment: `npm run deploy`.
- Wrangler login, identity, tail, dev, and deploy calls all route through `scripts/cloudflare-wrangler.mjs`.
- `scripts/cloudflare-wrangler.mjs` is the sole owner of the Wrangler version pin in this repository.
- Compatibility aliases such as `setup-and-deploy.*`, `install.*`, `reconfigure.*`, `update.*`, and duplicate `deploy.*` wrappers are not independent responsibilities and must not be reintroduced.
- `wrangler.jsonc` is the version-controlled baseline; operator-specific configuration belongs in the git-ignored `wrangler.user.jsonc`.

Production deployment remains GitHub Actions' responsibility, not any local script's.

## Runtime boundaries

- `config` builds trusted internal configuration from external environment data.
- `src/providers/registry.ts` maintains only the provider → protocol/surface mapping and stream-usage exceptions; it contains no membership OAuth authorization, subscription refresh, or subscription-capability judgment. Account-level node JSON carries no protocol/surface fields.
- `scheduler` selects available nodes; it never calls providers directly.
- `reliability` records availability/failure state; it does not own protocol conversion.
- `request` orchestrates the domain modules; it must not reimplement their logic.
- Physical upstream HTTP semantics are owned by the private Inference/Perception/Generation centers; Perception receives only explicitly supported image requests, and `packages/transport` provides Worker-independent native-protocol and stream primitives.
- The Inference Center owns the explicitly verified protocol conversions among Chat, Responses, and Messages; `packages/conversion-core` holds the neutral IR and budget/fidelity primitives.
- Unless that contract is explicitly redesigned, `observability` and the public runtime projections never feed historical/D1 evidence back into routing.

## Tier 1 ownership

- `src/scheduler/tier1-scheduler.ts`: Eligibility → Affinity → P2C selection and slot claims.
- `src/scheduler/tier1-affinity.ts`: hashed session binding, caching, and escape decisions.
- `src/reliability/tier1-state.ts`: isolate-local in-flight, passive TTFT, cooldown, half-open, and adaptive rate-limit state.
- `src/reliability/tier1-heat.ts`: bounded provider-model heat and hedge/remaining-capacity protection.

Tier 1 access-key groups are for authorization only and own no scheduling-priority path. The Tier 2 static API Token pool keeps independent health/priority candidate selection and reliability state, with no membership-subscription token integration.

## Compatibility entries and retirement order

Pure forwarding files in `src/request/`, `src/conversion/`, `src/inference/`, and `src/generation/` do not represent a second execution implementation. The real runtime owners live in `apps/` and `packages/`; compatibility exports may still be referenced by the central Action Worker test pack or external tools. Before deleting, check source imports, central tests, and build entry points, and pass full CI at an exact commit SHA — never delete merely because a file is thin or unreferenced inside this repository.

`src/index.ts` is the minimal composition entry point of the currently deployed gateway, forwarding only Gateway `fetch` and Operations `scheduled`. Do not delete `scheduled` or switch early to a Gateway-only entry before the controlled Cron handoff completes and the new Operations is verified running independently; source-boundary checks enforce pure forwarding, and post-cutover retirement goes through separate verification.

## Conversion ownership

`src/conversion/result.ts` supplements direct converters and the normalized IR matrix with fidelity, diagnostics, and structured-output policy. `src/conversion/matrix/` pivots on the internal IR to cover pairwise Chat / Responses / Messages conversion.

## Dashboard / observability ownership

- `src/observability/token-usage-store/` owns persisted physical upstream token usage, delivered-request evidence, TTFT aggregation, and query contracts.
- `src/runtime/model-status.ts` owns the five-state public logical-model projection.
- `src/dashboard/model-status-view.ts` owns P50/P95/sample counts and dashboard-only model filtering.
- `src/dashboard/usage-view.ts` owns display of physical token totals, the successful public request count, and the per-model usage breakdown.

These modules are read-only consumers of runtime evidence. They never become routing inputs merely because the dashboard displays their data.

## File rules

- Executable tests and test-only helpers live in the central test pack, not this repository (there is no `tests/` directory).
- `scripts/` must not accumulate `*-test.mjs` files.
- `.githooks/` is not committed; local hooks are developer-local, advisory settings only.
- `docs/**/*.md` uses lowercase `kebab-case.md` naming, except the conventional `README.md`.
- `.dev.vars`, `.env*`, `secrets*.json`, and `wrangler.user.jsonc` stay local only and are git-ignored.
- A new top-level directory needs a durable responsibility that does not overlap existing owners.
- Never create `new`, `final`, `latest`, or version-suffixed copies for existing responsibilities.

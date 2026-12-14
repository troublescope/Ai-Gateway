# Tools

`scripts/` holds repository, operator, CI, configuration, deployment, validation, and provider-discovery tooling. It is not where Worker runtime code or tests live.

## Supported entry points

| Purpose | Entry point |
| --- | --- |
| Direct local code deployment | `npm run deploy` |
| Local Worker development | `npm run dev` |
| Cloudflare login / identity / log tail | `npm run cf:login`, `npm run cf:whoami`, `npm run tail` |
| Configuration checks | `npm run config:check -- --tier1 <file> --secrets <file>`; `config:show` and `config:diff` likewise take file arguments through `--` (see `scripts/config-cli.mjs`) |
| Provider Discovery | `npm run discovery:check`, `npm run discovery:summary` |
| Synthetic Tier 1 selection-overhead measurement | `node scripts/benchmark-tier1-selection.mjs`; `--scheduler-ref=<full commit SHA>` runs the same workload against a fixed source commit, `--eligible-counts=1,2,16` controls eligible node counts |

Production deployment remains GitHub-Actions-driven from the repository. Local entry points are operator tools; they never replace production CI gates.

## Wrangler ownership

`scripts/cloudflare-wrangler.mjs` is the repository's sole Wrangler version-lock owner and handles generic direct-CLI behavior. For real local deployments it additionally enforces the required Tier 1 affinity binding (`TIER1_AFFINITY`) and the D1-migrations-before-Worker-deployment execution order.

Never copy Wrangler version numbers into package scripts, installers, reconfiguration scripts, or new wrappers. All Cloudflare CLI calls go through `cloudflare-wrangler.mjs`.

## Configuration tools

- `config-cli.mjs` checks, validates, shows, and diffs operator configuration.
- `tier-cutover-plan.mjs` read-only generates the redacted three-tier-to-two-tier migration preflight report; use via `npm run config:cutover:plan -- --tier1 ... --tier2 ... --tier3 ... --credential-index ... --policies ... --model-catalog ...`. Reports preserve migration actions and model-mapping fingerprints, containing no upstream model names, credential values, or production approvals. See the [two-tier migration preflight](../docs/architecture/two-tier-cutover.md) for the concrete contract.
- `node-config-shards.mjs` owns node-configuration/Secret shard validation and planning primitives.
- `plan-node-configuration.mjs` exposes those primitives as a CLI.
- `github-deployment-config.mjs` bridges GitHub Variables/Secrets into production deployment payloads.

`wrangler.jsonc` is the version-controlled baseline configuration. Operator-specific Worker names, bindings, and local variables belong in the git-ignored `wrangler.user.jsonc`; bootstrap tools must never rewrite the versioned baseline.

## Validation tools

This repository uses a focused set of executable checks under `scripts/`, including syntax, deployment configuration, migrations, documentation, links, and secret scanning. Their tests live in the central test pack (`action-worker:tests/packs/ai-gateway/`).

`production-release-preflight.mjs --plan FILE` offline-chains the four-Worker topology, Wrangler release allowlist, and Operations three-phase/Cron contracts; it requires the topology manifest to live only in a protected directory, and passing checks neither authorize nor trigger production deployment.

## Operator probes

`health-check.*`, `models-check.*`, and `metrics-check.*` are deliberately lean platform-native Shell/PowerShell probes. They stay independent so credentials can be entered interactively, without cross-platform interactive dependencies or a large abstraction for three simple endpoints.

## Real gateway capability acceptance

`check-live-gateway-capabilities.mjs` sends real requests to the **already deployed** HTTPS Gateway, using no mock providers and performing no deployment or configuration changes. Cases include text models, optional Omni native vision, optional real failover, and explicit image generation. Text-only models receiving images must return 400 and never gain capability through visual delegation. Provide existing `AIG_ACCESS_KEY_MAX` / `AIG_ACCESS_KEY_AGENT` and similar keys in a controlled environment; the script never outputs keys or image data.

```bash
node scripts/check-live-gateway-capabilities.mjs --url https://<gateway-host> --chat-model Max --vision-model Omni
```

Recognition acceptance uses randomly colored red, blue, green, and yellow block images and verifies the model's stated color; inability to see the image, wrong answers, or non-color text all fail, never passing on non-empty replies alone. Tests never echo images or raw model replies.

Image-generation acceptance handles PNG, JPEG, WebP, and GIF (no longer PNG-only). Related response formats have the separate offline assertion script `check-live-gateway-assertions.mjs`, auto-run by central CI — but that is not real-provider acceptance. Real paid image requests are **off by default**. Only after confirming cost and permissions may `--run-image --image-model Image-Creator` be added (exactly one image generation); `--run-direct-image` adds one more explicit direct image call; `--run-auto-image` lets a text model choose `generate_image` and generates exactly once when the tool truly is chosen, treating unchosen tools as acceptance failures. Failover checks may use `--failover-model Code-Max --expect-dispatches 2`, but only inside test environments deploying controlled failure nodes, requiring real physical-dispatch counts in responses; without evidence the script errors rather than dressing single successes up as failover successes.

## Provider Discovery

`scripts/provider-discovery/` is a read-only advisory subsystem owning capability snapshots, normalization, diff comparison, runtime consistency checks, report generation, and SSRF protection. It never modifies runtime node configuration and never joins the AI request hot path.

## What does not belong here

- Worker runtime code → `src/`
- Executable tests/contracts/test-only helpers → `action-worker:tests/packs/ai-gateway/`
- Persisted configuration examples → `config/`
- D1 schema changes → `migrations/`
- Long-lived design and policy docs → `docs/`

Never add compatibility aliases (such as `setup-and-deploy.*`, `install.*`, `reconfigure.*`, `update.*`, or duplicate `deploy.*` wrappers) when a supported entry point already owns an operation.

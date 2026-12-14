# Provider Discovery

Provider Discovery is a read-only operations tool for tracking external protocol/surface evidence. It is not part of request routing and must never modify production node configuration.

## Boundary

```text
External provider evidence
        ↓
Discovery catalog
        ↓
Normalization / semantic-diff comparison
        ↓
Runtime-consistency report
        ↓
Human review
        ↓
(if justified) an explicit configuration change
```

The key rule is one-way flow: Discovery may report runtime configuration inconsistent with observed provider capabilities, but it never auto-disables nodes, rewrites models, modifies base URLs, or changes tiers.

## Wire-protocol contract

Discovery reads the same account-level Node Config as runtime: `id`, `provider`, `base_url`, `models`, and optional node `priority`. Protocol and routable surfaces are not account fields; they come from `src/providers/registry.ts` — the single provider wire-protocol contract shared by runtime and Discovery.

The current wire-protocol configuration:

- `anthropic` → Anthropic `messages`;
- `openai` → OpenAI `chat_completions` + `responses`;
- any other provider name → OpenAI-compatible `chat_completions`.

A valid Node Config must not add `protocol` or `surfaces` to override that contract.

## Catalog model

The catalog records provider observations for the OpenAI and Anthropic protocol families, including known base URLs and surfaces.

Support status is three-valued:

- `true` — current evidence indicates support;
- `false` — evidence indicates no support;
- `null` — unknown or unconfirmed.

Unknown does not equal unsupported.

Current catalog surfaces:

- OpenAI: `chat_completions`, `responses`;
- Anthropic: `messages`, plus `count_tokens` as discovery metadata.

`count_tokens` is discovery metadata only; the runtime node schema models Anthropic `messages` as the routable Anthropic surface.

## Evidence discipline

Discovery distinguishes configured, official, verified, and unknown evidence per the catalog schema. When a tool has only read documentation or safe metadata it must not claim generation-capability verification.

Live Model Discovery performs two bounded observations:

1. calling `GET /v1/models` with the configured node credentials;
2. surface probing with a deliberately invalid empty `POST {}` request.

A surface probe is not a valid generation request and must never contain prompts, user content, or real model load. Its only purpose is distinguishing "endpoint exists" from "endpoint unsupported" by status code.

## Runtime consistency

Runtime comparisons use redacted projections such as:

```text
id
provider
protocol
surfaces
base_url
```

Snapshots, reports, artifacts, logs, and diffs exclude credentials.

Warnings are advisory and sorted by severity. A base-URL difference is itself the diff and proves neither URL invalid.

## CLI

```bash
npm run discovery:check
npm run discovery:summary

node scripts/provider-discovery.mjs check-snapshot <catalog.json>
node scripts/provider-discovery.mjs summary <catalog.json>
node scripts/provider-discovery.mjs diff <before.json> <after.json> [--out FILE] [--json-out FILE]
node scripts/provider-discovery.mjs runtime-check <catalog.json> <runtime-view.json> [--json-out FILE]
node scripts/provider-discovery.mjs live --previous <previous-models.json> --out-dir <directory>
```

Without `--previous`, an empty snapshot serves as the first-run baseline. An explicitly supplied snapshot must be readable, valid JSON, and contain a `nodes` array; when missing or invalid the command fails and creates no output directory, avoiding misreporting a damaged baseline as all-new nodes.

Exit code `2` indicates high-priority runtime-consistency warnings; it is not a signal to auto-modify runtime configuration.

## Workflow

This repository's `.github/workflows/` holds only two thin dispatch entry points: `ci.yml` and `notify-action-worker.yml`. Neither runs Discovery, and the repository has **no** `model-discovery.yml`.

Scheduled external observation is driven by Action Worker's task-source scheduler:

- `.github/task-source.json` declares cron `15 4 * * *`, handing the `model-discovery` project to Action Worker scheduling;
- `projects/model-discovery/run.sh` is that task's source entry point. Without available node and credential shards it skips with a success exit; otherwise it calls `node scripts/provider-discovery.mjs live`, writes results to the task state directory, and prints a summary in the GitHub Step Summary;
- the task obtains credentials only via the `AIG_TIER{1,2,3}_CREDENTIALS_XX` shards declared in `projects/model-discovery/.secrets.allowed`, excluding `AIG_ACCESS_KEY_AGENT` and any control-plane credentials.

The CLI above can also be run manually when needed.

## From discovery to controlled rollback

Discovery evidence must pass configuration validation, human decision, and staging-effect verification before entering a release. Every step uses the same redacted snapshot and the complete source SHA; Discovery itself is read-only, and configuration changes still go through normal PRs.

1. **Discovery and validation.** Run `node scripts/provider-discovery.mjs live --previous <previous-models.json> --out-dir <new-directory>` in an authorized operations environment. Inspect `current-models.json`, `changes.md`, and `capabilities.json`; then validate catalog structure with `node scripts/provider-discovery.mjs check-snapshot <catalog.json>`. Auth probes send only invalid empty requests and submit no prompts or generation load.
2. **Runtime comparison and decision.** Run `node scripts/provider-discovery.mjs runtime-check <catalog.json> <runtime-view.json>` and `node scripts/provider-discovery.mjs diff <before.json> <after.json>`. P0/P1 warnings must first be confirmed by independent evidence; `null` still means unknown, and a base-URL difference alone does not prove misconfiguration. Reviewers record adopt/reject/keep-observing reasons and never switch routing automatically from the catalog.
3. **Explicit tuning.** Only after a human decision, modify providers, protocols, surfaces, or model mappings through the node plan in the configuration repository. Run `npm run config:check -- --tier1 <tier1.json> [--tier2 <tier2.json>] --secrets <secrets.json> [--models <models.json>] [--policies <policies.json>]` against the local controlled configuration files, then `npm run config:diff -- --old-tier1 <before-tier1.json> --new-tier1 <after-tier1.json> [--old-tier2 <before-tier2.json> --new-tier2 <after-tier2.json>] [--old-secrets <before-secrets.json> --new-secrets <after-secrets.json>]` and `npm run check:provider-profiles`, then submit a PR. The CLI prints only redacted node and credential-shard diffs, never Secret values; Discovery artifacts must never be synced directly into runtime configuration.
4. **Staging-effect verification.** After deploying to isolated staging, run `node scripts/benchmark-gateway.mjs --confirm-staging --url <staging-origin> --expected-sha <full-sha> --chat-model <model> --requests 100 --concurrency 4 --rounds 3 --report-file <new-report.json>` at its real build SHA. Load-test access keys are read only from the operator environment, never written to parameters, reports, or the repository. Compare request success rate, 429/5xx, TTFT, successful tokens/s, physical-dispatch amplification, usage coverage, and node scale under identical loads; Cloudflare CPU, memory, and server-side billing metrics unavailable from load-test reports stay unknown.
5. **Rollout and rollback.** Ramp up only through the existing controlled release entry point when CI, protocol/API regression, and staging comparison all pass. The production deployment script saves version identity before changes, verifies release SHA and health state, and performs targeted Cloudflare rollback only while the current deployment identity still matches. Stop ramping on worsened effects, identity drift, or health-check failure; never hide failures by re-running or hand-rewriting deployments.

Samples reproduce catalog validation, diffs, and runtime comparison in a credential-free environment; `live` and staging load tests are authorized operations, not prerequisites of merge CI or offline tests. Reports must be kept with release evidence but must contain no credentials, request bodies, or access keys.

If scheduled in-repository observation workflows are adopted later, they must satisfy:

- decoupling from required merge CI so third-party availability never blocks normal Pull Requests;
- receiving Node Config variables and node Secret shards only transiently in a controlled GitHub Actions environment during the run; credentials must never be written into Discovery snapshots, artifacts, reports, logs, or repository files.

Such a change must also modify `scripts/deployment-config-check.mjs`, whose `permanentWorkflows` list and `model-discovery.yml` assertion reject adding such workflows.

Central CI validates the Discovery implementation with offline tests. External observation is background operations evidence — neither a merge requirement nor a runtime dependency.

## Security

Discovery must never:

- persist or log API credentials, authorization headers, cookies, or user request data;
- synthesize provider URLs from untrusted provider names;
- use credential-carrying URLs;
- follow URLs or redirects that have not passed structural and DNS SSRF checks, unless `AIG_CAN_DISCOVER_PRIVATE_PROVIDERS` is explicitly enabled for trusted private providers;
- perform destructive operations or configuration-writing operations;
- become a runtime dependency of `src/request`, `src/scheduler`, `src/reliability`, `src/transport`, `src/protocol`, `src/conversion`, or `src/stream`.

The catalog is evidence for review, not an authority above running configuration.

# Quality Policy

Quality gates protect runtime behavior before deployment. The repository distinguishes the merge gate from the full production gate.

## CI model

This repository's `.github/workflows/ci.yml` runs only on pushes to `main` and on `workflow_dispatch`; it only dispatches the run to Action Worker (`fongap-labs/action-worker`). The actual central execution contract lives in `.github/scripts/central-ci.sh` and is invoked by Action Worker. The test suite is owned by Action Worker (`tests/packs/ai-gateway`) and runs against this repository's checkout.

### Merge gate

The merge gate runs against Pull Requests and pushes. The central execution contract runs, in order:

```bash
npm ci
npx --no-install biome check .
npx --no-install tsc --noEmit
npm run validate:merge
node "$CENTRAL_CI_AW_ROOT/tests/run-pack.mjs" ai-gateway "$TARGET_ROOT" all
npm run check:deploy
```

`npm run validate:merge` locally runs: syntax, deployment configuration, migration governance, security scanning (secret scanning), documentation checks, Markdown link checks, and TypeScript type checking (all via scripts in `package.json`). Biome checks and the unit/contract test suites run under the central contract. `npm run check:deploy` performs a Worker bundle dry-run.

### Production gate

The production gate runs `npm run validate:deploy` in non-PR central runs (for example, pushes to `main`). The central contract executes this step when `CENTRAL_CI_PR_NUMBER` is `0`.

In this repository, the `npm run validate:deploy` and `npm run validate:merge` scripts are identical. The additional unit, integration, stress, Codex, and Claude contract tests belong to the Action Worker test pack, not to the local `validate:deploy` script.

Automatic production deployment (`.github/deploy.json` with `automatic: true`) is allowed only when the CI run triggered by a push to `main` succeeds. The deployment entry point `scripts/deploy.sh` (referenced by `.github/deploy.json`) runs `npm run validate:deploy` and `npm run check:deploy` before touching production, and verifies the deployment identifier (commit SHA) via the public `/health/ready` endpoint after deploying.

## Behavior contracts

Any change touching a behavior must preserve or deliberately update the corresponding executable contract.

High-risk areas include:

- protocol and surface routing;
- Chat Completions ↔ Anthropic Messages fallback;
- translation-matrix behavior between OpenAI Responses and other protocol surfaces;
- the first-event commit point of streaming output;
- Tier 1 P2C, affinity, heat protection, RPM admission, and rate-limit recovery;
- Tier 2 selection and circuit-breaker state;
- logical attempt, dispatch, hedge, and failover budgets;
- access-group authorization and node credential binding;
- client model-spelling resolution (the known model catalog is the only existence source; context-length marker stripping and case folding resolve to configuration entries, and the fail-closed boundary must not be loosened);
- deployment order and rollback;
- D1 retention policy and the public model-status projection.

Do not rewrite a contract test merely because a new implementation disagrees with it. Judge first whether the expected behavior actually changed.

## Protocol quality

The built-in protocol fallback configuration is exactly:

```json
{
  "anthropic:messages": ["openai:chat_completions", "openai:responses"],
  "openai:chat_completions": ["anthropic:messages", "openai:responses"],
  "openai:responses": ["anthropic:messages", "openai:chat_completions"]
}
```

The three protocol surfaces convert pairwise (through the normalized IR matrix); there is no chained multi-hop path. Conversion fallback shares the attempt and wall-clock budget with the original request; hedge twin requests never cross protocols.

Conversion diagnostics must stay categorized and free of sensitive content. Request bodies, prompts, JSON Schemas, credentials, and client tool names must never enter diagnostic logs.

## Reliability quality

Tier 1 heat protection is a bounded shaping enhancement, not a second quota system.

- RPM headroom may softly adjust selection results before hard gates apply.
- Affinity may decay toward neutral under heat, but must never become an independent penalty term.
- When spare capacity is low, optional hedge twin requests may be suppressed.
- Primary-request eligibility is still governed by the existing hard concurrency/RPM/cooldown rules.
- Adaptive concurrency leases track isolate, provider, shared credential domain, node, and model scope inside the isolate only; every success, failure, cancellation, hedge, or retry ending must idempotently release acquired slots.
- Learned concurrency soft caps may shrink only under real rate limiting or sustained latency pressure, and grow back gradually after a recovery window; without observations, provider capacity is not inferred.
- Quota forecasts merge conservatively by shared credential domain; `unknown` stays `unknown`; under `near_limit` the capacity factor stays neutral, and explicit request/token exhaustion is still handled by the existing admission gates.
- Success rate is not a positive routing reward.
- Without a real global coordination mechanism, the implementation must not claim globally consistent provider quotas.

## Security gates

`npm run security:scan` must pass. Repository and review rules must prevent real credentials or private data from entering source code, examples, logs, or diagnostics.

At minimum:

- node configuration must reject credential fields;
- upstream credentials live only in per-tier Secrets;
- gateway client keys use the grouped access-key model;
- client `authorization` headers and cookies are never forwarded upstream;
- upstream defaults to HTTPS;
- `/health` and `/metrics` stay authenticated; `/health/ready` exposes only minimal release-readiness fields;
- sensitive request bodies must not be written to logs.

See [SECURITY.md](../../SECURITY.md).

## Documentation quality

Normative documentation is part of the contract. CI checks structure and links, but review must also verify factual agreement between docs and source code and workflows.

`README.md` is the canonical document; localized documentation must point back to it.

## Release identifier quality

Automation validates the **commit-SHA-based deployment identifier**, not the project release number. Before production verification passes, `/health/ready`'s `build` must match the deployed commit.

Project release numbering is human-owned and outside the automated quality gates. When a release needs naming, a human may create a Git tag or GitHub Release after verifying the target commit. CI must never generate, infer, increment, sync, or validate that number.

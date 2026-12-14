# Capability Center Migration Plan

## Current status (as of 2026-11-10)

The source boundaries, unified release preflight, configuration-migration dry-runs, runtime mock contracts, and rollback order for the four compute Workers (Gateway, Inference, Perception, Generation) and standalone Operations have repository implementations and offline acceptance records. `scripts/production-cutover-evidence.mjs` cross-verifies the online inventory against the offline three-phase release plan by read-only metadata (even a pass does not constitute production release authorization). This task has not accessed or modified Cloudflare production resources; Worker existence, health, Secret ownership, Service Bindings, D1/KV, global Cron propagation, real request metrics, and rollback drills remain unverified. Production cutover needs separate authorization, and `.github/deploy.json` must keep `automatic:false`. Perception source scope is in [Issue #350](perception-center-deployment.md); original migration acceptance evidence is in [Issue #310](https://github.com/fongap-labs/ai-gateway/issues/310).

## Deployment constraints

This phase uses only the existing Cloudflare environment. Keep the production main gateway's public domain and Action Worker's controlled deployment; create no Oracle hosts, VPCs, databases, or cost commitments. The existing `legacy/v0.1.5` branch serves code rollback and does not equal a verified production image or configuration backup.

Cloudflare Service Binding is only the **current transport adapter**; business execution interfaces remain standard HTTP and streams. Capability centers are maintained in this same repository first to reuse protocol code and unified review; they may be packaged and deployed separately.

## Original migration phase plan

The table below preserves the original phased plan for understanding dependency order; it is not the current source todo list and does not mean production phases have executed. Current completions and blocking production evidence follow Issue #310.

| Phase | Original planned work | Acceptance |
| --- | --- | --- |
| One: baseline | Pin the current main-branch SHA, record Worker CPU/memory/failure rate/TTFT, freeze the legacy version; define the service contract, failure classification, and private-credential boundary | No production change; central CI passes |
| Two: inference center | Extract providers, protocol conversion, and response-stream handling; package a standalone Worker executing single attempts through a private binding | Chat / Responses / Messages, static credentials, and bidirectional conversion contracts pass; no auth/data leakage |
| Three: lightweight entry | Gateway does only authentication, model/node selection, quota admission, and pre-commit recovery; reduce JSON copying, whole-SSE-stream scanning, and synchronous D1 writes | One request's attempts and deadline never expand; no fallback after first valid output |
| Four: perception and generation | Move heavy image-understanding adapters to the perception center, image generation and future video tasks to the generation center; design synchronous and asynchronous boundaries separately | AGENT-dedicated image permissions preserved; accepted generation tasks never blind-retry; missing interfaces refused explicitly |
| Five: convergence | Delete legacy entry implementations and unreferenced conversion, cache, OAuth, and statistics code; revise README, operations configuration, and the central test pack | The main Worker no longer references migrated-out implementations; all Action Worker gates and deployment verification pass |
| Six: portability verification | Without connecting Oracle, substitute standard HTTP mocks for Service Bindings to complete the same center contract tests | Switch the internal transport adapter without changing client APIs, model authorization, or failure semantics |

Complete phases two and three before splitting perception/generation; do not introduce empty-shell services merely to launch three centers at once. Every capability must be backed by a real consumption path, contract tests, and operations evidence.

## Controlled Operations independent-scheduling cutover

The current `src/index.ts` still composes Gateway `fetch` with Operations `scheduled`, and the existing `wrangler.jsonc` keeps the `0 3 * * *` Cron on the Gateway Worker; **never modify only the entry point without deploying the new scheduled-maintenance unit**, or statistics maintenance may stall.

The preparatory source `operations/standalone.ts` provides a standalone entry point containing only `scheduled`, with no public `fetch` route, requiring the controlled D1 `TOKEN_STATS_DB` binding. The preparatory `wrangler.operations.jsonc` uses `crons: []` to explicitly disable independent Cron; `npm run check:operations-cutover` verifies "legacy Cron still present, new Cron must stay disabled, missing D1 fails closed, no public paths". These changes **cannot prove production Operations is deployed**.

The production cutover must separately complete these atomicized acceptance steps:

Provide a deployment-free offline planner: with the Gateway Wrangler JSON generated by the existing controlled deployment preflight (containing the sole existing `TOKEN_STATS_DB` D1 binding) and the repository's `wrangler.operations.jsonc` ready, generate six strictly-permissioned private Wrangler configurations with:

```bash
node scripts/operations-cutover-config.mjs \
  --gateway ./private-gateway-generated.json \
  --operations ./wrangler.operations.jsonc \
  --outdir ./private-operations-cutover
```

The `prepare` phase keeps the Gateway Cron and deploys Cron-disabled Operations; `detach` disables the Gateway Cron; only `activate` enables the independent Operations Cron. Every phase forbids dual Crons and uses the same database ID; the tool writes only local `0600` configuration files, **deploys nothing, modifies no Cloudflare state, reads no provider Secrets, and approves no change**. Output involves runtime metadata and must be stored in a protected directory, never committed to GitHub. Actual execution order, environment keys, latency, and rollback still need separate approval.

1. Deploy the new Operations Worker in a controlled, isolated environment with a `TOKEN_STATS_DB` binding to the **same D1 database** as the current Gateway; check the actual D1 schema, retention policy, budget, and per-maintenance-run logs. Never configure Operations with any provider token or the gateway's public domain.
2. In the controlled change window, verify the previous Gateway Cron has terminated with no maintenance transaction running; prepare a rollback record containing Gateway/Operations versions, Cron, and D1 bindings.
3. First verify one controlled maintenance run and read-only results of standalone Operations; then revoke the Gateway Cron and enable the new Worker's `0 3 * * *`, checking **at most one valid maintenance trigger** around every change step to avoid duplicate retention deletion or missed maintenance.
4. Verify two consecutive statistics-aggregation rounds match legacy metrics with no lost ingestion and no duplicate maintenance; on failure stop the plan and roll back wholesale to the recorded **code+Cron+D1** combination.

Without the above evidence, never mark Operations as independently deployed, and never delete the Gateway's legacy `scheduled` compatibility composition. Enabling any Cron in `wrangler.operations.jsonc` requires separate deployment authorization and central CI; the current PR operates no Cloudflare/D1/Cron.

## Deployment order

```text
Freeze the legacy version / establish a metrics baseline
→ Action Worker central contract tests
→ deploy the new private centers (no public exposure)
→ verify the centers' single executions and credential access
→ deploy the lightweight entry point to a controlled test target
→ small-traffic gray rollout; inspect usage and SSE
→ central gates, main provenance proof, formal cutover
→ delete legacy execution paths with no remaining callers
```

Every release deploys the callee before the caller. Never point production traffic at a private service that is not yet ready. Rollback must restore a center+configuration combination **compatible** with the legacy entry point — never roll back only the gateway binary while leaving incompatible internal contracts behind.

## Quality gates

- Security: unauthorized keys and models never trigger center calls; forged client internal headers are all stripped; centers stay non-public; production secrets live only in approved Secrets.
- Protocol: native and fallback Chat, Responses, and Messages structures, tool calls, reasoning, and stream-completion signals match existing contracts; unsupported semantics are refused explicitly.
- Stability: 429, 401/403, 404, 503, connection drops, first-event timeouts, empty upstream streams, expired center credentials, and unavailable centers all have separated failure classifications, and budgets never reset across requests.
- Usage: real physical upstream consumption and successful delivery are counted separately; pre-commit failures, hedge cancellations, and broken streams never falsely report success; D1 faults never change authenticated request semantics.
- Isolation: inference-center failures never trigger futile perception or generation retries; unconfigured centers fail explicitly and never auto-direct-connect to providers bypassing centers and authentication.
- Deployment: keep least privilege, CI Evidence, PR Governance, Main Write Guard, and Action Worker source trustworthiness; any missing secret fails directly.
- Performance: compare Worker CPU p50/p95/p99, error 1102, memory pressure, TTFT p95, success rate, upstream attempts per successful request, and cost against a production-observable baseline; never claim a percentage reduction without measured data.

## Rollback

The rollback target must be an immutable SHA + configuration snapshot that passed release preflight, is single-source across the four Workers, and is mutually compatible. First freeze production traffic switching and later releases, and record all four Workers' current and target SHAs, health state, Service Bindings, D1 identity, Secret **names**, and Cron ownership; never record Secret values. When compatibility between the target version and this configuration set cannot be proven, stop the rollback and keep traffic isolated — never guess version combinations.

Execution order:

1. Stop ramping and isolate Gateway traffic; forbid new releases and configuration changes. First confirm current Gateway/Operations ownership with the read-only Cron inventory. If Operations holds a Cron, revoke it via the separately approved `deactivate --plan`; verify read-back on both ends. On read-back failure, unknown schedules, or dual Crons, stop subsequent recovery immediately, keep maintenance triggers closed, and handle manually.
2. While Gateway traffic is still isolated and both ends' Crons are closed, restore the Inference Center, Generation Center, and Operations Worker to the recorded compatible target. All three must use the same target SHA; Operations keeps its Cron closed and keeps binding the original shared `TOKEN_STATS_DB`. Keep each private center's own provider-Secret ownership; never copy credentials back into the Gateway. D1 data and schema are neither rolled back nor cleared.
3. Verify each of the three private Workers' live `health.build`, internal health, Service Binding reachability, D1 binding identity, and Secret-name ownership. Any mismatch keeps Gateway traffic isolated and stops the switch.
4. Restore the Gateway at the same SHA and configuration snapshot as these private Workers; confirm both private Service Bindings, Tier 1 KV, quota policy, and model mappings all match that snapshot, and the Gateway holds no provider credentials. Restore Gateway traffic only after health and mock/controlled probes pass.
5. Restore Cron last, strictly with the unique owner from the rollback record. When Operations owns it, first GET-confirm the Gateway Cron empty, then activate Operations via the independently approved `activate --plan`; when the Gateway owns it, deploy its approved configuration carrying the sole Cron and GET-confirm the Operations Cron empty. At most one Cron owner at any moment. Then observe at least two scheduled periods, separately retaining Cloudflare actual run logs, D1 aggregation results, and no-duplicate-maintenance evidence. Cron API configuration read-back does not mean global scheduling propagation is complete.

Stop conditions include: Worker SHA/health-check mismatch, failed Service Bindings or private access, changed D1 identity, any provider Secret appearing in the Gateway, ambiguous Cron read-back or duplicate execution, missing independent scheduling run evidence, aggregation failures, retention-misdeletion risk, or inconsistency with the pre-rollback baseline. On any of these, keep traffic isolated; keep Cron closed unless a unique, already-running owner can be confirmed; repair and re-complete the whole acceptance suite before continuing.

The summary below is a decision aid for the moment of failure; it must execute together with the complete order above and the approved rollback record:

```text
Check core success rate / CPU 1102 / first-event and quota anomalies
→ stop ramping immediately
→ stop Gateway traffic and confirm single Cron ownership; close the Operations Cron first if needed
→ during traffic isolation, restore the three private Workers to the verified compatible SHA and configuration
→ restore the same-SHA Gateway; restore traffic only after checks pass
→ finally restore the unique Cron owner and observe two real scheduling periods
```

Never auto-create project version numbers or trigger releases without approval; rollback's trusted source is an immutable SHA that passed central gates. D1 migration is not transactional rollback; on schema incompatibility, plan a forward fix separately and never delete production data to match a Worker rollback.

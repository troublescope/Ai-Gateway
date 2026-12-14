# Cloudflare Read-Only Resource Inventory

`scripts/cloudflare-live-inventory.mjs` provides the online read-only inventory of the five Workers for AG #310/#350. It reports only whether resources exist, configuration names/types, binding relationships, Cron, and public-exposure counts; a passing report means only that API metadata matches the known contract, not that configuration migration, runtime state, global Cron propagation, or the production cutover is accepted.

## Permissions and execution

Use an API token with read-only permission scoped to the target account/zones, and set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` in a protected local terminal. Per Cloudflare's current API-permission documentation, a full inventory needs **Workers Scripts Read**, **Zone Read**, and **Workers Routes Read**; Workers Metadata Read-Only alone cannot read Worker Domains. The script uses fixed HTTPS `GET` only, never calls Secret endpoints, and prints no Cloudflare error body on failure.

```bash
node scripts/cloudflare-live-inventory.mjs
node scripts/cloudflare-live-inventory.mjs --out ./private/cloudflare-inventory.json
```

The report file is written with exclusive-create mode and never overwrites existing files. It contains Secret **names**, Worker names, and resource counts; keep it in a protected workspace and never submit it as a public PR attachment. The script never requests the Secrets list or any single-Secret endpoint: the Cloudflare Secrets list response contains Secret values. Secret names are collected only from Secret-binding metadata in Worker settings; the report keeps name/type only, never binding values or output.

## Coverage

- The Worker Scripts list confirms whether the five target Workers exist; for each existing Worker it queries the latest valid deployment, Settings, Schedules, and Subdomain.
- The Worker Scripts list itself uses no pagination parameters; if the response indicates more results than returned items, the script fails closed. Zones are filtered by account and fetched completely with official pagination parameters, then Worker Routes are read zone by zone; Zones must return a stable `total_pages` and `total_count`, and any mismatch between received total and metadata (or missing metadata) fails closed. Routes are single-page responses, avoiding dependence on the optional routes field of the Scripts list; Worker Scripts, Routes, and Domains likewise fail closed when a single-page total disagrees with received results. Worker Domains uses the officially supported `service` filter per Worker; that endpoint is a single-page list in the official SDK, so no undocumented `page/per_page` parameters are sent, and a multi-page `result_info` fails closed. Deployments requests only the first page's single record to confirm the officially-defined latest active deployment.
- Settings checks Inference/Perception/Generation Service Bindings, Tier 1 KV, `TOKEN_STATS_DB`, legacy Tier 3/OAuth/membership-subscription binding names, and Gateway/Operations upstream credential shard names; it extracts only the non-Secret 40-character Git commit identifier named `AIG_BUILD_SHA`, requiring all five Workers to declare it consistently; raw D1/KV resource IDs are used only in memory for consistency comparison and never enter the report. Duplicate binding names, key-material fields on Secret bindings, or response-count mismatches refuse report generation.
- Worker Routes are read zone by zone, and Custom Domains, workers.dev, and Preview URLs merge into public-exposure counts; the Gateway needs at least one public entry route. Any public route, enabled domain, workers.dev, or Preview URL on private Inference, Perception, Generation, or Operations blocks the report.
- Gateway and Operations D1 must each have exactly one valid `TOKEN_STATS_DB` with identical IDs. Tier 1 KV must have exactly one `TIER1_AFFINITY` binding with a valid identity.
- The Gateway must uniquely bind `ai-inference-center`, `ai-perception-center`, and `ai-generation-center` respectively. Cron phase is identified by holder and count: Gateway exactly one Cron (`prepare`), no Cron on either side (`detach`), Operations exactly one Cron (`activate`); dual Cron, multiple Crons, and center Crons all block. Cron expressions are reported verbatim as runtime configuration and never compared against hardcoded expressions.

## Cross-verifying live metadata against the offline three-phase plan

First generate the live inventory in a protected terminal, then run the offline release preflight from the same plan's three Wrangler topology snapshots. Keep both reports only in a private directory outside Git tracking; never upload them to public PRs, Issues, or CI Artifacts:

```bash
node scripts/cloudflare-live-inventory.mjs --out ./private/cloudflare-inventory.json
node scripts/production-release-preflight.mjs --plan ./private/three-phase-plan.json > ./private/release-preflight.json
node scripts/production-cutover-evidence.mjs \
  --inventory ./private/cloudflare-inventory.json \
  --preflight ./private/release-preflight.json \
  --phase prepare
```

The last command only compares reports and never accesses Cloudflare. It requires: all five Workers deployed with valid active-traffic weights, no public entry points on private Workers, correct Gateway Service Bindings, existing KV and shared D1, disappearance of Tier/OAuth legacy bindings, and live Cron ownership exactly matching the `prepare` / `detach` / `activate` phase. It also requires the complete offline three-phase plan, immutable source SHA, and unverified-items list. The offline test `npm run check:production-cutover-evidence` uses mock reports and never connects to production.

Successful output means only that **the metadata enters the protected runtime-verification stage**; it is always `production_deployment_authorized:false`. It does not verify that reports came from real Cloudflare, that provider Secrets work, the five Workers' actual build SHAs, TTFT/429/503, global Cron propagation, or rollback drills; those require independent production observation and approval flows and can never be obtained by editing JSON status fields.

## Protected-workflow error classification

In Action Worker `ai-gateway-ops`'s manual `runtime-inventory` task, the first two `check-*` items are mock-contract tests that never access real Cloudflare. Real requests are issued by `cloudflare-live-inventory.mjs`; on API refusal the log shows only `stage` (fixed interface category), `code` (fixed error code), and `http` status — never tokens, account IDs, URLs, Worker resource IDs, or raw Cloudflare error responses.

- `code=INVALID_CREDENTIAL_METADATA`: the supplied account ID or token shape is invalid; check the `ai-gateway-ops` environment-variable/Secret bindings (names and presence only).
- `http=401` / `AUTHENTICATION_FAILED`: check token validity, account ownership, and authorization; never echo the token into logs.
- `http=403` / `READ_PERMISSION_DENIED`: verify Cloudflare permissions by `stage`; `worker-*` needs Workers Scripts Read or an equivalent read-only permission the API supports, `account-zones` needs Zone Read, `zone-routes` needs Workers Routes Read. The token must cover the target account and relevant zones.
- `http=404` / `RESOURCE_ENDPOINT_NOT_FOUND`: verify account, Worker metadata scope, or Cloudflare API version; do not change Workers directly.
- `http=429` / `CLOUDFLARE_RATE_LIMITED`: the read request hit rate limiting; assess request quota before retrying.
- `NETWORK_OR_TIMEOUT`, `API_RESPONSE_REJECTED`, `INVALID_API_JSON`: network, interface-response, or structural anomalies; first verify Cloudflare API status and interface contracts.
- `METADATA_CONTRACT_FAILED`: the request may have succeeded but returned data violates completeness or security contracts; re-check only in a protected environment, never relax validation.

These errors only locate read failures. Fixing API-token authorization never auto-permits production deployment; release remains bound by `automatic:false`, three-phase preflight, and actual runtime acceptance.

## Interpreting results

Exit code `0` means the live **metadata** contract found no blockers; exit code `2` means inventory failure or blockers exist. The JSON lists each Worker's deployment existence, active-deployment version count, binding names/types, Secret names, Cron, whether D1/KV identities are valid, and route-exposure counts.

The report marks `declared_build_sha_consistent` and permits cross-verifying each Worker's `declared_build_sha` against the three-phase plan's `source_sha` inside the protected workspace. That field is only a Git commit identifier declared in deployment configuration; it **cannot prove the actually-running Worker bytes match the source exactly** — deployment versions and runtime `/health` build identifiers still require independent verification. Apart from that fixed field, no `plain_text` variable value enters the report.

The report always sets `production_cutover_approved: false`. The following still need independent evidence: Secret values and provider-credential validity, OAuth markers and migration conflicts in node JSON, a single-source Git SHA across the five Workers, real health and request metrics, global Cron propagation, and rollback drills. A Cron configuration API read-back is not scheduling propagated globally. Runtime observation windows, independent run evidence, and stop conditions must be confirmed separately in the production-cutover operations manual.

The offline mock contract runs under `npm run check:cloudflare-inventory`; it never connects to Cloudflare and does not verify real account state.

Interface contracts follow the official Cloudflare documentation: [Scripts list](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/methods/list/), [Script Settings](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/script_and_version_settings/methods/get/), [Deployments](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/deployments/methods/list/), [Schedules](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/schedules/), [Subdomain](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/subdomain/methods/get/), [Zones](https://developers.cloudflare.com/api/resources/zones/methods/list/), [Worker Routes](https://developers.cloudflare.com/api/resources/workers/subresources/routes/methods/list/), [Worker Domains](https://developers.cloudflare.com/api/resources/workers/subresources/domains/methods/list/), and [Secrets list response](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/secrets/methods/list/).

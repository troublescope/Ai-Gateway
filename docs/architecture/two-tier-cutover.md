# Two Tiers: Production Cutover Preparation and Acceptance

This page corresponds to [AG #310](https://github.com/fongap-labs/ai-gateway/issues/310). **The source phase is complete**: the two-tier runtime [#312](https://github.com/fongap-labs/ai-gateway/pull/312) merged to `main` on 2026-11-09 (`56adb64e16c3f436094280975d62af7e3ce9fbe0`); the controlled central test pack is pinned at Action Worker `f0501774a1049fa75088b161fd895a7930fba4c3`. This does not mean production configuration or deployment has been cut over.

**Never use "source merged" as the production release criterion.** While AG #310's production cutover is unaccepted, this repository's `.github/deploy.json` temporarily sets `automatic` to `false` to prevent automatic production-deployment dispatch after a source merge. A 2026-11-09 check found [Action Worker deployment request #42612960426](https://github.com/fongap-labs/action-worker/actions/runs/42612960426) triggered by that main-branch commit: its `Execute source-script deploy` was first `waiting`, then failed at `Resolve deploy Secret plan` (missing source configuration `CLOUDFLARE_ACCOUNT_ID_SECONDARY` for `CLOUDFLARE_ACCOUNT_ID`), and **never entered `scripts/deploy.sh` or any Cloudflare release step**. Do not retry a production deployment merely by fixing that environment variable; **no new production deployment request may be executed until every gate below passes and independent approval is granted**. This page and the tools below never call Cloudflare or modify production.

## Goals and data boundaries

| Former capacity | New capacity | Migration action |
| --- | --- | --- |
| Tier 1 free static Key | Tier 1 | Keep nodes, routing, and free-quota/429 recovery |
| Legacy Tier 2 static Key/Token | Tier 2 | Keep still-legitimately-authorized static nodes |
| Legacy Tier 2 membership OAuth | None | Retire from execution configuration; do not restore authorize/refresh/subscription adapters |
| Legacy Tier 3 static paid Token | Tier 2 | Migrate nodes and their private Secret shards explicitly |

Legacy `AIG_TIER3_*`, `AIG_OAUTH_*`, `AIG_IS_SUBSCRIPTION_ENABLED`, and `AIG_TOKEN_ENCRYPTION_KEY` are **fail-closed** legacy bindings in the new runtime; no implicit compatibility layer may keep them alive. Current nodes and credential shards accept only `AIG_TIER{1,2}_NODES_01..10` and the private centers' `AIG_TIER{1,2}_CREDENTIALS_01..10`.

Legacy D1 migration history must be preserved, and legacy OAuth token data must never be cleared or any Cloudflare Secret deleted without independent authorization. **The public gateway stores only credential-free node metadata; real provider tokens are held only by controlled private execution centers.** Whether the same cloud token is reused across nodes cannot be confirmed from an ID-only inventory.

## Gate 1: historical-configuration read-only preflight

In a controlled environment, export the *legacy* Tier 1/2/3 node JSON arrays, the legacy `AIG_MODELS_CONFIG` model catalog, the legacy `AIG_POLICIES_CONFIG` object (explicitly provide `{}` when absent), and **node-ID indexes** for the three legacy credential shards. Also explicitly provide `{}` when the model catalog is unconfigured. Never export or paste Secret values, OAuth tokens, client keys, or upstream authorization headers.

Credential-index example (placeholder IDs only):

```json
{
  "tier1": ["free-01"],
  "tier2": ["static-02"],
  "tier3": ["paid-03"]
}
```

```bash
npm run config:cutover:plan -- \
  --tier1 ./old-tier1.json \
  --tier2 ./old-tier2.json \
  --tier3 ./old-tier3.json \
  --credential-index ./credential-ids.json \
  --policies ./old-policies.json \
  --model-catalog ./old-model-catalog.json
```

`scripts/tier-cutover-plan.mjs` runs read-only and produces an explicit `preflight_passed` verdict plus redacted `node_moves`, membership-node retirement records, model-mapping SHA-256 fingerprints, model-catalog/policy digests, `policy_reviews`, and `blockers`. Fingerprints prove the mapping inputs were inventoried without writing real upstream model names or credential values into the report. Exit code 2 means blockers exist; even with `preflight_passed=true`, this only means configuration structure, the model catalog, node-to-credential-shard ID ownership, and policy format may proceed to human review — **it is not deployment approval**. Resolve each item: duplicate/empty IDs, missing static credentials, membership-node retirement, cross-tier/duplicate credential references, logical-model case conflicts, dangling model-to-policy references, and `tier_attempts.tier2/tier3` plus `hedge.tiers` budget conflicts; never auto-sum legacy budgets. Whether one cloud Secret value is referenced by multiple nodes cannot be inferred from the node-ID index, and the report marks it unverified explicitly.

Re-check the two-tier mapping, Tier1→Tier2 quota fallback, and legacy-configuration fail-closed behavior with `npm run check:cutover-plan` and `npm run check:two-tier-runtime`; then run `npm run check:private-center-release`, `npm run check:wrangler-deploy-guards`, `npm run check:operations-cutover`, and `npm run check:cloudflare-inventory` to verify private Service Bindings, Gateway provider-Secret isolation, Tier1 KV, the shared Gateway/Operations D1, and the Cron contract. These are offline/mock contracts and do not prove real Cloudflare resources or runtime state. Never attach inventories, real upstream URLs, or production node metadata to public issues/PRs.

## Gate 2: target production-resource verification

Before deployment, also run `node scripts/check-private-center-release.mjs PRIVATE_MANIFEST.json` in a protected operator workspace for **five-Worker offline-topology acceptance**. Input is the prepared `gateway`, `inference`, `perception`, `generation`, and `operations` Wrangler configuration objects, plus `source_sha`, `stage` (`prepare` / `detach` / `activate`), `approved_for_production: false`, and per-Worker **Secret-name arrays**; Secret values are forbidden. It verifies the identical immutable SHA across the four compute Workers, the three private-center Service Bindings, that the public gateway holds no provider tokens, the exposure surface of all five Workers, the unified D1, and single Cron ownership through the whole handoff; passing does not permit a production release.

This check reads only local files and never accesses Cloudflare. Incomplete configuration **fails closed** with no guessed defaults; formal operations must separately verify live Workers and real resources. Related negative contracts run under `npm run check:private-center-release` in merge and deployment verification.

For the read-only inventory method, permission requirements, redacted fields, and unverified boundaries of the five Workers' live resources, see the [Cloudflare read-only resource inventory](../operations/cloudflare-read-only-inventory.md). A passing inventory report does not prove Secret contents, runtime health, global Cron propagation, or an accepted production cutover.

In a **read-only, authorized** operator channel, verify the following and record each result as pass/blocked/unknown in the private change ticket; this chat and public GitHub PRs accept no production credential values:

1. **Deployment control**: re-confirm whether [automatic deployment request #42612960426](https://github.com/fongap-labs/action-worker/actions/runs/42612960426) and every deployment of the same commit are still waiting, already failed, or already executed; do not approve the `production` Environment without launch approval. When needed, an authorized maintainer sets `AIG_IS_DEPLOY_ENABLED=false` or applies existing environment-protection rules, recorded and confirmed separately.
2. **Complete legacy inventory**: verify all three legacy tiers' nodes, model allowlists, priorities, quotas, credential IDs, and whether real upstream authorizations remain valid. Legacy Tier 2 OAuth nodes retire explicitly; after merging legacy Tier 2 static tokens and legacy Tier 3 static tokens into the target, node-ID conflicts must not appear.
3. **Private execution centers**: confirm Inference's and Generation's Worker names, non-public state, Service Bindings, internal auth keys, provider Secret **names and sources**, and the actual binding of the new Tier 2 shards. Never approve a release after migrating only the public gateway's node list.
4. **Identity and state resources**: confirm access-group Secret names, health-check keys, and KV, D1, and analytics resource IDs; back up the actually-running Worker versions, current non-sensitive configuration, the Service Binding inventory, and rollback-needed compatibility Secret **names**. Real values are backed up only in protected secret-management channels.
5. **Cache isolation**: if edge cache stays enabled, separately prepare a `AIG_EDGE_CACHE_HMAC_KEY` Cloudflare Secret of at least 32 characters and verify it lives only in Secret storage, never in GitHub Variables or public gateway responses; when missing, the cache must close safely with ordinary inference unaffected. Never reuse the legacy membership encryption key.
6. **Policies and quotas**: confirm both tiers' retry caps, hedging, routing fallback, rate limits, and paid budget; the new Tier 2 is the last fallback and must never silently produce a third tier. Verify the new target configuration strictly rejects every legacy `TIER3`/membership binding.
7. **Rollback set**: you must hold order-compatible Gateway, Inference, and Generation versions with their variable/Secret/Service Binding combinations. Rolling back Worker code does not automatically restore deleted Secrets or D1 data; stop the cutover when no verified rollback combination exists.

**Any item unknown or blocked means the deployment cannot be treated as gate-passed.** GitHub source or a Secret-name inventory alone cannot prove production token values are correct, centers executable, or budgets sufficient.

## Gate 3: phased controlled acceptance

1. Prepare the new Tier 2 static-token shards and old/new policy correspondence tables in an isolated verification environment; verify identity, model mapping, Chat/Responses/images, small calls, 429, timeouts, rate limits, and Secret isolation against the private centers first, then the gateway.
2. Record the stable version and the deployment/rollback executors in advance. Coordinate business traffic, both centers' deployment order, and compatible gateway versions inside the change window; never cross-connect components with incompatible old/new Tier structures.
3. An explicitly authorized maintainer separately approves the production release. Before release, re-check queued automatic-deployment jobs, verify SHA and resource inventory; prefer the central controlled path and the existing CI Evidence / Main Write Guard / GitHub Environment gates.
4. After release, verify `/health`'s exact build SHA, all authorization groups, Tier 1→Tier 2 routing, paid-cost ceiling, response compatibility, streaming output, and isolation metrics. On metric anomalies, stop the traffic ramp immediately and roll back to the **verified version+configuration combination**.
5. Final cleanup of historical variables, legacy OAuth Secrets, and legacy D1 data requires a separate controlled change; remove items one by one only after proving backups and rollback no longer depend on them. Never auto-clean merely because deployment succeeded.

## Independent-approval boundary

`main` source, the existence or absence of an automatic-deployment request, a passing read-only preflight, and central CI success are **none of them production-cutover authorization**. This preparation may only edit docs or add side-effect-free offline verification tools; it must never automatically write/delete Cloudflare Secrets, operate on D1 data, switch Service Bindings, approve GitHub Environments, deploy manually, or approve a waiting automatic deployment.

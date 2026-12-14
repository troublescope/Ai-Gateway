# D1 Migrations

This directory owns the ordered schema changes for ai-gateway token-usage observability.

## Production execution order

When `AIG_USAGE_D1_ID` is configured, the production deployment path applies D1 migrations **before** publishing the new Worker:

```text
Preflight + runtime configuration validation
        ↓
D1 migrations
        ↓
Atomic Worker deployment
        ↓
Remote verification
        ↓
Success / Worker rollback on post-deployment failure
```

A migration failure blocks Worker deployment. Without D1 configured, the migration step is skipped.

Worker rollback **never** undoes applied D1 migrations. New migrations must therefore stay compatible with legacy Workers that rollback may restore.

See [deployment](../docs/operations/deployment.md) for the full production execution order.

## Governance

`npm run migrations:check` enforces the executable migration contract:

1. SQL migration files use `NNN_slug.sql` names, with unique consecutive numeric prefixes.
2. Executed SQL files are immutable in their executed SQL content. Schema fixes arrive as new migrations rather than edits, deletions, or renames of existing ones. Comment-only changes (copyright headers, explanatory text) are allowed because they change no executed SQL and create no online-schema drift.
3. Where applicable, `CREATE TABLE` / `CREATE INDEX` statements use `IF NOT EXISTS`, keeping safe re-application possible.
4. Destructive operations are blocked by default because they may break rollback compatibility.
5. Destructive migrations pass only through the explicit allowlist in `scripts/migrations-check.mjs`, after backwards compatibility is confirmed.

`0007_drop_redundant_usage_indexes.sql` is currently the sole allowlist-approved cleanup migration: it drops redundant indexes without changing the schema legacy Workers expect.

Every new migration should stay focused and forwards-compatible. Never rely on Worker rollback to restore database schema.

## Current schema history

| Migration | Change |
| --- | --- |
| `0001_token_usage_hourly.sql` | Adds global hourly token-usage aggregation |
| `0002_token_usage_model_hourly.sql` | Adds per-model hourly aggregation for model status and the dashboard |
| `0003_token_usage_ttft_histogram.sql` | Adds bucketed TTFT histogram storage |
| `0004_token_usage_totals.sql` | Adds cumulative token-usage totals |
| `0005_token_usage_daily.sql` | Adds UTC+8 daily aggregation for activity heatmaps |
| `0006_token_usage_weekly.sql` | Adds UTC+8 weekly aggregation for rolling activity views |
| `0007_drop_redundant_usage_indexes.sql` | Drops redundant indexes already covered by primary-key indexes |
| `0008_token_usage_cache_tokens.sql` | Adds Anthropic prompt-cache creation/read token split columns to usage tables |
| `0009_upstream_attempt_usage.sql` | Adds physical upstream attempt usage beyond delivered-response statistics; historical values initialize from known delivered usage as a floor |
| `0010_cache_observation.sql` | Adds protocol-independent upstream effective input and explicit cache-observation counters; historical cache-observation coverage is deliberately not rebuilt |
| `0011_subscription_tokens.sql` | Adds Tier 2 subscription OAuth credential storage (`subscription_tokens`, AES-GCM encrypted) and one-time PKCE flow state (`oauth_flow_states`) |
| `0012_subscription_account_cas.sql` | Adds the subscription `account_id` identity column and `refresh_version` compare-and-swap protection for refresh-token rotation |
| `0013_subscription_discovered_models.sql` | Adds the `discovered_models` diagnostic column for adapter-owned model discovery at connect time |

The SQL files themselves are the authoritative schema-change source; this table is only an index.

## Validation

Run:

```bash
npm run migrations:check
```

This governance check is covered by `action-worker:tests/packs/ai-gateway/deployment-governance-test.mjs` and is included in both merge validation and deployment validation.

Unless the deployment mechanism genuinely changes, never add a separate migration executor or parallel schema history.

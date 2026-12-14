# Product Policy

This document defines ai-gateway's long-lived product and architecture rules. The runtime implementation may evolve, but changes must always stay within these boundaries unless this policy is explicitly revised first.

## Product scope

ai-gateway is a private AI API gateway for a household, an individual operator, or a small trusted team.

It is not a public SaaS gateway, enterprise API management platform, resale platform, billing system, or general multi-tenant control plane. Features whose main purpose is serving those product forms are out of scope.

The product must stay easy to deploy, easy to understand, and easy to operate. Prefer a small number of explicit concepts over general frameworks, extension layers, compatibility shims, or speculative abstractions.

## Two-tier capacity

### Free capacity · Tier 1

Tier 1 is the long-term primary runtime tier, carrying free or effectively free API Key / Token capacity from multiple providers/accounts.

Its primary goal is continuous availability. Under uneven quotas, rate limits, latency fluctuation, and provider failures, Tier 1 must remain stable, efficient, secure, and sustainably usable.

Tier 1's engineering priorities:

- resilience across many keys and providers;
- adaptive recovery based on real rate-limit/failure evidence;
- bounded load spreading instead of dependence on a single preferred key;
- predictable failover and stream safety;
- low hot-path overhead;
- preventing one abnormal account/provider from dragging down the whole pool;
- observability that distinguishes genuine traffic from retry/fallback/hedge amplification.

Until production evidence shows a simpler local design is insufficient, do not add speculative global coordination, guessed provider limits, or complex optimization machinery.

### API Token capacity · Tier 2

Tier 2 is the final static API Key / API Token quota pool. It absorbs the former Tier 3 paid API capacity while keeping the nodes in the former Tier 2 that genuinely are static tokens. Tier 2 candidate selection uses priority, health, and load, and **does not use membership-subscription entitlements**.

Tier 2 does not connect to Claude Pro/Max, ChatGPT/Codex, or Google membership OAuth, and maintains no membership-token authorization, refresh, encrypted storage, or subscription-specific provider adapter. All provider tokens are configured only through the private execution centers' `AIG_TIER2_CREDENTIALS_XX` Secret shards; the public gateway keeps node metadata only.

The request order is fixed as **Tier 1 → Tier 2**, with no new implicit third layer. While Tier 1 is usable, free quota is used first; when Tier 1 is unavailable or the per-request budget is reached, Tier 2 acts as the final fallback within an explicit retry/cost budget. Do not spend Tier 2 capacity to mask avoidable Tier 1 failures.

Legacy `AIG_TIER3_*` settings and membership OAuth nodes must first be inventoried by a read-only migration preflight, then removed from the new configuration or migrated explicitly. Unmigrated configuration must fail closed; it must never keep executing silently through compatibility aliases, hidden switches, or partially-usable modes. Historical D1 migration records remain immutable; cleaning up production Secrets is a separately approved, controlled operation.

## Clean replacement policy

ai-gateway maintains one current contract only. It does not retain retired configuration names, old fields, superseded internal contracts, or historical behavior.

When a design changes:

1. change the normative implementation;
2. update schema, tests, docs, examples, and deployment configuration in the same change;
3. delete the superseded path;
4. do not add aliases, dual-read/dual-write paths, deprecation windows, compatibility switches, or shims merely to preserve retired ai-gateway behavior;
5. history belongs in Git history and Pull Requests, not in runtime code carrying old behavior forward.

Operator guides may explain what must change, but once a change is accepted the runtime must not keep retired contracts.

This rule does **not** cancel deliberate compatibility with external client/upstream protocols (OpenAI Chat/Responses and Anthropic Messages). Protocol compatibility is a current product capability.

## Release identifier rules

Project release numbering is human-owned only.

- Source files, configuration, docs, tests, CI, and runtime endpoints must never contain, generate, infer, sync, increment, or validate a project release number.
- `package.json` and lock metadata carry no project release number.
- The runtime deployment identifier is the Git commit SHA, exposed via the public `/health/ready` endpoint and used by deployment verification; full diagnostics remain gated by access groups.
- When a release needs naming, a human creates the Git tag or GitHub Release manually.
- Automation must never create or advance release numbering in place of the operator.

Dependency version numbers, runtime requirements, protocol identifiers, migration sequence numbers, dates, and other technical identifiers are not project release numbers and must still be kept explicit where needed.

## Simplicity rules

Every new capability must justify its value to a household or small trusted team.

Default decision order:

1. Tier 1 reliability and continuous availability;
2. security and protocol correctness;
3. operational simplicity;
4. effective use of free capacity;
5. Tier 1 free pool first with bounded Tier 2 static API Token fallback;
6. extensibility only when a concrete use case already exists.

Prefer deletion over preserving obsolete transitional design. Prefer one current mechanism over old and new mechanisms running in parallel. Prefer explicit adapters over general plugin frameworks. Prefer local bounded state over distributed coordination until production evidence demands otherwise.

Unless the product scope is deliberately adjusted first, this project must not add:

- public multi-tenancy;
- user billing or metering for resale;
- enterprise organization/RBAC hierarchies;
- a marketplace or plugin ecosystem;
- a general workflow/orchestration platform;
- speculative provider abstraction layers;
- cluster-level quota coordination without measured demand;
- compatibility layers that exist only to preserve retired ai-gateway behavior.

## Change review rules

Every architecture or feature PR must be checked against this policy. If a change adds complexity, it must state which concrete household/small-team problem it solves and why a simpler implementation cannot meet the need.

A change that conflicts with this policy must revise this document first; the implementation must not silently redefine the product.

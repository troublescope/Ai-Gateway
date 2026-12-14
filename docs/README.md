# ai-gateway Documentation

This directory holds only the current architecture, configuration, operations, and project-specific rules. Shared engineering governance lives in [Action Worker](https://github.com/fongap-labs/action-worker). Git history and Pull Requests preserve the evolution record.

## Architecture

- [Architecture overview](architecture/overview.md): current implementation and the main request flow
- [Lightweight gateway and capability centers](architecture/edge-capability-boundaries.md): planned responsibility boundaries and migratable internal contracts
- [Routing model](architecture/routing-model.md): Tier, affinity, attempts, and hedging
- [Reliability model](architecture/reliability-model.md): 429, quota, cooldown, and recovery
- [Protocol model](architecture/protocol-model.md): native requests, conversion, and streams
- [Two-tier cutover](architecture/two-tier-cutover.md): configuration cutover between free Tier 1 and API Token Tier 2
- [Module layout](architecture/repository-layout.md): source responsibilities and dependency direction
- [Module boundary audit](architecture/module-boundaries.md): settled module ownership and intentionally retained differences
- [Inference center deployment](operations/inference-center-deployment.md): execution contract, naming, and connection conditions for the private service
- [Image generation center deployment](operations/generation-center-deployment.md): dedicated private image generation, secret boundary, and no-replay launch process
- [Dashboard calendar heatmap](architecture/calendar-heatmap.md): statistics definitions and display contract

## Operations

- [Configuration](operations/configuration.md), [Deployment and rollback](operations/deployment.md), [Troubleshooting](operations/troubleshooting.md)
- [Capability center migration plan](operations/center-migration-plan.md): Cloudflare only in this phase; Oracle left as a future option
- [Provider discovery](operations/provider-discovery.md), [Public model status](operations/public-model-status.md)
- [T00–T11 optimization acceptance tracker](operations/ai-gateway-optimization-tracker.md), [Tier 1 offline validation record](operations/tier1-offline-validation.md)
- [Rust/WASM migration status](operations/rust-migration.md), [Free-tier resource budget](operations/free-tier-budget.md), [GitHub repository settings](operations/github-repository-settings.md)

## Governance

- [Governance index](governance/README.md), [Product policy](governance/product-policy.md), [Quality policy](governance/quality-policy.md)
- [Dependency policy](governance/dependency-policy.md), [Documentation policy](governance/documentation-policy.md), [Development policy entry point](governance/development-policy.md)

## Sources of truth

Runtime code, schema, tests, and workflow definitions define actual behavior; the documents above describe the current contracts; Git history preserves how they evolved. Do not copy historical plans or configuration defaults into multiple documents.

The changelog is maintained in a single place: the `[Unreleased]` section of `CHANGELOG.md`. Do not create a `changelog.d/` directory, and ordinary PRs must not modify released-version sections. The rules follow the central Action Worker changelog specification.

Project entry points: [README](../README.md) · [Contributing guide](../CONTRIBUTING.md) · [Security policy](../SECURITY.md).

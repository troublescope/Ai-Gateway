# Governance Index

## 1. Shared rules

Organization rules are inherited from the center only.

### ❌ Wrong approach / counterexample

A business repository copies the general commit types.

```text
This repository independently defines 11 commit types
```

### ✅ Correct approach / canonical example

Reference the Action Worker authority files directly.

```text
fongap-labs/action-worker/docs/01_SHARED_GOVERNANCE.md
fongap-labs/action-worker/docs/04_CHANGELOG_CONVENTIONS.md
```

## 2. Project rules

Gateway-specific rules are maintained in a single copy.

### ❌ Wrong approach / counterexample

Writing the same rule into multiple documents.

```text
Routing rules → product policy + quality policy + development policy (duplicated)
```

### ✅ Correct approach / canonical example

Look up the single project document by responsibility.

```text
product-policy.md       Product scope, two-tier capacity, manual release identifiers
quality-policy.md       Protocol, reliability, security, production verification
dependency-policy.md    Dependencies and toolchain
documentation-policy.md Documentation and changelog
development-policy.md   Entry point used by existing contract tests
```

## 3. Execution evidence

Actual behavior is defined by runtime code and tests.

### ❌ Wrong approach / counterexample

Claiming a feature is live based on documentation alone.

```text
Edit README.md → claim deployment succeeded
```

### ✅ Correct approach / canonical example

Verify the contract first, then sync the description.

```text
Runtime source + configuration parsing + contract tests + workflows
                   ↓
               Project governance docs
```

Architecture lives in `docs/architecture/`; operations in `docs/operations/`. Historical evidence is preserved in Git; no mirrored governance copies are kept.

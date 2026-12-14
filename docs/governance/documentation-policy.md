# Documentation Governance

## 1. Documentation language

Human documentation and the changelog (reader-facing maintenance docs) use English.

### ❌ Wrong approach / counterexample

Bilingual headings, changelog entries in Chinese.

```markdown
## Quick Start（快速开始）
- fix: Improve gateway reliability.
```

### ✅ Correct approach / canonical example

English headings, English entries, technical identifiers kept as-is.

```markdown
## Quick Start
- Fix: fix connection drops during request retries.
```

Machine-read files (`AGENTS.md`, `CLAUDE.md`, protocols, policies, rules, configuration keys, and code comments) also use English. Keep a single version of each document; no mirrored translations. Third-party files stay as-is.

## 2. Documentation authority

Runtime facts and docs must agree.

### ❌ Wrong approach / counterexample

Creating a separate release-number document or copying executable defaults.

```text
docs/architecture/latest-routing.md
docs/governance/version-policy.md
```

### ✅ Correct approach / canonical example

Implementation and tests are the source of truth.

```text
src/config/runtime-vars.ts → runtime defaults
src/reliability/classify.ts → error types
docs/architecture/routing-model.md → routing design
```

Actual behavior is defined by source code, contracts, configuration, and tests; docs describe the current rules. History stays in Git; do not add long-term compatibility notes for historical implementations. Release identifiers are maintainer-managed and are not inferred from this file.

## 3. Documentation ownership

Project rules record gateway-specific content only.

### ❌ Wrong approach / counterexample

Duplicating central naming, commit types, and release gates.

```text
This repository creates its own PR classification and merge-permission rules
```

### ✅ Correct approach / canonical example

Reference central shared rules; keep project facts in this repository.

```text
Central shared governance → fongap-labs/action-worker/docs/
Product policy → docs/governance/product-policy.md
Quality policy → docs/governance/quality-policy.md
Dependency policy → docs/governance/dependency-policy.md
Deployment operations → docs/operations/deployment.md
```

Business differences are updated by source ownership: configuration in `docs/operations/configuration.md`; routing in `docs/architecture/routing-model.md`; reliability in `docs/architecture/reliability-model.md`; protocol in `docs/architecture/protocol-model.md`. Project release numbers must not gain a local engineering-automation authority.

## 4. Documentation checks

Behavior changes must update docs and verification together.

### ❌ Wrong approach / counterexample

Updating descriptions only, without validating the actual interface.

```text
Edit routing docs → skip contract tests
```

### ✅ Correct approach / canonical example

Run deterministic tests first, then reconcile the text.

```bash
node scripts/docs-check.mjs
node scripts/link-check.mjs
```

Docs and tests must be updated in the same merge request. Central tests live in `action-worker/tests/packs/ai-gateway/`; a passing documentation check does not prove behavior is correct — runtime evidence must still be reconciled.

## 5. File cleanup

Stale documents must be deleted; do not create version copies.

### ❌ Wrong approach / counterexample

Keeping unmaintained old rules and bilingual mirrors.

```text
README_ZH.md
docs/i18n/
docs/architecture/final-routing.md
```

### ✅ Correct approach / canonical example

Edit the single authoritative file directly.

```text
README.md
docs/architecture/routing-model.md
docs/governance/README.md
```

File names follow platform conventions; project-owned new names follow the central naming rules. Historical changes are traced through Git.

`CHANGELOG.md` is the single changelog source. `changelog.d/` is prohibited; released-version sections must not be rewritten by ordinary pull requests.

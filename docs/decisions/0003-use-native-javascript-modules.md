# 0003 — Use native JavaScript modules without a build step

Status: Accepted
Date: 2026-11-30

## Context

ADR 0000 originally selected TypeScript, but the repository has no compiler and the implementation must introduce no dependencies. Local State is small enough to remain understandable with standards-only modules, focused tests, and JSDoc where types materially aid maintenance.

## Decision

The baseline will use browser-native JavaScript modules, plain HTML, and CSS with no compilation or bundling step. It will use JSDoc selectively and validate all persisted and imported data at runtime.

Adopting TypeScript or another build tool later requires a separate accepted decision and must provide enough benefit to justify the dependency and build complexity.

## Consequences

- Development, testing, and deployment require no package installation.
- The browser executes the reviewed source directly.
- Runtime validation and focused tests remain essential because there is no compile-time type check.
- The repository may use `package.json` only for dependency-free development commands.

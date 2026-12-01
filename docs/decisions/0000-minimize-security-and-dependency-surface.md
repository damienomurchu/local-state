# 0000 — Minimize the security and dependency surface

Status: Accepted; implementation language amended by ADR 0003
Date: 2026-11-30

## Context

Local State is a personal, offline application for one user on one Mac. Its functionality can be implemented with standard browser capabilities. Frameworks, desktop wrappers, remote services, and broad dependency trees would add supply-chain, update, and security obligations disproportionate to the product.

## Decision

Local State will favor the smallest browser-native implementation that satisfies the product specification:

- Plain HTML, CSS, and browser-native modules
- No backend, account, telemetry, synchronization, Electron, Tauri, or runtime network dependency
- Zero third-party runtime dependencies by default; any exception requires a separate accepted decision
- One versioned application-state document stored atomically in IndexedDB
- Plain-text user content rendered without HTML or Markdown interpretation
- Strict validation and bounded sizes for imported backups
- Explicitly permitted external-link schemes only, with no remote previews
- Local application assets and a restrictive production Content Security Policy
- A minimal service worker only if required for reliable installed offline use
- One active application instance supported in version one

Development dependencies must be few, pinned by a committed lockfile, and limited to capabilities that materially improve correctness or verification.

## Consequences

- The application remains small, auditable, offline, and inexpensive to maintain.
- Backup, restore, migration, and consistency logic operate on one state document rather than multiple stores.
- Rich text, generalized undo, natural-language parsing, concurrent-window synchronization, and dependency-heavy UI conveniences are excluded unless separately justified.
- Some browser integration and validation code will be maintained in the repository instead of delegated to libraries.
- The macOS installation approach must be proven with a thin prototype before full implementation.

This decision governs subsequent architecture choices. If another decision conflicts with it, that conflict must be resolved explicitly rather than adding complexity silently.

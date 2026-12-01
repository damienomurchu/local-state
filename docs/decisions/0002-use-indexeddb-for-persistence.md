# 0002 — Use IndexedDB for primary persistence

Status: Accepted; amended by ADR 0000
Date: 2026-11-30

## Context

Local State stores structured, related collections including ordered tasks, actions, projects, settings, scratch text, and active timer state. Records must persist across restarts, evolve through schema versions, and be exported and restored reliably. `localStorage` is synchronous, string-only, and poorly suited to transactional structured data.

## Decision

Local State will use browser-managed IndexedDB as its primary datastore. It will store one record containing one versioned application-state document. UI components will use application commands rather than access IndexedDB directly.

The state document will use integer schema versions and tested forward migrations. Each successful command will save the complete valid document atomically. JSON files will provide user-initiated backup and restore but will not be the live datastore.

## Consequences

- All related state changes are committed together without cross-store transaction logic.
- Storage operations are asynchronous and require deliberate error handling.
- Schema migrations become part of release compatibility.
- Tests need an IndexedDB-compatible environment or browser-based persistence suite.
- Direct browser APIs avoid a third-party runtime dependency.
- The whole-document model is appropriate for the expected modest dataset; materially larger data requirements would require a new decision.

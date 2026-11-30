# 0002 — Use IndexedDB for primary persistence

Status: Accepted  
Date: 2026-11-30

## Context

Daybook stores structured, related collections including ordered tasks, actions, projects, settings, scratch text, and active timer state. Records must persist across restarts, evolve through schema versions, and be exported and restored reliably. `localStorage` is synchronous, string-only, and poorly suited to transactional structured data.

## Decision

Daybook will use browser-managed IndexedDB as its primary datastore. Persistence will be accessed through explicit repository boundaries rather than directly from UI components.

The database will use integer schema versions and tested forward migrations. JSON files will provide user-initiated backup and restore but will not be the live datastore.

## Consequences

- Structured records and multi-record transactions are supported without a backend.
- Storage operations are asynchronous and require deliberate error handling.
- Schema migrations become part of release compatibility.
- Tests need an IndexedDB-compatible environment or browser-based persistence suite.
- A wrapper library may reduce boilerplate, but choosing one remains a separate implementation decision.


# Daybook architecture

Status: Initial architecture baseline  
Last updated: 2026-11-30

This document describes how Daybook should satisfy the behaviour in `product-spec.md`. It intentionally leaves replaceable implementation choices open until the first implementation plan is prepared.

## 1. Architectural drivers

- All runtime behaviour must work offline.
- There is one user, one Mac, and no backend.
- User data must survive refreshes, sleep, application closure, and restarts.
- The application has several views of shared records on one dashboard.
- Capture and routine manipulation must be responsive and keyboard-friendly.
- Persisted schemas and exported backups must evolve without silently losing data.
- A timer must recover from wall-clock changes in application availability.

## 2. System context

Daybook is a client-only application composed of static application assets and a browser-managed local database.

```text
┌──────────────┐       uses       ┌─────────────────────────────┐
│ Single user  │ ───────────────▶ │ Daybook on macOS            │
└──────────────┘                  │                             │
                                  │ UI + domain + persistence   │
                                  └──────────────┬──────────────┘
                                                 │ reads/writes
                                  ┌──────────────▼──────────────┐
                                  │ Browser-managed IndexedDB   │
                                  └─────────────────────────────┘

The only intentional file-system exchange is a user-initiated JSON backup export or restore.
```

There is no runtime service, account provider, analytics collector, remote database, or synchronization process.

## 3. Logical layers

### Presentation

Owns dashboard layout, dialogs, keyboard routing, focus management, themes, and accessible interaction. UI components should receive domain-shaped data and commands rather than issuing IndexedDB operations directly.

### Application state and commands

Coordinates use cases such as capturing an item, moving a task, selecting a priority, archiving a record, and restoring a backup. Commands enforce cross-entity invariants, including the three-priority maximum and removal of priority when a task leaves Today.

### Domain model

Defines task, priority, action, project, scratch-pad, and timer behaviour independent of storage and UI frameworks. Domain operations should be deterministic and unit-testable.

### Persistence

Provides versioned repositories over IndexedDB, transactions for multi-record changes, migration execution, backup serialization, and restore validation.

## 4. Persistence model

IndexedDB is the primary datastore. The initial implementation should use separate logical stores or equivalent repository boundaries for:

- `tasks`
- `actions`
- `projects`
- `settings`
- `scratchPad`
- `timerState`

Priority position may be stored on the referenced task or in a small ordered settings record. Whichever representation is chosen must update atomically with task moves, completion, and archival.

All user-created entities use stable generated identifiers and include creation/update metadata. Dates used as calendar values should use an unambiguous local-date representation (`YYYY-MM-DD`); event instants should be stored as ISO 8601 timestamps.

Every database schema has an integer version. Opening the database applies required migrations in order. Failed migrations must not leave a partially upgraded schema.

## 5. State consistency

IndexedDB is the durable source of truth. In-memory state is a working projection used to render and interact efficiently.

Commands that affect multiple views must commit their durable changes as one transaction before reporting success. Examples include:

- Moving a priority task out of Today and clearing its priority position
- Archiving a task and removing its priority designation
- Reordering several tasks within a bucket
- Replacing the database during a confirmed restore

Optimistic UI updates may be used, but a failed write must be surfaced and reconciled without silently losing the user's visible input.

## 6. Timer recovery

The timer does not depend on a background interval for correctness. A UI interval only refreshes its display.

Persisted running state should include:

- Mode: count-up or countdown
- Status: running or paused
- Optional label
- Start timestamp for the current running segment
- Accumulated elapsed duration before that segment
- Configured countdown duration, when applicable

Displayed elapsed time is derived from persisted accumulated duration plus the difference between the current time and the current segment's start timestamp. Pausing commits the derived duration and clears the running-segment timestamp. A countdown clamps its display at zero.

Timer state should be persisted at lifecycle transitions rather than on every display tick.

## 7. Quick Capture

Quick Capture should use a two-stage pipeline:

1. A pure parser produces a non-destructive interpretation of the raw text.
2. A visible confirmation model lets the user correct type and metadata before a command persists the record.

The parser must preserve the original text and return recognized tokens separately. Unknown tokens remain content. The initial grammar should remain small and covered by table-driven tests before adding richer natural-language handling.

## 8. Backup format and restore

An export is a UTF-8 JSON document containing:

- Product identifier
- Export-format version
- Database-schema version
- Export timestamp
- All persisted user records and settings required to reconstruct the database

Restore occurs in phases:

1. Read without mutating current data.
2. Parse and validate product identity, versions, and record shapes.
3. Migrate the import in memory if a supported older format requires it.
4. Show the user what will be replaced and require confirmation.
5. Replace the durable data atomically where IndexedDB permits, or use a staged database/store swap that preserves the old data on failure.
6. Reload application state from the restored database.

Unsupported, invalid, or partially readable files must not mutate existing data.

## 9. Offline application delivery

All application code, fonts, icons, and essential assets must be packaged locally or cached for offline use. Runtime rendering must not require CDN assets, remote fonts, or network APIs.

The exact installation approach remains an implementation decision. Candidates include an installable browser application/PWA or a macOS browser-created web app. The selected approach must be verified for:

- Reliable offline launch
- Stable access to the same browser storage partition
- Full-screen use on the target Mac
- Launching through Raycast or an equivalent hotkey
- Predictable behaviour across application updates

## 10. Security and privacy

Daybook does not handle data classified as confidential by the user, but should still minimize exposure:

- No telemetry or remote error reporting
- No remote previews for project links
- No dynamic execution of imported backup content
- Render user-entered content as text, not trusted HTML
- Validate imported structures and bound unreasonable record sizes where needed for stability
- Make destructive reset and restore actions deliberate

Exported backup files are outside browser storage and become the user's responsibility once downloaded.

## 11. Testing strategy

### Unit tests

- Domain invariants and state transitions
- Task bucket movement and ordering
- Priority constraints and side effects
- Capture parsing and text preservation
- Timer derivation across running, paused, sleep-like gaps, and countdown completion
- Backup validation and schema migrations

### Persistence integration tests

- Repository CRUD and ordering
- Transaction rollback on failure
- Database upgrades from every supported schema
- Export/restore round trips
- Invalid restore leaves existing data unchanged

### UI tests

- Core workflows using keyboard and pointer
- Focus restoration after Quick Capture and dialogs
- Light and dark appearances
- Full-screen layout at the target viewport
- End-of-day review flow
- Reload and restart recovery for scratch text and timer state

Requirement IDs from `product-spec.md` should be referenced in test names or test metadata where practical.

## 12. Undecided implementation choices

The following should be decided before implementation and recorded as ADRs if consequential:

- Frontend framework and build tooling
- IndexedDB access library versus a thin in-house adapter
- PWA/browser installation and update strategy
- State-management approach
- Exact unit, integration, and browser-test toolchain
- Whether undo uses an in-memory inverse command, delayed commit, or persisted operation record

These choices must preserve the layer boundaries and product invariants above.


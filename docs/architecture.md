# Daybook architecture

Status: Initial architecture baseline  
Last updated: 2026-11-30

This document describes how Daybook should satisfy the behaviour in `product-spec.md`. It is governed by accepted records in `docs/decisions/`, particularly ADR 0000.

## 1. Architectural drivers

- All runtime behaviour must work offline.
- There is one user, one Mac, and no backend.
- User data must survive refreshes, sleep, application closure, and restarts.
- The application has several views of shared records on one dashboard.
- Capture and routine manipulation must be responsive and keyboard-friendly.
- Persisted schemas and exported backups must evolve without silently losing data.
- A timer must recover from wall-clock changes in application availability.
- The implementation must remain browser-native, auditable, and free of third-party runtime dependencies by default.

## 2. System context

Daybook is a client-only application composed of local static assets written as HTML, CSS, and TypeScript compiled to native browser modules. It uses a browser-managed local database.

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

Loads and atomically saves one versioned application-state document in IndexedDB. It also performs migrations, backup serialization, and restore validation. UI components must not access IndexedDB directly.

## 4. Persistence model

IndexedDB is the primary datastore. It contains one record holding one versioned application-state document with, at minimum:

- Schema version
- Tasks and their priority positions
- Actions
- Projects
- Settings
- Scratch-pad text
- Active timer state

The state document is loaded into memory when Daybook starts. Each successful domain command produces a valid new state and saves the complete document atomically. The expected dataset is small enough that whole-document persistence is preferred over multiple stores, repositories, or cross-store transactions.

All user-created entities use stable generated identifiers and include creation/update metadata. Dates used as calendar values should use an unambiguous local-date representation (`YYYY-MM-DD`); event instants should be stored as ISO 8601 timestamps.

Every persisted state document has an integer schema version. Loading an older supported document applies pure, ordered migrations before it becomes active. The migrated document is validated and then saved atomically. A failed migration must leave the previously persisted document unchanged.

## 5. State consistency

IndexedDB is the durable source of truth. The in-memory state document is the working copy used to render and interact efficiently.

Commands that affect multiple views must produce one internally consistent state document and persist it atomically before reporting success. Examples include:

- Moving a priority task out of Today and clearing its priority position
- Archiving a task and removing its priority designation
- Reordering several tasks within a bucket
- Replacing the state document during a confirmed restore

Optimistic UI updates may be used, but a failed write must be surfaced and reconciled without silently losing the user's visible input. Scratch-pad persistence should be debounced to avoid a write on every keystroke.

Version one supports one active Daybook instance. Concurrent-window synchronization and conflict resolution are out of scope.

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
- State-schema version
- Export timestamp
- All persisted user records and settings required to reconstruct the database

Restore occurs in phases:

1. Read without mutating current data.
2. Parse and validate product identity, versions, and record shapes.
3. Migrate the import in memory if a supported older format requires it.
4. Show the user what will be replaced and require confirmation.
5. Save the validated replacement state document atomically, preserving the existing document if the write fails.
6. Reload application state from the restored database.

Unsupported, invalid, or partially readable files must not mutate existing data.

## 9. Offline application delivery

All application code, fonts, icons, and essential assets must be packaged locally or cached for offline use. Runtime rendering must not require CDN assets, remote fonts, remote images, or network APIs.

A service worker may be added only if testing proves it necessary for reliable installed offline use. If required, it must cache only versioned application assets, perform no background synchronization, intercept no unrelated external requests, and delete obsolete caches during activation.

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
- Render all user-entered and imported content as plain text, never as HTML or Markdown
- Do not use user-controlled content with `innerHTML`, dynamic functions, or other executable sinks
- Allow only explicitly approved external-link schemes and use safe external-navigation behaviour
- Validate every imported value and bound file size, record counts, and text lengths before mutating state
- Construct a fresh state document from validated primitive values rather than merging imported objects into live state
- Apply a restrictive production Content Security Policy that blocks unneeded connections, inline executable content, frames, objects, and remote assets
- Make destructive reset and restore actions deliberate

Exported backup files are outside browser storage and become the user's responsibility once downloaded.

Application-level encryption is out of scope. Daybook relies on the macOS account, browser profile, and device-level disk protection; exported JSON backups are unencrypted plain text.

## 11. Dependency policy

Daybook has zero third-party runtime dependencies by default. Standard browser APIs provide persistence, identifiers, dates, file selection and download, keyboard events, themes, and timer primitives. Adding a runtime dependency requires a separate accepted architecture decision.

Development dependencies must be few, pinned through the committed lockfile, and justified by a material correctness or verification benefit. The initial implementation should avoid dependencies for state management, routing, dates, IndexedDB, icons, capture parsing, Markdown, rich text, drag and drop, CSS frameworks, component libraries, dialogs, toasts, or animation.

The application should use ordinary browser controls and semantics where adequate. Capture parsing remains a small pure parser, and any priority-removal undo is a narrow transient inverse action rather than a generalized history system.

## 12. Testing strategy

### Unit tests

- Domain invariants and state transitions
- Task bucket movement and ordering
- Priority constraints and side effects
- Capture parsing and text preservation
- Timer derivation across running, paused, sleep-like gaps, and countdown completion
- Backup validation and schema migrations

### Persistence integration tests

- Whole-state load and atomic save
- Persistence failure leaves the previous state intact
- State migrations from every supported schema version
- Export/restore round trips
- Invalid restore leaves existing data unchanged
- Import size and shape limits

### UI tests

- Core workflows using keyboard and pointer
- Focus restoration after Quick Capture and dialogs
- Light and dark appearances
- Full-screen layout at the target viewport
- End-of-day review flow
- Reload and restart recovery for scratch text and timer state

Requirement IDs from `product-spec.md` should be referenced in test names or test metadata where practical.

## 13. Undecided implementation choices

The following should be decided before implementation and recorded as ADRs if consequential:

- Whether a build step beyond the TypeScript compiler is necessary
- PWA/browser installation and update strategy
- Exact unit, integration, and browser-test toolchain
- Exact production Content Security Policy after installation testing
- Exact import limits for file size, record counts, and field lengths

These choices must preserve the layer boundaries and product invariants above.

# Local State architecture

Status: Current browser-native architecture

This document describes how Local State should satisfy the behaviour in `product-spec.md`. It is governed by accepted records in `docs/decisions/`, particularly ADR 0000.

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

Local State is a client-only application composed of local static assets written as HTML, CSS, and browser-native JavaScript modules. It uses a browser-managed local database and requires no compilation or bundling step.

```text
┌──────────────┐       uses       ┌─────────────────────────────┐
│ Single user  │ ───────────────▶ │ Local State on macOS         │
└──────────────┘                  │                             │
                                  │ UI + domain + persistence   │
                                  └──────────────┬──────────────┘
                                                 │ reads/writes
                                  ┌──────────────▼──────────────┐
                                  │ Browser-managed IndexedDB   │
                                  └─────────────────────────────┘

User-initiated file exchanges include JSON backup and restore, and a raw activity journal export.
```

There is no runtime service, account provider, analytics collector, remote database, or synchronization process.

## 3. Logical layers

### Presentation

Owns dashboard layout, dialogs, keyboard routing, focus management, themes, and accessible interaction. UI components should receive domain-shaped data and commands rather than issuing IndexedDB operations directly.

### Application state and commands

Serializes mutations against the latest committed state. Commands cover capture, triage, scheduling, reordering, execution, dependencies, and backup restore. Meaningful task commands append activity events before saving the new state.

### Domain model

Defines tasks, projects, dependencies, sessions, checkpoints, and journal events independently of UI and persistence. Dashboard and project views project shared records. Date buckets derive from scheduled local dates. Test clock-dependent rules using an injected clock.

### Persistence

Loads and atomically saves one versioned application-state document in IndexedDB. It also performs migrations, backup serialization, and restore validation. UI components must not access IndexedDB directly.

## 4. Persistence model

IndexedDB is the primary datastore. It contains one record holding one versioned application-state document with, at minimum:

- Schema version, settings, and global scratchpad
- Tasks with project, triage, scheduled date, and manual order
- Projects with plain-text context and structured named links
- Dependencies and their relationships to tasks
- Focus sessions and checkpoints
- Append-only structured task activity journal

The state document is loaded into memory when Local State starts. Each successful domain command produces a valid new state and saves the complete document atomically. The expected dataset is small enough that whole-document persistence is preferred over multiple stores, repositories, or cross-store transactions.

All user-created entities use stable generated identifiers and include creation/update metadata. Dates used as calendar values should use an unambiguous local-date representation (`YYYY-MM-DD`); event instants should be stored as ISO 8601 timestamps.

Every persisted state document has an integer schema version. Loading an older supported document applies pure, ordered migrations before it becomes active. The migrated document is validated and then saved atomically. A failed migration must leave the previously persisted document intact. For this redesign, legacy record conversion is waived. Define and test the version transition and the handling of unsupported legacy backups explicitly.

## 5. State consistency

IndexedDB is the durable source of truth. The in-memory state document is the working copy used to render and interact efficiently.

Commands that affect multiple views must produce one internally consistent state document and persist it atomically before reporting success. Examples include:

- Checkpointing, suspending, and switching to another objective with correlated events
- Resolving one dependency and recording its effects for all linked tasks
- Expiring standard tasks to Unscheduled and recording the schedule change
- Reordering several tasks within a bucket with enough journal detail to reconstruct the ordering change
- Replacing the state document during a confirmed restore

Optimistic UI updates may be used, but a failed write must be surfaced and reconciled without silently losing the user's visible input. Scratch-pad persistence should be debounced to avoid a write on every keystroke.

Version one supports one active Local State instance. Concurrent-window synchronization and conflict resolution are out of scope.

## 6. Timer recovery

Persist each session with its task ID, UTC start time, end time when closed, and termination reason. At most one session remains open. Start and Resume open sessions, Checkpoint preserves the open session, and Suspend and Done close it.

Display the sum of completed intervals and the elapsed duration of the open interval. UI ticks refresh the display without writing to storage. Recover the same open session from its persisted start after a crash or restart. Surface unrecoverable state and preserve known session data. Time between closed and newly opened sessions is excluded.

## 7. Quick Capture

Use an on-demand dialog available through the in-app shortcut and a pointer entry point. Validate the selected record type and its metadata before committing. A task requires a valid project, a follow-up also requires a concrete date, and a blocking dependency requires affected tasks. The dialog uses explicit fields for type and metadata.

## 8. Backup format and restore

An export is a UTF-8 JSON document containing:

- Product identifier
- Export-format version
- State-schema version
- Export timestamp
- The complete workspace, including notes, records, sessions, checkpoints, relationships, and the journal

Restore occurs in phases:

1. Read without mutating current data.
2. Parse and validate product identity, versions, and record shapes.
3. Reject unsupported formats. This release accepts version 2 backups.
4. Show the user what will be replaced and require confirmation.
5. Apply standard-task expiration against the current local date, then save the replacement atomically. Preserve the existing document if the write fails.
6. Render the committed replacement state.

Unsupported, invalid, or partially readable files must not mutate existing data. Verify that every supported backup can be restored within the documented input limits as journal history grows. The separate raw journal export is for interrogation.

## 9. Offline application delivery

All application code, fonts, icons, and essential assets must be packaged locally or cached for offline use. Runtime rendering must not require CDN assets, remote fonts, remote images, or network APIs.

The service worker caches a versioned list of local application assets. It tries the network first for those assets and falls back to the cache. Activation removes obsolete Local State caches. There is no background synchronization.

The exact installation approach remains an implementation decision. Candidates include an installable browser application/PWA or a macOS browser-created web app. The selected approach must be verified for:

- Reliable offline launch
- Stable access to the same browser storage partition
- Full-screen use on the target Mac
- Launching through Raycast or an equivalent hotkey
- Predictable behaviour across application updates

## 10. Security and privacy

Protect current values and historical values stored in the journal:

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

Backup and journal exports are outside browser storage and become the user's responsibility once downloaded.

Application-level encryption is out of scope. Local State relies on the macOS account, browser profile, and device-level disk protection; exported JSON backups are unencrypted plain text.

## 11. Dependency policy

Local State has zero third-party runtime dependencies by default. Standard browser APIs provide persistence, identifiers, dates, file selection and download, keyboard events, themes, and timer primitives. Adding a runtime dependency requires a separate accepted architecture decision.

Development dependencies must be few, pinned through the committed lockfile, and justified by a material correctness or verification benefit. The initial implementation should avoid dependencies for state management, routing, dates, IndexedDB, icons, capture parsing, Markdown, rich text, drag and drop, CSS frameworks, component libraries, dialogs, toasts, or animation.

Use ordinary browser controls and semantics where adequate. Keep any optional capture parser small and pure.

## 12. Testing strategy

### Unit tests

- Domain invariants and state transitions
- Local-date bucket boundaries, expiration, overdue follow-ups, and manual ordering
- Task identity across triage, project, and scheduling views
- Execution transitions, cumulative time, and crash recovery
- Shared dependencies and correlated journal events
- Backup validation and schema migrations

### Persistence integration tests

- Whole-state load and atomic save
- Persistence failure leaves both state and journal intact
- Overlapping commands preserve all committed changes
- State migrations from every supported schema version
- Export/restore round trips
- Invalid restore leaves existing data unchanged
- Import size and shape limits

### UI tests

- Core workflows using keyboard and pointer
- Focus restoration after Quick Capture and dialogs
- Light and dark appearances
- Full-screen layout at the target viewport
- Project workspace, task switching, and commitment projections
- Reload and restart recovery for scratch text and active sessions

Reference requirement IDs from `product-spec.md` and acceptance scenarios from `implementation-spec.md` in test names or metadata where practical.

## 13. Verification and limits

`npm run check` runs syntax checks and the built-in Node.js test suite. Safari smoke testing covered keyboard capture, active-session recovery after reload, suspension, scratchpad persistence, offline use with the local server stopped, and a forced IndexedDB transaction abort. Full browser acceptance, crash testing, and installed-app launch and update behavior remain separate verification work.

The restore and save size limit is 64 MB. Record counts and text bounds are enforced in [the model validator](../src/model.js). The production CSP is declared in [the app entry point](../index.html).

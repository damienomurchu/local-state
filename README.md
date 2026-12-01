# Local State

**Your Working Memory**

Local State is a private, offline operational dashboard for one person on one Mac. It connects ordered tasks, project workspaces, commitments, and task-bound focus sessions. The global Scratchpad and append-only task activity journal persist in IndexedDB.

The browser-native app supports offline use after its assets are cached. It uses no backend, accounts, cloud sync, telemetry, runtime dependencies, or build step. Use one active application window.

## Run locally

Use Node.js with npm and Python 3 to run the local commands. Local State requires no dependency installation or build step.

```sh
npm start
```

Open `http://127.0.0.1:4173/`. Run the zero-dependency checks with:

```sh
npm test
npm run check
```

## Using the dashboard

- Press `⌘K` or select **Add** to capture an item. Every task needs an explicit project. An accepted standard task without a scheduled date appears in **Unscheduled**.
- Press `⌘Enter` to save a dialog or `Escape` to cancel. `Escape` also restores the dashboard after expanding Tasks. Use the up and down controls to reorder within a bucket.
- Dates are local. Weeks run Monday through Sunday. Tomorrow takes precedence over week grouping, and dates beyond Next week appear in **Later**. After its scheduled day, unfinished standard work returns to **Unscheduled**. Accepted, unfinished follow-ups retain their date and appear in **Today** as **Overdue**.
- Start or Resume from a task list. Checkpoint preserves context while the timer keeps running. Suspend and Done stop the interval. Reloading or restarting with a recoverable open session restores its original start time. Only open and completed execution intervals count toward accumulated time. Repeated follow-up reviews begin a new execution cycle while the timer continues to show lifetime effort across sessions.

## Backups and activity

In **Settings**, export a versioned JSON backup or restore a compatible one after confirming replacement. Backup format and workspace schema are both version 2. This redesign opens previous-schema local state as an empty workspace and replaces it on the first successful save. Earlier-format backup files are rejected and leave current data intact. A backup includes the scratchpad, all records, checkpoints, sessions, and journal. The 64 MB limit applies to both saves and restore. Restoring a backup applies the current date’s expiration rules.

**Export activity (JSONL)** produces one event per line in ascending sequence order. Each event includes `id`, `sequence`, `taskId`, `projectId` at event time, `type`, `at` in UTC, `correlationId`, `actor`, `version`, and a `payload` with `before` and `after`. The journal lives in the same IndexedDB document as the workspace. Its payload is stored as JSON text and decoded to an object in JSONL. Use the full backup to access task, dependency, and session records. Correcting a session’s duration records a new event and preserves the earlier history. Both exports are unencrypted. Reporting and timeline interfaces remain deferred.

## Documentation

- [Product specification](docs/product-spec.md) — behaviour and scope
- [Implementation specification](docs/implementation-spec.md) — design, workflows, and acceptance scenarios
- [Architecture](docs/architecture.md) — technical boundaries
- [Architecture decisions](docs/decisions/) — accepted technical choices
- [Reference material](docs/reference/) — original discovery artifacts

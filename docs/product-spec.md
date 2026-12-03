# Local State product specification

Status: Current operational dashboard requirements

Local State is a single-user operational dashboard for one Mac. It helps the user capture and order work, preserve project context, track commitments, and resume interrupted work. This document defines the product requirements. The [implementation specification](implementation-spec.md) details the workflows, design, acceptance scenarios, and implementation status. The [accepted architecture decisions](decisions/) govern technical constraints. See the [README](../README.md) for how to run and use the app.

## Environment and scope

- **ENV-01** Support one user on one Mac. Fit comfortably on a 16-inch MacBook Pro and preserve access to core controls in narrower windows.
- **ENV-02** Run offline with local assets and local storage. External references open only when the user follows a link.
- **ENV-03** Provide light and dark appearances and follow macOS by default.
- Accounts, collaboration, synchronization, external integrations, multiple notes, automatic prioritization, and reporting dashboards are outside this release.

## Dashboard and input

- **UI-01** Show Current Objective above a three-column dashboard. Projects, Inbox and Waiting On occupy the left column, ordered Tasks occupy the main column, and the global Scratchpad occupies the right column. A project opens its workspace. Keep useful expand controls where they fit the new layout.
- **UI-02** Make routine actions available with a pointer and a keyboard. Provide on-demand Inbox capture through a documented in-app shortcut and Add. Capture requires only text and supports repeated entry. Remove the persistent capture bar.
- **UI-03** Keep the layout compact and legible. Convey execution and availability through labels as well as color.
- **KEY-01** Keep shortcuts discoverable, preserve normal text editing, and use visible focus and logical focus order. Escape cancels dialogs and restores focus. Where expansion controls are offered, Escape restores the prior layout after any open dialog has closed.

## Tasks, planning, and projects

- **TASK-01** Each task has a stable ID and a valid project, including legacy untriaged tasks and follow-ups. Triage, scheduling, execution, availability, and archival are distinct. All views operate on the same task record.
- **TASK-02** Derive scheduling buckets from the task's scheduled local date. Editing the date changes the bucket. An outstanding standard task whose scheduled day has passed returns to Unscheduled. An incomplete follow-up with a past scheduled date keeps that date and appears as Overdue in Tasks. Future tasks beyond Next week remain discoverable.
- **TASK-03** Order tasks manually within the relevant queue. Starting, suspending, or unblocking work does not change its priority. There is no separate priority designation.
- **TASK-04** Completion, dismissal, and archival have distinct meanings. Preserve timestamps and history. Archived records remain recoverable.
- **PROJ-01** Project workspaces show all outstanding project tasks across scheduling and triage states, plus project context and related blockers. Retain plain-text context and structured named HTTP(S) links. External links use safe navigation and have no remote previews.

## Inbox and dependencies

- **ACT-01** Inbox contains text-only captured items pending triage, as well as existing untriaged tasks. Triage converts a captured item to a task, follow-up, dependency, or project, or dismisses it. A task requires a project and may be Unscheduled; a follow-up also requires a date; a dependency requires an affected task. Conversion and removal from Inbox commit atomically. Existing untriaged tasks retain their IDs when accepted.
- **ACT-02** Waiting On shows unresolved dependencies that block at least one outstanding task. Dependencies can block multiple tasks. A task remains blocked until its final blocker is resolved. Resolution does not start or reorder work.
- **ACT-03** A follow-up is a task that always has a concrete scheduled date. Follow-ups appear in their scheduled Tasks buckets; due and overdue follow-ups appear in Today. A follow-up may review a dependency without being blocked by it. Completing a review does not resolve the dependency.

## Objective, sessions, and notes

- **TIMER-01** Start or Resume on an actionable, accepted task establishes the sole active objective. Count up from persisted session timestamps and show accumulated task effort. The idle objective provides no independent start or timer configuration.
- **TIMER-02** Checkpoint saves progress and the next action while time continues. Suspend preserves recoverable context and stops active time. Done stops time and completes the task. Switching objectives requires explicit confirmation and an atomic checkpoint, suspension, and start or resume.
- **TIMER-03** Persist the identity and start timestamp of the active session. When recoverable after a crash, reopen the same session and continue elapsed time from the persisted start. Manual suspension and time spent between sessions do not add to active time.
- **NOTE-01** The global plain-text Scratchpad autosaves and restores across reloads. A failed save must be surfaced without losing visible input.

## Data and recovery

- **DATA-01** Store records and the append-only task activity journal together in one versioned IndexedDB document. Every meaningful task mutation and its events commit together. Timer display ticks and cancelled operations do not create events.
- **DATA-02** Provide a versioned offline JSON backup and a documented machine-readable journal export. A compatible backup restores the complete workspace, sessions, and journal. Validate input and require confirmation before replacement or reset.
- **DATA-03** Bump the persisted schema for this redesign. The owner has waived conversion of pre-redesign records. Handle older state and backups explicitly and verify that unsupported restores leave current data intact. Do not invent historical events.
- **DATA-04** Retain completed and archived work and preserve historical attribution. Report and timeline interfaces remain deferred.

See [implementation acceptance scenarios](implementation-spec.md#10-acceptance-criteria--test-scenarios) for workflow-level verification.

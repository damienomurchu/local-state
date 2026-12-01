# Local State product specification

Status: Draft baseline for version one  
Last updated: 2026-11-30

This document is the authoritative description of Local State's version-one product behaviour. Requirement keywords **must**, **should**, and **may** indicate required, recommended, and optional behaviour respectively.

## 1. Product summary

Local State is a personal working-memory dashboard for one user on one Mac. It provides a single place to shape the working day, capture incoming thoughts and asks, maintain concise project context, write temporary notes, and run a focus timer.

Local State is intentionally not an automated planner. It preserves the user's manual choices and provides calm visibility without demanding attention.

## 2. Goals

- Make the current day's work and priorities visible at a glance.
- Make capturing a thought, task, ask, or follow-up fast enough not to interrupt work.
- Preserve the user's deliberate organization rather than automatically rescheduling work.
- Keep essential project context immediately available.
- Provide a lightweight focus timer rather than a time-tracking system.
- Keep all functionality and data available offline and private to the device.
- Support efficient keyboard use while remaining fully usable with a pointer.

## 3. Non-goals for version one

- Multiple users, accounts, collaboration, or permissions
- Mobile or tablet support
- Cross-device or cloud synchronization
- A server-side API or database
- Integration with external task, calendar, messaging, or project systems
- Automatic prioritization, scheduling, or rollover of work
- Notifications or backup reminders
- Timer history, reporting, timesheets, or productivity analytics
- Linking tasks, actions, notes, or timer sessions to projects
- Multiple saved notes, daily notes, or a general-purpose notes system
- Dedicated pages for individual features
- Recurring tasks

## 4. Design principles

### DP-01 — Calm by default

The interface should inform rather than alarm. No item should demand attention merely because the application opened. Due follow-ups may become more visible, but should not use painful or aggressive warnings.

### DP-02 — Manual intent is authoritative

Local State must not move, promote, archive, or reprioritize records based on elapsed calendar time. The user's organization remains unchanged until the user changes it.

### DP-03 — One working surface

Version one should keep everyday work on one dense but legible overview. Overlays, popovers, and dialogs may support focused operations without becoming separate feature pages.

### DP-04 — Fast capture, explicit outcome

Capture should start with free text and allow optional shorthand, but the record type and parsed values must be visible before they are saved.

### DP-05 — Local ownership and recovery

The application must persist data locally, export all user data in a documented versioned format, and restore a compatible export.

## 5. Target environment

### ENV-01 — Supported user and device

Version one must support one person using one Mac. It should fit comfortably at full screen on a 16-inch MacBook Pro.

### ENV-02 — Offline operation

All version-one functionality must work without a network connection after the application assets have been installed or cached.

### ENV-03 — Appearance

The application must provide light and dark appearances. It should follow the macOS appearance by default and may provide a manual override.

## 6. Overview

### UI-01 — Single overview

The overview must contain access to:

- Quick Capture
- Top priorities
- Task buckets
- Assigned actions and waiting-on records
- Project context
- Focus timer
- Scratch pad
- Backup import and export

The header and Quick Capture bar must span the full width above the cards and right panel. On wide windows, one continuous right panel must run from below that header area to the bottom of the overview. It must contain only the focus timer at the top and the scratch pad below it. The scratch pad must fill the available space below the timer. The left column must contain a two-by-two grid that fills the available height and aligns with the bottom of the right panel. Projects and Priorities form the first row. Actions/ Follow-Ups and Tasks form the second row. The first row sizes to its content, and the second row takes the remaining height. When the cards stack in a very narrow window, they must follow that same reading order. On narrower windows, the panel follows the main dashboard sections, with the timer still above the scratch pad.

### UI-02 — Input methods

All routine operations must be usable with a pointer. Frequent operations must also be keyboard-accessible.

### UI-03 — Visual direction

The interface should be light, calm, spacious, and restrained despite its information density. Colour should primarily communicate project identity, selection, or subtle state—not decorate every status.

### UI-04 — Maximize dashboard cards

Each card in the left grid must have a keyboard- and pointer-accessible maximize control. Maximizing a card expands it into the space normally occupied by the four cards. The card's controls, the overview header, and the focus and notes panel remain available. Escape or the card's restore control must restore the grid and return focus to that card's maximize button. If a dialog is open, Escape dismisses the dialog first.

## 7. Tasks and priorities

### TASK-01 — Task fields

A task must contain:

- Stable identifier
- Title
- Bucket
- Completion state
- Archive state
- Manual sort position within its bucket
- Creation and last-updated timestamps

A task may contain plain-text details. Version one tasks do not require due dates or project associations.

### TASK-02 — Manual buckets

Each active task must belong to exactly one of:

- Today
- Tomorrow
- This week
- Next week
- Unscheduled

The application must not reinterpret these labels as dates or move tasks when the date changes.

Acceptance criteria:

- A task can be moved between any two buckets.
- A task's position in the destination bucket can be reordered manually and persists.
- Closing and reopening Local State preserves every task's bucket and order.
- A task left in Today overnight remains in Today.

### TASK-03 — Completion

The user must be able to complete and uncomplete a task. Completion must record a completion timestamp. Completed tasks must remain available until archived.

### TASK-04 — Archival

The user must be able to archive active or completed tasks. Archival and completion are distinct states. Archived tasks must remain recoverable and must not appear in active task lists by default.

### TASK-05 — End-of-day review

Local State must support a manual end-of-day workflow in which the user reviews Today and chooses to complete, move, or archive each unfinished item. It must not require every item to be resolved before the application closes.

### PRI-01 — Top priorities

The user must be able to select up to three active Today tasks as ordered top priorities. A task must not be duplicated to become a priority; the priority is a reference to the existing task.

Acceptance criteria:

- No more than three tasks can be priorities simultaneously.
- Priorities can be reordered manually.
- Completing, archiving, or moving a priority out of Today removes its priority designation.
- When a priority designation is removed as a side effect, the interface should offer a brief undo action.

## 8. Actions and follow-ups

Actions are records of responsibility or dependency, not concrete tasks. They may inspire a task, but version one does not require a formal link between them.

### ACT-01 — Action categories

An action must have one of two categories:

- Assigned to me — an ask or responsibility directed to the user
- Waiting on — a person or external dependency owns the next action

### ACT-02 — Action fields

An action must contain a stable identifier, category, description, archive state, created timestamp, and last-updated timestamp. It may contain a person or source name and a follow-up date.

### ACT-03 — Follow-up state

When an action's follow-up date is today or in the past, the interface must distinguish it from future and undated actions using a restrained visual treatment. It must not use blocking alerts or aggressive animation.

### ACT-04 — Action lifecycle

The user must be able to create, edit, archive, and restore actions. Version one does not require completion history or automatic task creation.

## 9. Projects

### PROJ-01 — Project fields

A project must contain a stable identifier, name, colour, archive state, manual sort position, created timestamp, and last-updated timestamp. It may contain a short plain-text summary.

### PROJ-02 — Configurable context

Each project must support an ordered list of context fields. Every context field contains a user-defined label and value. Different projects may use different labels and different numbers of fields.

Values explicitly entered as `https:` or `http:` web links should be presented as links and opened using safe external-navigation behaviour. Other URL schemes must remain plain text. Local State must not fetch remote content to preview them.

### PROJ-03 — Project lifecycle

The user must be able to create, edit, reorder, archive, and restore projects. The overview should be optimized for approximately three to five active projects.

### PROJ-04 — Isolation in version one

Tasks, actions, scratch notes, and timer sessions must not require a project association in version one. Stable project identifiers should allow those relationships to be added in a future schema.

## 10. Scratch pad

### NOTE-01 — Single global pad

Local State must provide one global plain-text scratch pad. It must save automatically and restore its latest persisted contents after refresh or restart.

### NOTE-02 — Editing safety

Autosaving should be debounced and must not cause visible focus loss or cursor movement. A persistence failure must be surfaced without discarding the text currently visible in the editor.

## 11. Quick Capture

### CAP-01 — Global capture command

The user must be able to open Quick Capture with a documented keyboard shortcut from anywhere in Local State. The shortcut must work when no modal interaction is already active.

### CAP-02 — Free-text first

Quick Capture must begin with a focused free-text input. Before saving, the user must be able to classify the capture as a task, assigned action, waiting-on record, or scratch-pad addition.

### CAP-03 — Optional shorthand

Quick Capture should recognize a deliberately small set of optional tokens for common classifications and task buckets. The precise token vocabulary will be finalized during interaction design.

Likely task-bucket tokens are `!today`, `!tomorrow`, `!week`, `!next`, and `!unscheduled`; likely action tokens are `@assigned` and `@waiting`.

### CAP-04 — Visible interpretation

Before saving parsed input, Quick Capture must visibly show the resulting record type and interpreted metadata. The user must be able to correct that interpretation with visible controls.

### CAP-05 — Safe parsing

Unrecognized or ambiguous text must remain part of the captured content. Parsing must not silently discard text or assign a record to an uncertain category.

## 12. Focus timer

### TIMER-01 — Modes

The timer must support count-up and countdown modes. Only one timer may run at a time.

### TIMER-02 — Optional label

The timer may run without association to any task or project. It may have a temporary plain-text label.

### TIMER-03 — Controls

The user must be able to start, pause, resume, stop, and reset the timer. Timer controls should be keyboard-accessible.

### TIMER-04 — Recovery

An active or paused timer must recover correctly after a refresh, application closure, system sleep, or machine restart. Recovery must be calculated from persisted timestamps rather than assuming a continuously running in-memory interval.

Acceptance criteria:

- A running count-up timer includes elapsed time while Local State is closed.
- A running countdown reflects elapsed time after sleep or closure and does not display a negative duration.
- A paused timer does not accumulate time while Local State is closed.
- Stopping or resetting clears persisted active-timer state.

### TIMER-05 — No session history

Version one must not retain completed timer sessions. The timer is a focus aid, not a time-tracking record.

## 13. Persistence, backup, and reset

### DATA-01 — Local persistence

All user records and active timer state must use browser-managed storage and persist across refreshes, application closure, and machine restarts.

### DATA-02 — Schema versioning

Persisted data must have an explicit schema version. A released schema change must provide a tested migration from every previously supported version.

### DATA-03 — Export

The user must be able to export all persisted user data as one versioned JSON backup. Export must not require a network connection.

### DATA-04 — Import and restore

The user must be able to select and restore a compatible Local State JSON backup. Before replacing existing data, the interface must explain the effect and require confirmation. Invalid or unsupported files must leave existing data unchanged.

### DATA-05 — No backup prompts

Version one must not periodically prompt the user to create a backup.

### DATA-06 — Delete all data

The user must be able to delete all Local State data for testing or recovery. The control must require deliberate confirmation, clearly state that the operation is destructive, and must not be triggerable by a single accidental keystroke.

### DATA-07 — Retention

Version one must retain completed and archived records indefinitely unless the user deletes all data. Individual permanent deletion is not required.

## 14. Keyboard interaction

### KEY-01 — First-class operation

Keyboard support must include Quick Capture, navigating major dashboard regions, saving and cancelling edits, moving tasks, completing tasks, priority selection, and timer controls.

### KEY-02 — Discoverability

Keyboard shortcuts must be documented and discoverable in the interface. Shortcuts must not override expected text-editing behaviour while a text field is active, except for explicit save, cancel, or capture commands.

### KEY-03 — Focus

Interactive controls must have a visible focus state and a logical focus order in both light and dark appearances.

## 15. Explicit assumptions

- Tasks are manually ordered within manually curated buckets.
- Nothing automatically rolls forward, becomes overdue, or changes bucket because the date changed.
- Priorities are limited to active Today tasks.
- Follow-up is a date on either action category, not a third category.
- Project context consists of a summary and configurable labelled fields.
- Capture shorthand is optional convenience; visible controls remain authoritative.
- The scratch pad is plain text.
- Backup export and restore are part of version one.
- Archiving is reversible; delete-all is the only permanent bulk-destructive operation.
- The reference mockup communicates tone, density, and hierarchy, not exact layout or pixel-level requirements.

## 16. Deferred ideas

- Background backups to a user-selected local file
- Project associations for tasks, actions, notes, and timers
- Collapsible overview sections and dedicated management views
- Search across archived and active records
- Multiple notes or project notes
- Completed timer history and time reporting
- External integrations and synchronization
- Mobile support
- Richer natural-language capture syntax

Deferred ideas are not commitments. They must not distort the version-one design unless a cheap, well-understood boundary preserves future compatibility.

## 17. Open product details

These details should be finalized during interaction design without changing the core architecture:

- Exact keyboard shortcut map
- Exact Quick Capture token vocabulary and supported date expressions
- Whether appearance has a manual override in addition to following macOS
- How archived records are browsed and restored within the single-overview constraint
- Exact undo duration and presentation for side effects such as removing a priority

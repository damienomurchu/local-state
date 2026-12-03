# Local State — implementation specification

**Status:** Revision 4 · Implemented design with verification notes

**Audience:** Engineering agent implementing or evolving the existing Local State application  
**Scope:** Single-user professional operational dashboard

## 0. Instructions to the implementation agent

Inspect the existing repository, UI, persistence, keyboard shortcuts, tests and deployment model before changing anything. This specification describes the desired behaviour and information architecture, not a mandate to replace the existing technology stack. Preserve working functionality unless explicitly superseded. Evolve the existing application incrementally. Pre-redesign records do not require conversion. Handle the previous schema and backup version explicitly. Do not invent integrations, external services or employer data. All ARC/security examples below are fictional illustrative records, not seed data requirements.

Requirements marked **AGREED** reflect explicit user decisions or accepted direction in the discussion. **DEFAULT** denotes a recommended implementation choice that was not explicitly settled; adopt where compatible with the existing application and document deviations. **DEFERRED** denotes ideas not required for this implementation. Wireframes are embedded as text so the entire handoff is one portable, agent-readable file; they describe hierarchy and behaviour rather than exact pixel measurements.

## 1. Product intent

Local State is a personal operational control plane, not a replacement for Jira, GitHub, Teams or durable knowledge management. It exists to minimise the cost of remembering, deciding, switching and resuming work. Preserve context, protect attention, honour commitments and minimise operational overhead. Success means being able to put work down completely and pick it back up precisely.

- Own personal intent, task ordering, scheduling, execution state, dependency awareness and working context.
- Reference authoritative external systems through named hyperlinks; avoid duplicating organisational records or requiring reconciliation.
- Persistent visibility for information; on-demand visibility for interactions.
- Keyboard-first capture and navigation; no permanent quick-capture input bar.
- Calm, compact, dark desktop dashboard; restrained purple accent, muted amber for suspended/attention states, subdued red for blockers.
- No separate priorities panel: task position communicates priority. Labels communicate execution state. Scheduling communicates intent.
- No productivity scoring, complex task hierarchies, collaboration system, mandatory AI, automatic priority algorithm or bidirectional integrations.

## 2. Agreed decisions at a glance

| ID | Decision | Status |
|---|---|---|
| D01 | Remove the persistent quick-capture bar. Keyboard capture is primary, with a pointer-accessible entry point. | AGREED |
| D02 | Remove separate Priorities panel; order tasks by priority. | AGREED |
| D03 | Current Objective includes timer, Checkpoint, Suspend and Done. | AGREED |
| D04 | Started/interrupted/suspended tasks show a visible `Suspended` label in task lists. | AGREED |
| D05 | Inbox contains unclassified captures and existing untriaged tasks; Waiting On remains a separate dashboard view of active blockers. | AGREED |
| D06 | Inbox holds minimal text captures awaiting classification, plus existing untriaged tasks. | AGREED |
| D07 | Waiting On represents items blocking tasks. | AGREED |
| D08 | Every task belongs to a project. | AGREED |
| D09 | Clicking a project opens all its uncompleted tasks and necessary project context, including named clickable hyperlinks. | AGREED |
| D10 | A follow-up is a task, and must be scheduled. | AGREED |
| D11 | One underlying record per task; panels are projections rather than independent copies. | AGREED direction |
| D12 | Due and overdue follow-ups appear in Tasks. Future follow-ups appear in their scheduled Tasks buckets. Incomplete overdue follow-ups retain their scheduled date. | AGREED |
| D13 | One active focus session; multiple suspended tasks; checkpoint/resume preserves context and elapsed effort. | DEFAULT, consistent with accepted controls |
| D14 | Three-column layout: project/commitment awareness, full-height ordered tasks, scratchpad; objective strip above. | DEFAULT, accepted design direction |
| D15 | Start/Resume on an existing task is the only entry point to timed execution. No independent timer or objective creation. | AGREED |
| D16 | Count-up only; cumulative execution time across sessions. No countdown, timebox configuration or timer modes. | AGREED |
| D17 | Persist all meaningful task activity for later interrogation/reporting, whether or not displayed in the UI. | AGREED |
| D18 | Conventional current-state records plus an append-only activity journal, atomically updated; no full event sourcing. | DEFAULT architecture |
| D19 | Capture history now; defer reporting and timeline UI unless already present. | DEFAULT scope |
| D20 | Dates determine buckets. Expired standard tasks return to Unscheduled. | AGREED |
| D21 | Suspend manually to stop timing. Recover the same active session and elapsed time after interruption when its persisted start is available. | AGREED |
| D22 | Legacy records do not require conversion. | AGREED |

## 3. Dashboard information architecture and UI mockups

### 3.1 Main dashboard — active objective

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ Local State                                                            Tuesday 1 December   │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ CURRENT OBJECTIVE                                                                    42:18  │
│ Runner architecture decision                                  [Checkpoint] [Suspend] [Done] │
│ ARC                                                                                          │
├───────────────────────────┬───────────────────────────────────────────┬──────────────────────┤
│ Projects          Manage  │ Tasks                         6 outstanding│ Scratchpad Autosaved │
│                           │ Today 6 | Tomorrow | This week | Next week │                      │
│ ● ARC                     │ Unscheduled                               │ Ideas, fragments,    │
│ ○ Container security      │ ───────────────────────────────────────── │ questions and notes. │
│ ○ CI/CD platform          │ 1. □ Runner architecture decision         │                      │
│ ○ Developer productivity  │      ARC                         Active   │ Check VM lifecycle   │
│                           │ 2. □ Investigate container isolation       │ overhead.            │
├───────────────────────────┤      Container security       Suspended  │                      │
│ Inbox                     │ 3. □ Review security policy                │ Compare isolation    │
│                           │      Container security            [Start]│ boundaries.          │
│                           │ 4. □ Update deployment ADR                 │                      │
│ Review runner proposal    │      CI/CD platform Suspended    [Resume]│                      │
│                           │ 5. □ Check rollout progress                │                      │
│                           │      ARC Follow-up                 [Start]│                      │
│                           │ 6. □ Validate runner configuration         │                      │
│                           │      ARC                       Blocked    │                      │
│                           │                                           │                      │
│ WAITING ON                │                                           │                      │
│ Policy clarification      │                                           │                      │
│ Security · Blocks 1 task  │                                           │                      │
└───────────────────────────┴───────────────────────────────────────────┴──────────────────────┘
```

Design guidance: dark background approximately `#141517`, panels `#1b1c22`, borders `#35363e`, primary text `#f0eff5`, secondary text `#9999a6`, accent `#9486ed`, suspended/attention `#dfb478`, blocked `#d68c86`. These are suggested tokens, not a requirement to replace existing theming. Active objective gets a subtle purple border/tint. Done is the primary action; Checkpoint and Suspend secondary. No large greeting, capture bar or priorities card. Provide pointer access to on-demand capture. Section-specific add controls are optional. Preserve useful expand controls where present. Centre column should get the largest share of width. Allow content scrolling without clipping; avoid fixed-height empty panels wasting space. Responsive behaviour should preserve access to all information on smaller screens.

Tasks show title, project, execution labels where applicable, and blocking state; no label for unstarted tasks. Ordering is manual, preferably keyboard reorder plus drag-and-drop (DEFAULT). Rank numbers are optional; order itself is authoritative. Follow-up and Suspended/Blocked labels can coexist. Blocked is independent of execution state. Do not automatically promote suspended tasks above more important tasks. Provide access to suspended work across scheduling buckets (DEFAULT). Counts should clearly identify their scope. Each actionable unstarted task exposes Start; each actionable suspended task exposes Resume. Active tasks show Active and optionally elapsed time; blocked tasks expose blocker details instead. Controls may appear on hover/focus but must be keyboard accessible. Use identical actions in project task lists.

### 3.2 Objective strip states

```text
ACTIVE
┌─────────────────────────────────────────────────────────────────────────────────┐
│ CURRENT OBJECTIVE                                                       42:18   │
│ Runner architecture decision                         [Checkpoint] [Suspend] [Done]│
│ ARC                                                                             │
└─────────────────────────────────────────────────────────────────────────────────┘
IDLE (including when suspended tasks exist)
┌─────────────────────────────────────────────────────────────────────────────────┐
│ CURRENT OBJECTIVE                                                         00:00 │
│ No active task. Start or resume a task from the task list.                       │
└─────────────────────────────────────────────────────────────────────────────────┘
```

The objective strip is a projection of the active session only. It has no Start, Resume, task creation or timer configuration control in the idle state. Suspended work remains visible and resumable in task lists. Count-up is the sole timer mode; display cumulative execution time across all sessions of the task. No standalone timer, countdown or duration setup.

### 3.3 Checkpoint and Suspend dialogues

```text
┌───────────────────────────────────────────────────────────┐
│ Create checkpoint                                         │
│ ARC · Runner architecture decision                        │
│ Where have you got to?                                    │
│ [Evaluated container isolation; microVM looks promising.] │
│ What is your next move?                                   │
│ [Benchmark startup and teardown latency.]                 │
│ Additional context (optional)                             │
│ [Investigate network isolation.]                          │
│                              [Cancel] [Save checkpoint]   │
└───────────────────────────────────────────────────────────┘
┌───────────────────────────────────────────────────────────┐
│ Suspend objective                         42:18 elapsed   │
│ Where are you leaving off?                                │
│ [Prototype running; benchmarking outstanding.]            │
│ Next action                                              │
│ [Run startup latency benchmark.]                          │
│ Reason (optional) [Unexpected Teams call            ▾]    │
│ Blocking dependency (optional) [Select or create     ▾]    │
│                                [Cancel] [Save & suspend]  │
└───────────────────────────────────────────────────────────┘
```

Prepopulate from latest checkpoint. Fast save via keyboard; Esc cancels without changing state. Aim for under 30 seconds to checkpoint. Additional context and suspension reason optional. Checkpoint and suspension must not lose entered data on failure. A suspended task must have recoverable context; a short next-action note is preferable to requiring a long form.

### 3.4 Task detail — suspended

```text
┌───────────────────────────────────────────────────────────┐
│ Investigate container isolation                 Suspended │
│ Container security · 38m invested · Suspended at 14:12     │
│ LAST CHECKPOINT                                           │
│ Initial comparison complete; microVM warrants evaluation. │
│ NEXT ACTION                                               │
│ Benchmark startup latency under concurrent workloads.      │
│ UNRESOLVED                                                │
│ Network isolation and image distribution overhead.         │
│                                      [Edit task] [Resume] │
└───────────────────────────────────────────────────────────┘
```

Show latest checkpoint by default; history can be progressively disclosed. Resume restores objective, context and accumulated effort. A blocked task displays blockers and their resolution paths; disable normal Resume until actionable (DEFAULT).

### 3.5 Inbox — triage

```text
┌───────────────────────────────────────────────────────────┐
│ Review proposed runner configuration            Untriaged │
│ Received today at 14:32                                    │
│ Project [ARC                                         ▾]   │
│ Context [Review configuration before next rollout.]       │
│ Scheduled date [Select date] [Unscheduled]               │
│ Reference: Original Teams conversation ↗                  │
│ [Dismiss]                                  [Accept]       │
└───────────────────────────────────────────────────────────┘
```

Add and ⌘K open text-only capture; Enter saves and clears the field for another item, and Done or Escape closes it. Triage converts a capture atomically to a task, follow-up, dependency, or project, or dismisses it. Existing untriaged tasks retain their identity when accepted. Untriaged is distinct from consciously accepted but unscheduled. Accept/schedule first, then Start from the task list. Dismiss should not masquerade as completion (DEFAULT). Follow-up tasks must be scheduled on creation; never accept an unscheduled follow-up.

### 3.6 Waiting On — dependency detail

```text
┌───────────────────────────────────────────────────────────┐
│ Security policy clarification                              │
│ Owner: Security team · Waiting 3 days                      │
│ Context: Approval required before rollout.                 │
│ BLOCKING                                                  │
│   Runner architecture decision ↗                          │
│   Finalise rollout plan ↗                                  │
│ FOLLOW-UP TASK                                             │
│   Check security approval · 4 Dec ↗                        │
│ References: Policy discussion ↗                            │
│                         [Schedule follow-up] [Resolve]    │
└───────────────────────────────────────────────────────────┘
```

The follow-up is an actual scheduled task, not a separate dependency reminder. Dependency records may retain an expected resolution date but must not implement an independent follow-up scheduler. Dependency review tasks may be linked to the dependency they concern, independently of whether that dependency blocks them. Do not automatically block the review task on the very dependency it is intended to investigate.

### 3.7 Project workspace (click project in Projects panel)

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ ‹ Dashboard                                                                  [Edit project] │
│ ARC — Runner Platform                                                                        │
│ Active · Last touched today at 14:32                                                         │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ Context                                                                                      │
│ Provide a secure, reliable and scalable GitHub Actions runner platform.                       │
│ Current focus: evaluate isolation boundaries and validate rollout approach.                  │
│ Key decisions, constraints, ownership boundaries, current state, unresolved questions.        │
│ References: [GitHub repository ↗] [Architecture docs ↗] [Jira board ↗] [Teams channel ↗]     │
├───────────────────────────────────────────────────────────┬──────────────────────────────────┤
│ Outstanding tasks                                         │ Dependencies                     │
│ □ Runner architecture decision       Today     Suspended   │ Security policy clarification    │
│ □ Validate runner configuration      Today                 │ Blocks 2 tasks                   │
│ □ Finalise rollout plan              Tomorrow  Blocked     │                                  │
│ □ Review proposed configuration      Untriaged             │ Repository access approval       │
│ □ Document recovery procedures       Unscheduled           │ Blocks 1 task                    │
│ □ Revisit migration progress         4 Dec     Follow-up   │                                  │
│                                                           │ Upcoming follow-ups (optional)   │
│                                                           │ Revisit migration progress · Fri │
└───────────────────────────────────────────────────────────┴──────────────────────────────────┘
```

Show **all outstanding tasks for the project**, across every scheduling bucket and triage/execution/availability state. Include follow-ups because they are tasks. Completed and dismissed records are excluded by default; optional history is a DEFAULT. Use the same task interactions as the global dashboard. Named links must open real configured URLs, not placeholder actions. Use editable plain-text context and structured named links. Allow HTTP(S) links and use safe external navigation without remote previews. Project-scoped dependencies derive from affected tasks. Cross-project dependencies are allowed as a proposed default; list them in each relevant project without copying them.

### 3.8 Keyboard-driven creation (on demand)

```text
┌───────────────────────────────────────────────────────────┐
│ Add item                                                   │
│ Type [Task | Follow-up | Blocking dependency | Project]    │
│ Title [                                                 ] │
│ Project [Select existing project                     ▾]   │
│ Schedule [Untriaged / Unscheduled / date]                 │
│ Context / named reference (optional)                       │
│                                     [Cancel] [Create]      │
└───────────────────────────────────────────────────────────┘
```

Illustrative only: actual shortcut bindings must fit the existing app and operating environment. For Follow-up require a concrete date; for Dependency require at least one affected task instead of treating it as ordinary work. Fast capture should allow minimal required input. No permanent capture field. Notes can be edited directly in the scratchpad.

## 4. Domain model and invariants

Use the existing storage technology if suitable. The following is a logical model, not an imposed schema or naming convention.

| Entity | Core fields / relationships |
|---|---|
| Project | id, name, editable context, named references (embedded or structured), lifecycle, timestamps |
| Task | id, required project_id, title, context, type (standard/follow_up), triage state, schedule, optional due date, sort position, execution state (stored or derived), reference(s), timestamps, optional related dependency for review |
| Dependency | id, title, owner (optional), context, references, created_at, optional expected resolution date, resolution status/details/timestamp |
| TaskDependency | task_id, dependency_id; unique pair; many-to-many blocking relationship |
| FocusSession | id, task_id, start/end timestamps, elapsed duration or sufficient information to derive it, termination reason |
| Checkpoint | id, task_id, optional session_id, timestamp, current progress, next action, optional additional context/reason |
| Scratchpad | persistent editable working text, autosave state/timestamp |
| TaskEvent | durable sequence, unique event ID, task ID, project ID at event time, event type, UTC timestamp, actor, optional correlation ID, schema version, structured payload |

Project 1:N Task; Task M:N Dependency (blocking relation); Task 1:N FocusSession and Checkpoint. A follow-up may reference a dependency for review without being blocked by it. A checkpoint belongs to a task even if the session has ended. Projects are the context boundary; dependencies may span projects through task associations (DEFAULT). No independent Priority, Commitment, FollowUp or CurrentObjective records. Join tables and reference storage do not count as separate user-facing concepts.

### Invariants

1. Every task has a valid project association, including untriaged and follow-up tasks.
2. Every follow-up is a task with a concrete scheduled date. A vague week bucket alone is insufficient for follow-ups.
3. Untriaged is distinct from accepted but unscheduled. An item cannot be in both intake and the triaged execution queue.
4. Every active blocking dependency references at least one task; no orphan blockers should remain in Waiting On. Preserve historical resolved records if appropriate.
5. Task availability is derived from unresolved blocking dependencies; do not independently maintain a conflicting blocked flag.
6. Every focus session references a task. At most one focus session is active globally.
7. Every suspended task retains recoverable context and accumulated effort. Suspension does not complete the task or automatically change its schedule or priority.
8. Checkpointing does not stop the timer, release the objective, change scheduling or complete work.
9. Done ends execution and completes the associated task; it does not resolve unrelated dependencies or automatically complete other tasks.
10. All dashboard and project views read the same underlying records. Mutations are reflected consistently without duplicate task creation.
11. Priority derives from position in the relevant scheduling bucket, independent of actual active objective or availability.
12. A task may be both suspended and blocked. Resolving its final blocker restores availability, not active execution.
13. Only explicit Start or Resume on an existing actionable task in a task list establishes an active objective; never start an independent timer.
14. Count-up only; cumulative time derives from persisted execution sessions, not UI ticks.
15. Every committed meaningful task mutation records its activity durably; current-state and journal writes succeed or fail together.
16. Normal operations never rewrite journal entries; corrections append new events. Authorised retention/purge is an explicit exception.

### Task dimensions

| Dimension | Values / interpretation |
|---|---|
| Type | Standard, follow-up |
| Triage | Untriaged, accepted, dismissed |
| Scheduling | Concrete local date or Unscheduled for standard tasks; concrete local date required for follow-ups |
| Priority | Manual relative position in bucket |
| Execution | Unstarted, active, suspended, completed |
| Availability | Actionable or blocked, derived |
| Project | Required |

Avoid a monolithic enum that combines these dimensions. Prefer derived execution state where session history can determine it reliably; explicit state is acceptable if transactional invariants prevent divergence. Dismissed and completed are distinct terminal outcomes; reopening is optional but recommended. A dismissed item is not outstanding work.

## 5. Workflow semantics

### 5.1 Intake and scheduling

Capture text using Add or the keyboard shortcut without requiring a project. Triage creates the chosen record with its required fields; a task requires a project and may be scheduled or left unscheduled. Existing untriaged tasks retain their IDs on acceptance. Start is available from a task list and must enforce project, availability and session invariants.

Preserve familiar scheduling labels: Today, Tomorrow, This week, Next week, Unscheduled. Derive non-overlapping buckets from the scheduled local date. Changing buckets means editing the date. After the scheduled local day ends, an outstanding standard task returns to Unscheduled. An incomplete follow-up keeps its scheduled date and surfaces as Overdue in Today. Blocked entries remain visible with their labels. Retain the distinction between intended work date and an external due date. Use local calendar date rather than UTC date for bucket membership. Future work beyond Next week must remain discoverable (e.g. later view or full task view); exact treatment is not settled.

Manually reorder within the selected bucket. When a date change or expiration moves a task into another bucket, append by default or permit explicit placement; keep deterministic tie-breaking. Starting a task does not reorder it. An active task need not be the highest-priority task. Blocked work can remain scheduled and should be visibly identified, not automatically removed.

### 5.2 Execution lifecycle

```mermaid
stateDiagram-v2
    [*] --> Unstarted
    Unstarted --> Active: Start
    Active --> Active: Checkpoint
    Active --> Suspended: Suspend + save context
    Suspended --> Active: Resume when actionable
    Active --> Completed: Done
    Unstarted --> Completed: Mark complete
    Suspended --> Completed: Mark complete
```

The diagram describes execution state only. Triage, scheduling and blockers are independent. If an active task is blocked as part of suspension, persist checkpoint, end active interval and link/create dependency atomically. If starting or resuming another task while one is active, present a checkpoint and explicit Suspend & switch action (or Cancel). Atomically save context, end the old session and start the selected task. Never silently lose context or run two timers.

| Action | Persist checkpoint | Timer | Objective/task |
|---|---|---|---|
| Start | No | Start | Establish active objective |
| Checkpoint | Yes | Continues | Remains active |
| Suspend | Yes | Stops | Release active slot; task suspended |
| Resume | Restore latest | Continue accumulated effort | Active; clear suspended label |
| Done | Optional final note | Stops | Complete task; release active slot |

Count-up only. Start opens a new execution session; Suspend ends it; Resume opens another session. Current Objective shows the sum of completed intervals plus the active interval. Done ends execution and completes the task. Checkpoint leaves the interval running. No separate pause control is required. Use persisted timestamps rather than uninterrupted UI ticks. Suspend manually to stop an active interval. If the persisted active session is recoverable after a crash or closure, restore the same session and derive elapsed time from its original start timestamp. If recovery is impossible, surface the problem and preserve known session data. Time between sessions is excluded.

```text
┌───────────────────────────────────────────────────────────┐
│ Switch objective                                          │
│ Runner architecture decision · 42m 18s                    │
│ → Review security policy                                  │
│ Where are you leaving off?                                │
│ [Prototype running; benchmark startup latency next.]      │
│ [Cancel]                              [Suspend & switch]  │
└───────────────────────────────────────────────────────────┘
```

### 5.3 Dependencies

Create a blocker only when it holds up actual work. Associate one or more outstanding tasks; optionally capture owner, context, references and expected resolution. A task with any unresolved blocker is blocked. Resolving a dependency removes its blocking effect across all related tasks. If another blocker remains, task remains blocked. Never automatically resume or reorder newly unblocked work. When the last outstanding linked task is completed/dismissed, exclude the orphan dependency from the active Waiting On view or prompt cleanup; do not falsely record the external dependency as resolved. Prefer atomic transactions for compound suspend/block operations.

### 5.4 Follow-ups

A follow-up is scheduled work to revisit something. It may be standalone within a project or linked to an external blocker. The same task appears in normal scheduling and project views. Tasks shows future follow-ups in their scheduled buckets. Today shows due and overdue follow-ups. Incomplete follow-ups whose scheduled local date has passed display Overdue and keep their original scheduled date until rescheduled. Do not duplicate records or implement a second scheduler. Project views show the same underlying follow-up record.

When a review occurs, Done completes the task if no further review is needed. If another review is needed, offer an explicit reschedule operation. Proposed default: retain review history with timestamped notes, end any running session, assign the next date, and reset execution for the next review while retaining historical effort/checkpoints. Distinguish reschedule after a completed review from postponing unfinished work (which preserves suspended state). Record review and reschedule events in the task activity journal; retain relevant notes and session history rather than introducing a reminder subsystem. A follow-up must never become unscheduled. Resolving a dependency may make a linked follow-up obsolete; surface it for cancellation rather than silently deleting or completing it. Completing a follow-up does not imply the dependency was resolved.

## 6. Projection/query rules

| View | Rule |
|---|---|
| Projects | Non-archived projects by default; click opens workspace |
| Inbox | Untriaged, nonterminal tasks |
| Tasks | Accepted, nonterminal tasks in selected schedule bucket, priority order; show blocked and suspended states |
| Waiting On | Unresolved dependencies blocking at least one outstanding task |
| Project workspace | All nonterminal tasks with matching project_id, including untriaged and follow-ups, plus context and real named links; associated blockers |
| Current Objective | Active focus session joined to its task/project; otherwise idle; no independent Start/Resume controls |
| Scratchpad | Independent durable working text |

No duplicate data entry. Changing a task title, project, date, state or priority must be reflected in every applicable view. Keep the distinction between priority ordering in a global bucket and grouping/filtering in the project workspace; project view must not inadvertently overwrite global task priority.

## 7. Operational rituals and engineering guardrails

The interface should support quick daily orientation (review projects, inbox, dependencies and suspended work; reorder today's work), execution, checkpoint before interruptions, and shutdown (save context and stop active session). Weekly review may identify neglected projects, stale dependencies and deferred work. These are usage patterns, not mandatory new screens or forced routines.

- Local-first where compatible with approved work environment; fast routine operations, no unnecessary network dependencies.
- Durable persistence, autosave, portable export, backups and restoration; Use the accepted single-document IndexedDB architecture and provide offline backup and restore.
- Keyboard-first interactions, predictable shortcuts, visible focus states, accessible labels, Escape cancellation and sensible focus restoration. Do not intercept ordinary typing in text inputs. Labels convey state independently of colour.
- Keep sensitive professional data within employer-approved systems and storage; avoid external transmission, telemetry, personal cloud sync or AI integrations by default. Local storage is not automatically authorised.
- Validate input, render plain text, and validate external link schemes. Commit compound mutations atomically and test backup and restore before changing persisted formats.
- Avoid heavy integrations, elaborate taxonomy, recurring productivity reports, kanban/Gantt, automatic prioritisation, team collaboration and unnecessary analytics. Read-only GitHub/Jira integration, calendar awareness, decision inbox, activity timeline UI, reporting dashboards, AI summaries and elaborate ritual interfaces are DEFERRED pending demonstrated need.

## 8. Task activity journal and future interrogation

**AGREED:** Record all meaningful task activity even when there is no corresponding UI. The history must survive application restarts, migrations and backup/restore. Capture now, render later. Historical facts cannot reliably be reconstructed after the fact.

**DEFAULT architecture:** Maintain conventional mutable current-state records and a separate append-only structured task event journal. Do not introduce full event sourcing, replay infrastructure or a reporting dashboard merely to capture activity. Centralise journal writes in domain commands/services rather than UI handlers. Every committed semantic mutation and its event(s) must share a transaction (or equivalent atomic persistence boundary). Failed or cancelled operations must not leave successful-looking events. Use correlation IDs for compound operations, including switches and dependency changes affecting several tasks.

### Event coverage

| Category | Examples (names illustrative) |
|---|---|
| Lifecycle | task.created, task.completed, task.reopened, task.cancelled, task.archived |
| Triage | task.accepted, task.dismissed, task.returned_to_intake |
| Scheduling | task.scheduled, task.rescheduled, task.unscheduled |
| Ordering | task.reordered (old/new positions and bucket; capture affected ordering changes or sufficient batch data to reconstruct them) |
| Execution | execution.started, execution.suspended, execution.resumed, execution.finished, execution.reconciled |
| Context | checkpoint.created, task.context_updated, task.note_updated |
| Dependencies | dependency.linked, dependency.unlinked, dependency.resolved, dependency.reopened, dependency.updated (record for every affected task) |
| Organisation | task.project_changed, task.type_changed |
| Metadata | task.title_updated, task.description_updated, task.reference_added, task.reference_removed, due-date changes |
| Follow-ups | follow_up.reviewed, follow_up.rescheduled (same underlying task) |

Capture meaningful changes including previous/new values or references to immutable snapshots sufficient to reconstruct changes. Record task creation with initial state. No timer ticks, keystrokes, ordinary clicks or unchanged saves. Coalesce text autosave into meaningful committed revisions. Do not invent historical events for legacy data; optionally record a clearly labelled migration baseline with known state and provenance.

### Event schema and JSONL export

Store each event in the journal collection inside the versioned IndexedDB document. Store UTC timestamps, render in local time; use stable sequence for ordering and version payloads. Preserve historical project attribution at the time of each event, including previous/new project IDs on reassignment. Build lookup indexes in memory if needed for queries. Preserve identities on archival and prevent accidental cascading deletion of history. Append corrections instead of modifying prior entries. Authorised privacy/retention purges remain possible; protect journal data to the same standard as task data.

```json
{
  "id": "event-0183",
  "sequence": 183,
  "taskId": "task-0182",
  "projectId": "arc",
  "type": "task.rescheduled",
  "at": "2026-12-01T14:32:00.000Z",
  "correlationId": "change-0183",
  "actor": "user",
  "version": 1,
  "payload": {
    "before": {"date": "2026-12-01"},
    "after": {"date": "2026-12-03"}
  }
}
```

A Suspend & switch operation records checkpoint creation, old-task suspension and new-task start/resume with one correlation ID. A dependency resolution records the dependency change for all linked affected tasks, even if a task remains blocked by another dependency. Session records retain start/end timestamps, termination reasons and corrections. Do not confuse timer-recorded time with verified productive effort.

### Interrogation and scope

Provide a documented raw machine-readable event export (JSONL recommended) and documented access to persisted task/session/dependency data. Include journal in backups and migrations. Additional export formats, CLI access, and advanced reporting can follow later. Useful future queries include execution time by project, context-switch frequency, session lengths, lead time, rescheduling, backlog age, dependency-blocked duration (union overlapping intervals rather than double-counting), priority versus actual execution, and suspension-to-resume delay. Exact metrics and historical attribution rules should be documented when reporting is built.

Optional future timeline mockup (not required in this implementation):

```text
Task activity — Runner architecture decision
09:15  Started                     Session 001
09:38  Checkpoint recorded         Isolation assessment complete
09:50  Suspended                   35m invested
09:51  Dependency linked           Security policy clarification
13:15  Dependency resolved         Policy confirmed
14:00  Resumed                     Session 002
14:42  Completed                   Total 1h 17m
```

## 9. Implementation sequence used for the redesign

1. Inspect existing implementation and map current entities, views, shortcuts and persistence to this specification. Identify migration requirements, incompatible assumptions and existing functionality that should remain. Establish tests and backup before migrating data.
2. Establish the activity journal and transactional mutation boundary before introducing new task mutations. Consolidate task/project model, mandatory project relation, triage/scheduling separation, task type and manual ordering. Use a new schema version. Handle the old schema explicitly without requiring conversion of legacy tasks, actions, or timer history.
3. Rework dashboard: remove capture bar and priorities panel; arrange objective strip, project, inbox and waiting-on column, full-height tasks, scratchpad. Implement project workspace and safe named links. Connect keyboard capture and triage.
4. Implement execution lifecycle, count-up session persistence, task-list Start/Resume, checkpoint/suspend/resume/done, atomic switching, labels, and single-active enforcement. Implement dependency relationships and linked follow-up scheduling with consistent projections.
5. Verify end-to-end flows and recovery, refine accessibility and information density, document shortcuts, migrations and storage/backup behaviour. Defer speculative features.

## 10. Acceptance criteria / test scenarios

| ID | Scenario | Expected result |
|---|---|---|
| A01 | Create standard task via keyboard | Task has valid project; no permanent capture bar needed |
| A02 | Accept an existing untriaged task without date | Same ID moves from Inbox to Unscheduled |
| A03 | Schedule an existing untriaged task Today | Same ID moves to Today, absent from Inbox |
| A04 | Reorder tasks | Order persists across reload; no separate priorities panel/state |
| A05 | Start lower-priority actionable task | Objective shows selected task without reordering backlog |
| A06 | Checkpoint active task | Context persisted; timer continues; objective unchanged |
| A07 | Suspend active task | Timer stops; active slot released; visible Suspended label; context and effort retained |
| A08 | Resume suspended task | Latest checkpoint and accumulated time restored; label updates |
| A09 | Done active task | Timer stops, task completes, disappears from outstanding views; history retained |
| A10 | Start another task while active | Explicit checkpoint and Suspend & switch; atomic transition; never two active sessions |
| A11 | Block suspended task | Both Suspended and Blocked visible; no ordinary resume until actionable |
| A12 | One dependency blocks two tasks | Both show Blocked; dependency appears once in Waiting On |
| A13 | Task has two blockers; resolve one | Task remains blocked; final resolution restores availability only |
| A14 | Create follow-up without date | Rejected with actionable validation; no unscheduled follow-up persisted |
| A15 | Future follow-up reaches local scheduled date | Same task appears in Today automatically; no duplicate record |
| A16 | Miss follow-up date | Remains visible in Today with an Overdue label and retains its scheduled date |
| A17 | Complete linked dependency review | Dependency remains unresolved unless separately resolved |
| A18 | Reschedule follow-up | Same task remains scheduled and history is retained; no duplicate reminder |
| A19 | Open project | All outstanding tasks visible across schedule/triage/execution states, including follow-ups; other projects excluded |
| A20 | Click configured named project hyperlink | Correct destination opens safely; no placeholder URL |
| A21 | Edit task in project workspace | Other dashboard views reflect same record |
| A22 | Reload while suspended | Checkpoint, duration, labels, schedule and priority survive |
| A23 | Reload or crash while active | Resume the same persisted active session with elapsed time derived from its original start. If recovery is impossible, surface it without losing known elapsed time. |
| A24 | Cancel checkpoint/suspend dialogue | Existing execution state unchanged |
| A25 | Scratchpad autosave/reload | Text persists; no forced classification |
| A26 | Keyboard operation and narrow viewport | Core workflow remains accessible; no clipped or inaccessible controls |
| A27 | Open previous-schema local state or import a previous-schema backup | Legacy state is handled explicitly. An unsupported import leaves current data intact. |
| A28 | Project association validation | Missing/nonexistent project rejected; no orphan task |
| A29 | Resolve dependency with future review | Review is explicitly cancellable; not falsely marked done |
| A30 | Backup and restore | Tasks, projects, links, dependency relationships, notes, checkpoints, sessions and activity journal restored consistently |
| A31 | Idle objective strip | No Start/Resume or independent timer controls; execution originates in task list |
| A32 | Start and resume from global or project task list | Same task and session records; count-up only |
| A33 | Two sessions of 35m and 42m | Cumulative timer displays 1h 17m; no countdown mode |
| A34 | Switch active task; cancel first, then confirm | Cancel preserves existing state; confirm atomically checkpoints, suspends and starts/resumes selected task |
| A35 | Perform each meaningful task mutation | Durable structured event recorded, including prior/new values where relevant |
| A36 | Simulate journal write failure | Task mutation rolls back; no partial successful state |
| A37 | Resolve shared dependency | All affected tasks have correlated historical events; remaining blockers respected |
| A38 | Move task between projects | Prior events retain original project attribution; move records both IDs |
| A39 | Reload/export/restore | Journal and session history survive; raw export is machine-readable and documented |
| A40 | Cancel operation or allow timer to tick | No spurious mutation events |
| A41 | Correct historical session duration | Explicit correction recorded; original journal event retained |
| A42 | Outstanding standard task passes its scheduled local day | Task returns to Unscheduled. |

## 11. Implemented defaults and remaining options

- Capture uses in-app `⌘K` or **Add** and needs only text. Triage requires the fields appropriate to the chosen type. A project workspace also permits direct task creation with its project preselected. Dialogs save with `⌘Enter` and cancel with `Escape`.
- Scheduling uses local dates, Monday–Sunday week boundaries, and a **Later** queue for dates beyond Next week. Tomorrow takes precedence over week grouping. A move to a different bucket appends to that queue.
- Tasks use keyboard-accessible move buttons and a cross-bucket **Suspended** view. Drag-and-drop, rank numbers, and project last-touched metadata remain optional.
- Dependencies can span projects and block multiple tasks. Completed, dismissed, and archived tasks and resolved or inactive dependencies are accessible from **Settings**. A project can be archived once its outstanding tasks are moved, completed, or archived.
- Repeat reviews start a new execution cycle and keep lifetime effort. Task details expose the latest checkpoint and a **Correct session time** control for closed sessions. A full history timeline remains deferred.
- Backup and workspace schemas are version 3. Version 2 data and backups migrate; version 1 local state opens as an empty workspace, and version 1 backup imports are rejected. The [README](../README.md#backups-and-activity) documents both exports.

## 12. Verification status

The release checks include nine automated tests covering domain transitions, date boundaries, session recovery from persisted timestamps, journal behavior, and backup validation. Safari smoke testing covered project creation, keyboard capture, session recovery after reload, suspension, Scratchpad persistence, and offline use with the local server stopped. A separate Safari check forced an IndexedDB abort and verified that the prior objective and journal survived, then verified a successful backup round trip through IndexedDB.

The acceptance table describes expected behavior. The smoke checks did not cover every browser scenario. A forced browser crash, narrow-viewport walkthrough, and installed-app launch and update testing were outside that run.

**North star:** Build the smallest system that lets the operator put work down completely and pick it back up precisely.

### Inbox capture acceptance

- **A43** Capture text using Add or ⌘K without a project; Enter saves and permits another capture. The item survives reload and backup restore.
- **A44** Triage a capture into a task, follow-up, dependency or project; required destination fields are validated and the Inbox item is removed only when creation commits. Dismiss removes a capture without completing a task.
- **A45** Version 2 workspaces and backups migrate without data loss; unsupported backups leave the current workspace intact.

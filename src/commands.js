import {
  activeSession, blockersFor, bucketFor, execution, localDate, orderedTasks, outstanding,
} from "./model.js";

function requireRecord(records, id) {
  const record = records.find((item) => item.id === id);
  if (!record) throw new Error("This record is no longer available.");
  return record;
}

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

export function execute(state, command, input = {}, at = new Date(), makeId = () => crypto.randomUUID()) {
  const now = at.toISOString();
  const correlationId = makeId();
  const task = input.id ? state.tasks.find((candidate) => candidate.id === input.id) : null;
  const session = activeSession(state);

  function event(type, target, before, after, actor = "user") {
    state.events.push({
      id: makeId(), sequence: state.events.length + 1, taskId: target.id, projectId: target.projectId,
      type, at: now, correlationId, actor, version: 1, payload: JSON.stringify({ before, after }),
    });
  }

  function updateTask(target, changes, types, actor) {
    for (const [field, value] of Object.entries(changes)) {
      if (JSON.stringify(value) === JSON.stringify(target[field])) continue;
      const before = target[field];
      target[field] = value;
      target.updatedAt = now;
      const type = typeof types === "string" ? types : types[field];
      event(type, target, { [field]: before }, { [field]: value }, actor);
    }
  }

  function moveToEnd(target, changes) {
    const next = { ...target, ...changes };
    const bucket = bucketFor(next, at);
    const queue = orderedTasks(state, bucket, at).filter((item) => item.id !== target.id);
    return queue.length ? queue.at(-1).position + 1 : 0;
  }

  function checkpoint(details) {
    requireCondition(session, "Start a task before saving a checkpoint.");
    requireCondition(details.progress.trim() || details.nextAction.trim(), "Enter your progress or next action.");
    const target = requireRecord(state.tasks, session.taskId);
    const entry = {
      id: makeId(), taskId: target.id, sessionId: session.id, review: target.review, at: now,
      progress: details.progress.trim(), nextAction: details.nextAction.trim(),
      context: details.context.trim(), reason: details.reason.trim(),
    };
    state.checkpoints.push(entry);
    event("checkpoint.created", target, null, entry);
  }

  function closeSession(reason) {
    const target = requireRecord(state.tasks, session.taskId);
    const before = { ...session };
    session.endedAt = now < session.startedAt ? session.startedAt : now;
    session.durationMs = Date.parse(session.endedAt) - Date.parse(session.startedAt);
    session.reason = reason;
    const type = reason === "suspended" || reason === "switched" ? "execution.suspended" : "execution.finished";
    event(type, target, before, session);
  }

  function changeDependency(details, previous = null) {
    const ids = [...new Set(details.taskIds)];
    requireCondition(ids.length, "Choose at least one task this dependency blocks.");
    for (const id of ids) {
      const target = requireRecord(state.tasks, id);
      requireCondition(previous?.taskIds.includes(id) || outstanding(target), "Only outstanding tasks can be newly blocked.");
      requireCondition(previous?.resolvedAt || activeSession(state)?.taskId !== id,
        "Suspend the active task before linking a blocker.");
    }

    const before = previous ? structuredClone(previous) : null;
    const dependency = previous ?? { id: makeId(), resolvedAt: null, resolution: "", createdAt: now };
    Object.assign(dependency, {
      title: details.title.trim(), owner: details.owner.trim(), context: details.context.trim(),
      expectedDate: details.expectedDate, references: details.references, taskIds: ids,
    });
    const changed = !before || JSON.stringify(dependency) !== JSON.stringify(before);
    if (!changed) return;
    dependency.updatedAt = now;
    if (!previous) state.dependencies.push(dependency);
    const metadata = ({ taskIds, ...rest }) => rest;
    for (const id of new Set([...(before?.taskIds ?? []), ...ids])) {
      const type = !ids.includes(id) ? "dependency.unlinked"
        : !before?.taskIds.includes(id) ? "dependency.linked" : "dependency.updated";
      event(type, requireRecord(state.tasks, id), before ? metadata(before) : null, metadata(dependency));
    }
  }

  switch (command) {
    case "captureInbox": {
      requireCondition(typeof input.title === "string" && input.title.trim() && input.title.length <= 500, "Enter an item up to 500 characters.");
      state.inbox.push({ id: makeId(), title: input.title.trim(), createdAt: now });
      break;
    }
    case "dismissInbox": {
      const item = requireRecord(state.inbox, input.id);
      state.inbox.splice(state.inbox.indexOf(item), 1);
      break;
    }
    case "triageInbox": {
      const item = requireRecord(state.inbox, input.id);
      const commands = { task: "saveTask", followup: "saveTask", dependency: "saveDependency", project: "saveProject" };
      requireCondition(Object.hasOwn(commands, input.kind), "Choose an item type.");
      execute(state, commands[input.kind], input.fields, at, makeId);
      state.inbox.splice(state.inbox.indexOf(item), 1);
      break;
    }
    case "saveProject": {
      const existing = input.id ? requireRecord(state.projects, input.id) : null;
      const fields = { name: input.name.trim(), context: input.context.trim(), references: input.references };
      if (existing) Object.assign(existing, fields, { updatedAt: now });
      else state.projects.push({ id: makeId(), ...fields, archived: false, createdAt: now, updatedAt: now });
      break;
    }
    case "archiveProject": {
      const project = requireRecord(state.projects, input.id);
      requireCondition(project.archived || !state.tasks.some((item) => item.projectId === project.id && outstanding(item)),
        "Move, complete, or archive this project’s outstanding tasks first.");
      project.archived = !project.archived;
      project.updatedAt = now;
      break;
    }
    case "reorderProject": {
      const project = requireRecord(state.projects, input.id);
      requireCondition(!project.archived, "Archived projects are not in the Projects card.");
      const projects = state.projects.filter((item) => !item.archived);
      const index = projects.findIndex((item) => item.id === project.id);
      const other = index + input.direction;
      if (other < 0 || other >= projects.length) break;
      const firstIndex = state.projects.indexOf(project);
      const secondIndex = state.projects.indexOf(projects[other]);
      [state.projects[firstIndex], state.projects[secondIndex]] =
        [state.projects[secondIndex], state.projects[firstIndex]];
      break;
    }
    case "reorderProjectLink": {
      const project = requireRecord(state.projects, input.projectId);
      const index = Number.isSafeInteger(input.index) ? input.index : -1;
      requireCondition(index >= 0 && index < project.references.length, "This link is no longer available.");
      const other = index + input.direction;
      if (other < 0 || other >= project.references.length) break;
      [project.references[index], project.references[other]] =
        [project.references[other], project.references[index]];
      project.updatedAt = now;
      break;
    }
    case "saveTask": {
      const project = requireRecord(state.projects, input.projectId);
      requireCondition(!project.archived || task?.projectId === project.id, "Choose an active project.");
      const fields = {
        projectId: project.id, title: input.title.trim(), context: input.context.trim(), references: input.references,
        type: input.type, date: input.date, dueDate: input.dueDate, reviewDependencyId: input.reviewDependencyId,
      };
      requireCondition(fields.type !== "follow-up" || fields.date, "Choose a scheduled date for the follow-up.");
      if (input.id) {
        requireCondition(task, "This task is no longer available.");
        if (fields.date !== task.date || fields.type !== task.type) {
          if (bucketFor({ ...task, ...fields }, at) !== bucketFor(task, at)) {
            fields.position = moveToEnd(task, fields);
          }
        }
        // Reassignment is recorded under the new attribution before other edits.
        updateTask(task, fields, {
          projectId: "task.project_changed", title: "task.title_updated", context: "task.context_updated",
          references: "task.references_updated", type: "task.type_changed",
          date: !fields.date ? "task.unscheduled" : task.date ? "task.rescheduled" : "task.scheduled",
          dueDate: "task.due_date_changed", reviewDependencyId: "task.review_dependency_changed",
          position: "task.reordered",
        });
      } else {
        const created = {
          id: makeId(), ...fields, triage: input.triage, review: 0, completedAt: null,
          archived: false, createdAt: now, updatedAt: now,
        };
        created.position = moveToEnd(created, created);
        state.tasks.push(created);
        event("task.created", created, null, created);
      }
      break;
    }
    case "accept": {
      requireCondition(task && outstanding(task) && task.triage === "untriaged", "Only untriaged tasks can be accepted.");
      requireCondition(task.type !== "follow-up" || input.date, "Choose a scheduled date for the follow-up.");
      if (input.projectId) {
        const project = requireRecord(state.projects, input.projectId);
        requireCondition(!project.archived, "Choose an active project.");
        updateTask(task, { projectId: project.id }, "task.project_changed");
      }
      if (input.context !== undefined) updateTask(task, { context: input.context.trim() }, "task.context_updated");
      updateTask(task, { date: input.date }, input.date ? (task.date ? "task.rescheduled" : "task.scheduled") : "task.unscheduled");
      updateTask(task, { position: moveToEnd(task, {}), triage: "accepted" }, {
        position: "task.reordered", triage: "task.accepted",
      });
      break;
    }
    case "dismiss":
    case "returnToIntake": {
      requireCondition(task && outstanding(task) && session?.taskId !== task.id, "Suspend the task before changing its intake state.");
      const type = command === "returnToIntake" ? "task.returned_to_intake"
        : task.type === "follow-up" ? "task.cancelled" : "task.dismissed";
      updateTask(task, { triage: command === "dismiss" ? "dismissed" : "untriaged" }, type);
      break;
    }
    case "archive": {
      requireCondition(task && session?.taskId !== task.id, "Suspend this task before archiving it.");
      if (task.archived && !task.completedAt && task.triage !== "dismissed") {
        requireCondition(!requireRecord(state.projects, task.projectId).archived, "Restore the project before restoring this task.");
      }
      updateTask(task, { archived: !task.archived }, task.archived ? "task.restored" : "task.archived");
      break;
    }
    case "reopen": {
      requireCondition(task && (task.completedAt || task.triage === "dismissed"), "Only completed or dismissed work can be reopened.");
      requireCondition(!requireRecord(state.projects, task.projectId).archived, "Restore the project before reopening this task.");
      updateTask(task, { completedAt: null, triage: "accepted", review: task.review + 1 }, "task.reopened");
      break;
    }
    case "reorder": {
      requireCondition(task && outstanding(task) && task.triage === "accepted", "This task is not in the queue.");
      const bucket = bucketFor(task, at);
      const queue = orderedTasks(state, bucket, at);
      const index = queue.findIndex((item) => item.id === task.id);
      const other = index + input.direction;
      if (other < 0 || other >= queue.length) break;
      [queue[index], queue[other]] = [queue[other], queue[index]];
      queue.forEach((item, position) => {
        if (position === item.position) return;
        const before = item.position;
        item.position = position;
        item.updatedAt = now;
        event("task.reordered", item, { bucket, position: before }, { bucket, position });
      });
      break;
    }
    case "start": {
      requireCondition(task && outstanding(task) && task.triage === "accepted" && !blockersFor(state, task.id).length,
        "Only accepted, unblocked tasks can be started.");
      requireCondition(task.id !== session?.taskId, "This task is already active.");
      const resumed = execution(state, task) === "Suspended";
      if (session) {
        requireCondition(input.previousSessionId === session.id && input.checkpoint, "Confirm which task to suspend before switching.");
        checkpoint(input.checkpoint);
        closeSession("switched");
      } else {
        requireCondition(!input.previousSessionId, "The active session has changed.");
      }
      const next = {
        id: makeId(), taskId: task.id, review: task.review, startedAt: now,
        endedAt: null, durationMs: null, reason: null,
      };
      state.sessions.push(next);
      event(resumed ? "execution.resumed" : "execution.started", task, null, next);
      break;
    }
    case "checkpoint":
    case "suspend": {
      requireCondition(session?.id === input.sessionId && session, "The active session has changed.");
      checkpoint(input.checkpoint);
      if (command === "suspend") {
        closeSession("suspended");
        if (input.dependency) {
          const existing = input.dependency.id ? requireRecord(state.dependencies, input.dependency.id) : null;
          requireCondition(!existing?.resolvedAt, "Select an unresolved dependency.");
          changeDependency(existing
            ? { ...existing, taskIds: [...existing.taskIds, session.taskId] }
            : { ...input.dependency, taskIds: [session.taskId] }, existing);
        }
      }
      break;
    }
    case "complete": {
      requireCondition(task && outstanding(task) && task.triage === "accepted", "Only accepted outstanding tasks can be completed.");
      if (session?.taskId === task.id) {
        if (input.checkpoint?.progress.trim() || input.checkpoint?.nextAction.trim()) checkpoint(input.checkpoint);
        closeSession("completed");
      }
      if (task.type === "follow-up") event("follow_up.reviewed", task, null, { date: task.date });
      updateTask(task, { completedAt: now }, "task.completed");
      break;
    }
    case "repeatReview": {
      requireCondition(task && outstanding(task) && task.triage === "accepted" && task.type === "follow-up" && input.date,
        "An outstanding follow-up needs a new review date.");
      requireCondition(input.date > localDate(at), "Choose a future review date.");
      if (session?.taskId === task.id) closeSession("reviewed");
      event("follow_up.reviewed", task, null, { date: task.date, note: input.note.trim() });
      const changes = { date: input.date, review: task.review + 1 };
      updateTask(task, { ...changes, position: moveToEnd(task, changes) }, "follow_up.rescheduled");
      break;
    }
    case "saveDependency": {
      changeDependency(input, input.id ? requireRecord(state.dependencies, input.id) : null);
      break;
    }
    case "resolveDependency":
    case "reopenDependency": {
      const dependency = requireRecord(state.dependencies, input.id);
      const resolving = command === "resolveDependency";
      if (Boolean(dependency.resolvedAt) === resolving) break;
      requireCondition(resolving || !dependency.taskIds.includes(session?.taskId), "Suspend the active task before reopening this blocker.");
      const before = { resolvedAt: dependency.resolvedAt, resolution: dependency.resolution };
      dependency.resolvedAt = resolving ? now : null;
      dependency.resolution = resolving ? input.resolution.trim() : "";
      dependency.updatedAt = now;
      for (const id of dependency.taskIds) {
        event(resolving ? "dependency.resolved" : "dependency.reopened", requireRecord(state.tasks, id), before,
          { dependencyId: dependency.id, resolvedAt: dependency.resolvedAt, resolution: dependency.resolution });
      }
      break;
    }
    case "correctDuration": {
      const entry = requireRecord(state.sessions, input.id);
      requireCondition(entry.endedAt && Number.isSafeInteger(input.durationMs) && input.durationMs >= 0 && input.reason.trim(),
        "Enter a valid duration and a correction reason for a closed session.");
      if (entry.durationMs === input.durationMs) break;
      const before = entry.durationMs;
      entry.durationMs = input.durationMs;
      event("execution.reconciled", requireRecord(state.tasks, entry.taskId), { sessionId: entry.id, durationMs: before },
        { sessionId: entry.id, durationMs: entry.durationMs, reason: input.reason.trim() });
      break;
    }
    case "expire": {
      const today = localDate(at);
      for (const target of state.tasks) {
        if (outstanding(target) && target.type === "standard" && target.date && target.date < today) {
          updateTask(target, { date: null, position: moveToEnd(target, { date: null }) },
            { date: "task.expired", position: "task.reordered" }, "system");
        }
      }
      break;
    }
    case "saveScratch":
      state.scratchPad = input.text;
      break;
    default:
      throw new Error("Unknown application command.");
  }
  return state;
}

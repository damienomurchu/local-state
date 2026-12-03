export const SCHEMA_VERSION = 3;
export const BACKUP_BYTES = 64_000_000;
export const BUCKETS = {
  today: "Today", tomorrow: "Tomorrow", week: "This week",
  next: "Next week", later: "Later", unscheduled: "Unscheduled",
};

export function createDefaultState() {
  return {
    schemaVersion: SCHEMA_VERSION, projects: [], tasks: [], dependencies: [],
    sessions: [], checkpoints: [], events: [], meetings: [], scratchPad: "",
  };
}

export function localDate(at = new Date()) {
  return [String(at.getFullYear()).padStart(4, "0"), at.getMonth() + 1, at.getDate()]
    .map((part) => String(part).padStart(2, "0")).join("-");
}

export function bucketFor(task, at = new Date()) {
  const today = localDate(at);
  if (!task.date || (task.date < today && task.type === "standard")) return "unscheduled";
  if (task.date <= today) return "today";
  const futureDay = (offset) => new Date(at.getFullYear(), at.getMonth(), at.getDate() + offset);
  if (task.date === localDate(futureDay(1))) return "tomorrow";
  const daysUntilSunday = (7 - at.getDay()) % 7;
  if (task.date <= localDate(futureDay(daysUntilSunday))) return "week";
  return task.date <= localDate(futureDay(daysUntilSunday + 7)) ? "next" : "later";
}

export function outstanding(task) {
  return !task.archived && !task.completedAt && task.triage !== "dismissed";
}

export function orderedTasks(state, bucket, at) {
  return state.tasks.filter((task) => outstanding(task) && task.triage === "accepted" && bucketFor(task, at) === bucket)
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
}

export function blockersFor(state, taskId) {
  return state.dependencies.filter((dependency) => !dependency.resolvedAt && dependency.taskIds.includes(taskId));
}

export function activeSession(state) {
  return state.sessions.find((session) => session.endedAt === null);
}

export function execution(state, task) {
  if (task.completedAt) return "Completed";
  if (activeSession(state)?.taskId === task.id) return "Active";
  return state.sessions.some((session) => session.taskId === task.id && session.review === task.review) ? "Suspended" : "";
}

export function elapsed(state, taskId, at = Date.now()) {
  return state.sessions.reduce((total, session) => {
    if (session.taskId !== taskId) return total;
    return total + (session.durationMs ?? Math.max(0, at - Date.parse(session.startedAt)));
  }, 0);
}

export function latestCheckpoint(state, task) {
  return state.checkpoints.findLast((checkpoint) => checkpoint.taskId === task.id && checkpoint.review === task.review);
}

export function safeWebUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function invalid(field) {
  throw new Error(`Invalid or unsupported ${field}.`);
}

function record(value, fields, name) {
  if (!value || Object.getPrototypeOf(value) !== Object.prototype ||
      Object.keys(value).length !== Object.keys(fields).length) invalid(name);
  return Object.fromEntries(Object.entries(fields).map(([key, check]) => [
    key, check(Object.hasOwn(value, key) ? value[key] : undefined, `${name}.${key}`),
  ]));
}

const text = (max, required = false) => (value, name) =>
  typeof value === "string" && value.length <= max && (!required || value.trim()) ? value : invalid(name);
const list = (max, check) => (value, name) =>
  Array.isArray(value) && value.length <= max ? value.map((item) => check(item, name)) : invalid(name);
const oneOf = (...values) => (value, name) => values.includes(value) ? value : invalid(name);
const nullable = (check) => (value, name) => value === null ? null : check(value, name);
const integer = (value, name) => Number.isSafeInteger(value) && value >= 0 ? value : invalid(name);
const id = text(100, true);
const title = text(500, true);
const notes = text(4_000);
const timestamp = (value, name) => typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value ? value : invalid(name);
const date = (value, name) => {
  if (typeof value !== "string") invalid(name);
  timestamp(`${value}T00:00:00.000Z`, name);
  return value;
};
const link = (value, name) => typeof value === "string" && value.length <= 2_000 && safeWebUrl(value) ? value : invalid(name);
const references = list(25, (value, name) => record(value, { label: title, url: link }, name));
const lifecycle = { archived: oneOf(true, false), createdAt: timestamp, updatedAt: timestamp };
const projectFields = { id, name: title, context: notes, references, ...lifecycle };
const taskFields = {
  id, projectId: id, title, context: notes, references, type: oneOf("standard", "follow-up"),
  triage: oneOf("untriaged", "accepted", "dismissed"), date: nullable(date), dueDate: nullable(date),
  position: integer, review: integer, completedAt: nullable(timestamp), reviewDependencyId: nullable(id), ...lifecycle,
};
const dependencyFields = {
  id, title, owner: text(500), context: notes, references, taskIds: list(10_000, id),
  expectedDate: nullable(date), resolvedAt: nullable(timestamp), resolution: notes,
  createdAt: timestamp, updatedAt: timestamp,
};
const sessionFields = {
  id, taskId: id, review: integer, startedAt: timestamp, endedAt: nullable(timestamp), durationMs: nullable(integer),
  reason: oneOf(null, "suspended", "switched", "completed", "reviewed"),
};
const checkpointFields = {
  id, taskId: id, sessionId: id, review: integer, at: timestamp,
  progress: notes, nextAction: notes, context: notes, reason: notes,
};
const meetingFields = {
  id, title, date, time: text(20), notes, url: nullable(link), projectId: nullable(id), createdAt: timestamp, updatedAt: timestamp,
};
const eventPayload = (value, name) => {
  const encoded = text(2_000_000, true)(value, name);
  let parsed;
  try { parsed = JSON.parse(encoded); } catch { return invalid(name); }
  if (!parsed || Object.getPrototypeOf(parsed) !== Object.prototype ||
      Object.keys(parsed).length !== 2 || !Object.hasOwn(parsed, "before") || !Object.hasOwn(parsed, "after")) invalid(name);
  validateEventValue(parsed.before, name);
  validateEventValue(parsed.after, name);
  return encoded;
};

function validateEventValue(value, name, depth = 0) {
  if (value === null || typeof value === "boolean" ||
      (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) ||
      (typeof value === "string" && value.length <= 4_000)) return;
  if (depth >= 6) invalid(name);
  if (Array.isArray(value) && value.length <= 10_000) {
    for (const item of value) validateEventValue(item, name, depth + 1);
    return;
  }
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    const entries = Object.entries(value);
    if (entries.length <= 25 && entries.every(([key]) => /^[a-zA-Z][a-zA-Z0-9]{0,40}$/u.test(key) &&
        !["constructor", "prototype"].includes(key))) {
      for (const [, item] of entries) validateEventValue(item, name, depth + 1);
      return;
    }
  }
  invalid(name);
}

const eventFields = {
  id, sequence: integer, taskId: id, projectId: id, type: (value, name) =>
    typeof value === "string" && /^(task|dependency|execution|checkpoint|follow_up)\.[a-z_]{1,60}$/u.test(value) ? value : invalid(name),
  at: timestamp, correlationId: id, actor: oneOf("user", "system"), version: oneOf(1), payload: eventPayload,
};

const collection = (max, fields) => list(max, (item, name) => record(item, fields, name));

export function validateState(value) {
  const state = record(value, {
    schemaVersion: oneOf(SCHEMA_VERSION), projects: collection(1_000, projectFields),
    tasks: collection(10_000, taskFields), dependencies: collection(10_000, dependencyFields),
    sessions: collection(100_000, sessionFields), checkpoints: collection(100_000, checkpointFields),
    events: collection(200_000, eventFields), meetings: collection(10_000, meetingFields), scratchPad: text(50_000),
  }, "state");
  const collections = [state.projects, state.tasks, state.dependencies, state.sessions, state.checkpoints, state.events];
  for (const items of collections) {
    if (new Set(items.map((item) => item.id)).size !== items.length) invalid("duplicate record identifier");
  }
  const projects = new Map(state.projects.map((project) => [project.id, project]));
  const tasks = new Map(state.tasks.map((task) => [task.id, task]));
  const dependencies = new Map(state.dependencies.map((dependency) => [dependency.id, dependency]));
  const sessions = new Map(state.sessions.map((session) => [session.id, session]));
  const projectIds = new Set(state.projects.map((project) => project.id));
  for (const task of state.tasks) {
    if (!projects.has(task.projectId) || (task.type === "follow-up" && !task.date) ||
        (task.reviewDependencyId && (task.type !== "follow-up" || !dependencies.has(task.reviewDependencyId)))) invalid("task relationships");
  }
  for (const meeting of state.meetings) {
    if (meeting.projectId && !projectIds.has(meeting.projectId)) invalid("meeting project relationship");
  }
  const blocked = new Set();
  for (const dependency of state.dependencies) {
    if (!dependency.taskIds.length || new Set(dependency.taskIds).size !== dependency.taskIds.length ||
        dependency.taskIds.some((taskId) => !tasks.has(taskId))) invalid("dependency links");
    if (!dependency.resolvedAt) {
      for (const taskId of dependency.taskIds) blocked.add(taskId);
    }
  }
  let openCount = 0;
  for (const session of state.sessions) {
    const task = tasks.get(session.taskId);
    const open = session.endedAt === null;
    if (!task || session.review > task.review ||
        (open ? session.durationMs !== null || session.reason !== null
          : session.durationMs === null || !session.reason || session.endedAt < session.startedAt)) invalid("session");
    if (open && (++openCount > 1 || !outstanding(task) || task.triage !== "accepted" ||
        session.review !== task.review || blocked.has(task.id))) invalid("active session");
  }
  for (const checkpoint of state.checkpoints) {
    const session = sessions.get(checkpoint.sessionId);
    if (!session || session.taskId !== checkpoint.taskId || session.review !== checkpoint.review ||
        (!checkpoint.progress.trim() && !checkpoint.nextAction.trim())) invalid("checkpoint");
  }
  state.events.forEach((event, index) => {
    if (event.sequence !== index + 1 || !tasks.has(event.taskId) || !projects.has(event.projectId)) invalid("journal sequence or attribution");
  });
  return state;
}

export function migrateState(value) {
  if (value?.schemaVersion !== 2) return value;
  return { ...value, schemaVersion: SCHEMA_VERSION, meetings: [] };
}

function encodeBackup(state) {
  const raw = JSON.stringify({ product: "local-state", formatVersion: 2, exportedAt: new Date().toISOString(), state });
  if (new TextEncoder().encode(raw).byteLength > BACKUP_BYTES) invalid("backup size");
  return raw;
}

export function createBackup(state) {
  return encodeBackup(validateState(state));
}

export function prepareStateForSave(state) {
  const validated = validateState(state);
  // Keep the durable workspace within the same bound as the restore format.
  encodeBackup(validated);
  return validated;
}

export function parseBackup(raw) {
  if (new TextEncoder().encode(raw).byteLength > BACKUP_BYTES) invalid("backup size");
  let value;
  try { value = JSON.parse(raw); } catch { throw new Error("Backup is not valid JSON."); }
  return record(value, {
    product: oneOf("local-state"), formatVersion: oneOf(2), exportedAt: timestamp,
    state: (value, name) => validateState(migrateState(value), name),
  }, "backup").state;
}

export function journalJsonl(state) {
  return state.events.map((event) => JSON.stringify({ ...event, payload: JSON.parse(event.payload) })).join("\n") +
    (state.events.length ? "\n" : "");
}

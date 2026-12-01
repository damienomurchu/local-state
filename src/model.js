export const SCHEMA_VERSION = 1;
export const BUCKETS = ["today", "tomorrow", "week", "next", "unscheduled"];
export const BUCKET_LABELS = {
  today: "Today",
  tomorrow: "Tomorrow",
  week: "This week",
  next: "Next week",
  unscheduled: "Unscheduled",
};

const LIMITS = Object.freeze({
  backupBytes: 2_000_000,
  tasks: 10_000,
  actions: 10_000,
  projects: 1_000,
  title: 500,
  details: 2_000,
  scratch: 50_000,
  contextFields: 50,
  contextValue: 2_000,
});

export function createDefaultState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    tasks: [],
    actions: [],
    projects: [],
    scratchPad: "",
    timer: {
      mode: "down",
      status: "idle",
      label: "",
      durationMs: 25 * 60_000,
      elapsedMs: 0,
      startedAt: null,
    },
    settings: { selectedBucket: "today", selectedProjectId: null },
  };
}

export function makeId() {
  return crypto.randomUUID();
}

export function nowIso() {
  return new Date().toISOString();
}

export function parseCapture(raw) {
  const tokens = raw.trim().split(/\s+/u);
  let type = "task";
  let bucket = "today";
  const kept = [];
  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (lower === "@assigned") type = "assigned";
    else if (lower === "@waiting") type = "waiting";
    else if (lower === "!today") bucket = "today";
    else if (lower === "!tomorrow") bucket = "tomorrow";
    else if (lower === "!week") bucket = "week";
    else if (lower === "!next") bucket = "next";
    else if (lower === "!unscheduled") bucket = "unscheduled";
    else kept.push(token);
  }
  return { text: kept.join(" "), type, bucket };
}

export function timerElapsed(timer, at = Date.now()) {
  const running = timer.status === "running" && timer.startedAt ? Math.max(0, at - Date.parse(timer.startedAt)) : 0;
  return Math.max(0, timer.elapsedMs + running);
}

export function timerRemaining(timer, at = Date.now()) {
  return Math.max(0, timer.durationMs - timerElapsed(timer, at));
}

export function validateState(value) {
  const root = plainObject(value, "state");
  exactKeys(root, ["schemaVersion", "tasks", "actions", "projects", "scratchPad", "timer", "settings"], "state");
  integer(root.schemaVersion, "schemaVersion", 1, SCHEMA_VERSION);
  const tasks = array(root.tasks, "tasks", LIMITS.tasks).map(validateTask);
  const actions = array(root.actions, "actions", LIMITS.actions).map(validateAction);
  const projects = array(root.projects, "projects", LIMITS.projects).map(validateProject);
  uniqueIds([...tasks, ...actions, ...projects]);
  const scratchPad = text(root.scratchPad, "scratchPad", LIMITS.scratch, true);
  const timer = validateTimer(root.timer);
  const settings = validateSettings(root.settings, projects);
  return { schemaVersion: root.schemaVersion, tasks, actions, projects, scratchPad, timer, settings };
}

function validateTask(value, index) {
  const item = plainObject(value, `tasks[${index}]`);
  exactKeys(item, ["id", "title", "details", "bucket", "completedAt", "archived", "position", "priority", "createdAt", "updatedAt"], `tasks[${index}]`);
  return {
    id: id(item.id, `tasks[${index}].id`),
    title: text(item.title, `tasks[${index}].title`, LIMITS.title),
    details: text(item.details, `tasks[${index}].details`, LIMITS.details, true),
    bucket: oneOf(item.bucket, BUCKETS, `tasks[${index}].bucket`),
    completedAt: nullableIso(item.completedAt, `tasks[${index}].completedAt`),
    archived: bool(item.archived, `tasks[${index}].archived`),
    position: integer(item.position, `tasks[${index}].position`, 0, 1_000_000),
    priority: nullableInteger(item.priority, `tasks[${index}].priority`, 0, 2),
    createdAt: iso(item.createdAt, `tasks[${index}].createdAt`),
    updatedAt: iso(item.updatedAt, `tasks[${index}].updatedAt`),
  };
}

function validateAction(value, index) {
  const item = plainObject(value, `actions[${index}]`);
  exactKeys(item, ["id", "kind", "description", "person", "followUpDate", "archived", "createdAt", "updatedAt"], `actions[${index}]`);
  return {
    id: id(item.id, `actions[${index}].id`),
    kind: oneOf(item.kind, ["assigned", "waiting"], `actions[${index}].kind`),
    description: text(item.description, `actions[${index}].description`, LIMITS.title),
    person: text(item.person, `actions[${index}].person`, LIMITS.title, true),
    followUpDate: nullableDate(item.followUpDate, `actions[${index}].followUpDate`),
    archived: bool(item.archived, `actions[${index}].archived`),
    createdAt: iso(item.createdAt, `actions[${index}].createdAt`),
    updatedAt: iso(item.updatedAt, `actions[${index}].updatedAt`),
  };
}

function validateProject(value, index) {
  const item = plainObject(value, `projects[${index}]`);
  exactKeys(item, ["id", "name", "color", "summary", "fields", "archived", "position", "createdAt", "updatedAt"], `projects[${index}]`);
  const fields = array(item.fields, `projects[${index}].fields`, LIMITS.contextFields).map((field, fieldIndex) => {
    const entry = plainObject(field, `projects[${index}].fields[${fieldIndex}]`);
    exactKeys(entry, ["label", "value"], `projects[${index}].fields[${fieldIndex}]`);
    return { label: text(entry.label, "field label", LIMITS.title), value: text(entry.value, "field value", LIMITS.contextValue, true) };
  });
  if (typeof item.color !== "string" || !/^#[0-9a-f]{6}$/iu.test(item.color)) throw new Error(`projects[${index}].color is invalid.`);
  return {
    id: id(item.id, `projects[${index}].id`),
    name: text(item.name, `projects[${index}].name`, LIMITS.title),
    color: item.color,
    summary: text(item.summary, `projects[${index}].summary`, LIMITS.details, true),
    fields,
    archived: bool(item.archived, `projects[${index}].archived`),
    position: integer(item.position, `projects[${index}].position`, 0, 1_000_000),
    createdAt: iso(item.createdAt, `projects[${index}].createdAt`),
    updatedAt: iso(item.updatedAt, `projects[${index}].updatedAt`),
  };
}

function validateTimer(value) {
  const timer = plainObject(value, "timer");
  exactKeys(timer, ["mode", "status", "label", "durationMs", "elapsedMs", "startedAt"], "timer");
  return {
    mode: oneOf(timer.mode, ["up", "down"], "timer.mode"),
    status: oneOf(timer.status, ["idle", "running", "paused"], "timer.status"),
    label: text(timer.label, "timer.label", LIMITS.title, true),
    durationMs: integer(timer.durationMs, "timer.durationMs", 60_000, 8 * 60 * 60_000),
    elapsedMs: integer(timer.elapsedMs, "timer.elapsedMs", 0, 365 * 24 * 60 * 60_000),
    startedAt: nullableIso(timer.startedAt, "timer.startedAt"),
  };
}

function validateSettings(value, projects) {
  const settings = plainObject(value, "settings");
  exactKeys(settings, ["selectedBucket", "selectedProjectId"], "settings");
  const selectedProjectId = settings.selectedProjectId === null ? null : id(settings.selectedProjectId, "settings.selectedProjectId");
  return {
    selectedBucket: oneOf(settings.selectedBucket, BUCKETS, "settings.selectedBucket"),
    selectedProjectId: projects.some((project) => project.id === selectedProjectId && !project.archived) ? selectedProjectId : null,
  };
}

export function createBackup(state) {
  return {
    product: "local-state",
    formatVersion: 1,
    exportedAt: nowIso(),
    state: validateState(state),
  };
}

export function parseBackup(raw) {
  if (new TextEncoder().encode(raw).byteLength > LIMITS.backupBytes) throw new Error("Backup is larger than 2 MB.");
  let value;
  try { value = JSON.parse(raw); } catch { throw new Error("Backup is not valid JSON."); }
  const backup = plainObject(value, "backup");
  exactKeys(backup, ["product", "formatVersion", "exportedAt", "state"], "backup");
  if (backup.product !== "local-state" && backup.product !== "daybook") throw new Error("This is not a Local State backup.");
  integer(backup.formatVersion, "formatVersion", 1, 1);
  iso(backup.exportedAt, "exportedAt");
  return validateState(backup.state);
}

export function safeWebUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch { return null; }
}

function plainObject(value, name) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) throw new Error(`${name} must be an object.`);
  return value;
}
function exactKeys(value, allowed, name) {
  for (const key of Object.keys(value)) if (!allowed.includes(key)) throw new Error(`${name} contains an unsupported field.`);
  for (const key of allowed) if (!(key in value)) throw new Error(`${name}.${key} is missing.`);
}
function array(value, name, max) { if (!Array.isArray(value) || value.length > max) throw new Error(`${name} is invalid.`); return value; }
function text(value, name, max, empty = false) { if (typeof value !== "string" || value.length > max || (!empty && !value.trim())) throw new Error(`${name} is invalid.`); return value; }
function bool(value, name) { if (typeof value !== "boolean") throw new Error(`${name} is invalid.`); return value; }
function integer(value, name, min, max) { if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${name} is invalid.`); return value; }
function nullableInteger(value, name, min, max) { return value === null ? null : integer(value, name, min, max); }
function oneOf(value, options, name) { if (!options.includes(value)) throw new Error(`${name} is invalid.`); return value; }
function id(value, name) { return text(value, name, 100); }
function iso(value, name) { if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) throw new Error(`${name} is invalid.`); return value; }
function nullableIso(value, name) { return value === null ? null : iso(value, name); }
function nullableDate(value, name) { if (value === null) return null; if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) throw new Error(`${name} is invalid.`); return value; }
function uniqueIds(items) { const ids = new Set(); for (const item of items) { if (ids.has(item.id)) throw new Error("Record identifiers must be unique."); ids.add(item.id); } }

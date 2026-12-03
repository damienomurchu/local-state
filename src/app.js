import {
  BACKUP_BYTES, BUCKETS, activeSession, blockersFor, bucketFor, createBackup, createDefaultState, elapsed,
  execution, journalJsonl, latestCheckpoint, localDate, migrateState, orderedTasks, outstanding, parseBackup, safeWebUrl,
} from "./model.js";
import { execute } from "./commands.js";
import { loadState, saveState } from "./storage.js";

const $ = (selector) => document.querySelector(selector);
const dialog = $("#dialog");
const form = $("#dialog-form");
const scratch = $("#scratch-pad");
const formContent = $("#dialog-content");
const formActions = $("#dialog-actions");
const formError = $("#dialog-error");
const meetingsRail = $("#meetings-rail");

let state;
let pending = Promise.resolve();
let selectedBucket = "today";
let workspaceId = null;
let expanded = false;
let meetingsExpanded = false;
let currentDay;
let noticeTimer;
let scratchTimer;
let scratchRevision = 0;
let savedRevision = 0;
let submitDialog;
let dialogReturnFocus;

boot().catch((error) => notice(error.message, true));

async function boot() {
  state = migrateState(await loadState());
  if (!state.meetings) state.meetings = [];
  scratch.value = state.scratchPad;
  bindEvents();
  render();
  await rollDate();
  setInterval(() => {
    renderClock();
    if (localDate() !== currentDay) void rollDate();
  }, 1000);

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./service-worker.js")
      .catch(() => notice("Offline installation is unavailable in this browser.", true));
  }
}

function enqueue(operation) {
  const result = pending.then(operation);
  pending = result.catch(() => {});
  return result;
}

function mutate(command, input, { redraw = true } = {}) {
  return enqueue(async () => {
    const at = new Date();
    const next = structuredClone(state);
    if (command !== "expire") execute(next, "expire", {}, at);
    execute(next, command, input, at);
    if (command === "saveTask" || command === "accept" || command === "reopen" || command === "archive") {
      execute(next, "expire", {}, at);
    }
    if (command === "expire" && next.events.length === state.events.length) return;
    await saveState(next);
    state = next;
    if (redraw) render();
  });
}

function run(command, input) {
  return mutate(command, input).catch((error) => notice(error.message, true));
}

async function rollDate() {
  currentDay = localDate();
  $("#today-label").textContent = new Intl.DateTimeFormat(undefined, {
    weekday: "long", day: "numeric", month: "long",
  }).format(new Date());
  await run("expire");
  render();
}

function bindEvents() {
  $("#open-capture").onclick = openFromButton(capture);
  $("#open-settings").onclick = openFromButton(settings);
  $("#manage-projects").onclick = openFromButton(manageProjects);
  $("#toggle-tasks").onclick = toggleTasks;
  $("#toggle-meetings").onclick = toggleMeetings;
  $("#collapse-meetings").onclick = toggleMeetings;
  $("#add-meeting").onclick = () => meetingDialog();
  $("#import-data").onchange = importBackup;

  scratch.oninput = () => {
    scratchRevision += 1;
    $("#notes-status").textContent = "Saving…";
    clearTimeout(scratchTimer);
    scratchTimer = setTimeout(saveVisibleScratch, 300);
  };
  scratch.onblur = saveVisibleScratch;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveVisibleScratch();
    else if (currentDay !== localDate()) void rollDate();
  });

  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    const key = dialogReturnFocus?.dataset.focusKey;
    const replacement = key && findFocusControl(key);
    const original = dialogReturnFocus?.isConnected && dialogReturnFocus !== document.body ? dialogReturnFocus : null;
    const focus = replacement || original || $("#open-capture");
    focus?.focus({ preventScroll: true });
  });
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (!submitDialog || form.dataset.saving) return;
    form.dataset.saving = "true";
    const submit = formActions.querySelector("[type=submit]");
    submit.disabled = true;
    formError.hidden = true;
    try {
      await submitDialog();
      dialog.close();
    } catch (error) {
      formError.textContent = error.message;
      formError.hidden = false;
    } finally {
      submit.disabled = false;
      delete form.dataset.saving;
    }
  };
  dialog.addEventListener("cancel", (event) => {
    if (form.dataset.saving) event.preventDefault();
  });

  document.addEventListener("keydown", (event) => {
    if (event.isComposing || event.defaultPrevented) return;
    if (dialog.open) {
      if (submitDialog && !form.dataset.saving && (event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        form.requestSubmit();
      }
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      capture();
    } else if (event.key === "Escape" && expanded) {
      event.preventDefault();
      toggleTasks();
      $("#toggle-tasks").focus();
    }
  });
}

function openFromButton(action) {
  return (event) => {
    event.currentTarget.focus({ preventScroll: true });
    action();
  };
}

function closeDialog() {
  if (!form.dataset.saving) dialog.close();
}

function saveVisibleScratch() {
  void flushScratch().catch(() => {});
}

function flushScratch() {
  clearTimeout(scratchTimer);
  const revision = scratchRevision;
  if (revision === savedRevision) return Promise.resolve();
  return mutate("saveScratch", { text: scratch.value }, { redraw: false }).then(() => {
    savedRevision = revision;
    if (revision === scratchRevision) $("#notes-status").textContent = "Autosaved";
  }).catch((error) => {
    if (revision === scratchRevision) $("#notes-status").textContent = "Not saved";
    notice(error.message, true);
    throw error;
  });
}

function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(label, action, { key, fallback, kind = "button", disabled = false, accessible } = {}) {
  const node = element("button", label, kind);
  node.type = "button";
  node.disabled = disabled;
  node.onclick = () => {
    node.focus({ preventScroll: true });
    action();
  };
  if (key) node.dataset.focusKey = key;
  if (fallback) node.dataset.focusFallback = fallback;
  if (accessible) node.setAttribute("aria-label", accessible);
  return node;
}

function notice(message, error = false) {
  const node = $("#notice");
  clearTimeout(noticeTimer);
  node.hidden = false;
  node.textContent = message;
  node.classList.toggle("is-error", error);
  if (!error) noticeTimer = setTimeout(() => { node.hidden = true; }, 2500);
}

function listInto(container, values, row, emptyMessage) {
  container.replaceChildren(...values.map(row));
  if (!values.length) container.append(element("p", emptyMessage, "empty-state"));
}

function rowButton(title, subtitle, action, key) {
  const node = button("", action, { key, kind: "record-button" });
  node.append(element("span", title, "record-title"));
  if (subtitle) node.append(element("span", subtitle, "muted"));
  return node;
}

function render() {
  const { focusKey, focusFallback } = document.activeElement?.dataset ?? {};
  renderObjective();
  const project = state.projects.find((item) => item.id === workspaceId && !item.archived);
  $("#dashboard").hidden = Boolean(project);
  $("#workspace").hidden = !project;
  if (project) renderWorkspace(project);
  else renderDashboard();
  if (focusKey) {
    const control = findFocusControl(focusKey);
    if (control && !control.disabled) control.focus({ preventScroll: true });
    else if (focusFallback) findFocusControl(focusFallback)?.focus({ preventScroll: true });
  }
}

function findFocusControl(key) {
  return document.querySelector(`[data-focus-key="${CSS.escape(key)}"]`);
}

function renderClock() {
  const live = activeSession(state);
  $("#timer-display").textContent = duration(live ? elapsed(state, live.taskId) : 0);
}

function renderObjective() {
  const live = activeSession(state);
  const content = $("#objective-content");
  $("#objective").classList.toggle("is-active", Boolean(live));
  renderClock();
  if (!live) {
    content.replaceChildren(element("p", "No active task. Start or resume a task from a task list.", "muted"));
    return;
  }
  const task = state.tasks.find((item) => item.id === live.taskId);
  const title = rowButton(task.title, projectName(task.projectId), () => taskDetail(task.id), "objective-task");
  const controls = element("div", "", "actions");
  controls.append(
    button("Checkpoint", () => checkpointDialog("checkpoint"), { key: "objective-checkpoint" }),
    button("Suspend", () => checkpointDialog("suspend"), { key: "objective-suspend" }),
    button("Done", () => completeDialog(task), { key: "objective-done", kind: "button primary" }),
  );
  content.replaceChildren(title, controls);
}

function projectName(id) {
  return state.projects.find((project) => project.id === id)?.name ?? "";
}

function renderDashboard() {
  const projects = state.projects.filter((project) => !project.archived);
  listInto($("#projects-list"), projects,
    (project) => rowButton(project.name, "", () => showWorkspace(project.id), `project-${project.id}`), "No projects yet.");
  listInto($("#intake-list"), state.tasks.filter((task) => outstanding(task) && task.triage === "untriaged"),
    (task) => rowButton(task.title, projectName(task.projectId), () => taskDetail(task.id), `intake-${task.id}`), "Inbox is clear.");
  const today = localDate();
  const future = state.tasks.filter((task) => outstanding(task) && task.type === "follow-up" && task.date > today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.position - b.position);
  listInto($("#follow-up-list"), future,
    (task) => rowButton(task.title, displayDate(task.date), () => taskDetail(task.id), `follow-up-${task.id}`), "No future follow-ups.");
  listInto($("#dependency-list"), state.dependencies.filter((dependency) => !dependency.resolvedAt && affected(dependency).length),
    (dependency) => rowButton(dependency.title, blockerSummary(dependency), () => dependencyDetail(dependency.id),
      `dependency-${dependency.id}`), "Nothing blocking work.");
  renderQueue();
  renderMeetings();
}

function renderMeetings() {
  $("#dashboard").classList.toggle("meetings-open", meetingsExpanded);
  meetingsRail.classList.toggle("is-expanded", meetingsExpanded);
  meetingsRail.classList.toggle("is-collapsed", !meetingsExpanded);
  $("#toggle-meetings").setAttribute("aria-label", meetingsExpanded ? "Collapse meetings" : "Expand meetings");
  const meetings = [...(state.meetings ?? [])].sort((a, b) =>
    `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`) || a.title.localeCompare(b.title));
  listInto($("#meetings-list"), meetings, meetingRow, "No meetings saved.");
}

function toggleMeetings() {
  meetingsExpanded = !meetingsExpanded;
  renderMeetings();
  (meetingsExpanded ? $("#add-meeting") : $("#toggle-meetings")).focus();
}

function meetingRow(meeting) {
  const row = element("div", "", "meeting-row");
  const title = rowButton(meeting.title, [displayDate(meeting.date), meeting.time].filter(Boolean).join(" · "),
    () => meetingDialog(meeting), `meeting-${meeting.id}`);
  row.append(title);
  if (meeting.projectId) row.append(element("span", projectName(meeting.projectId), "muted meeting-project"));
  return row;
}

function renderQueue() {
  const options = { ...BUCKETS, suspended: "Suspended" };
  const tabs = $("#bucket-tabs");
  tabs.replaceChildren(...Object.entries(options).map(([id, label]) => {
    const control = button(label, () => {
      selectedBucket = id;
      render();
    }, { kind: "tab", key: `bucket-${id}` });
    control.setAttribute("aria-pressed", String(selectedBucket === id));
    return control;
  }));
  const items = selectedBucket === "suspended"
    ? state.tasks.filter((task) => outstanding(task) && task.triage === "accepted" && execution(state, task) === "Suspended")
      .sort((a, b) => a.position - b.position)
    : orderedTasks(state, selectedBucket);
  $("#task-count").textContent = `${items.length} outstanding`;
  listInto($("#task-list"), items, (task, index) => taskRow(task, {
    reorder: selectedBucket !== "suspended", index, count: items.length,
  }), "No tasks in this view.");
}

function taskRow(task, { reorder = false, index, count } = {}) {
  const row = element("div", "", "task-row");
  const info = element("div", "", "task-info");
  info.append(rowButton(task.title, projectName(task.projectId), () => taskDetail(task.id), `task-${task.id}`));
  const labels = element("div", "", "labels");
  const status = execution(state, task);
  const blockers = blockersFor(state, task.id);
  if (task.triage === "untriaged") labels.append(element("span", "Untriaged", "badge"));
  if (status) labels.append(element("span", status, `badge ${status.toLowerCase()}`));
  if (task.type === "follow-up") {
    labels.append(element("span", "Follow-up", "badge"));
    if (task.date < localDate()) labels.append(element("span", "Overdue", "badge suspended"));
  }
  if (blockers.length) labels.append(element("span", "Blocked", "badge blocked"));
  if (task.date) labels.append(element("span", displayDate(task.date), "muted"));
  if (labels.childElementCount) info.append(labels);
  row.append(info);
  const actions = element("div", "", "actions task-actions");
  if (task.triage === "accepted" && status !== "Active") {
    if (blockers.length) actions.append(button("Blockers", () => taskDetail(task.id), { kind: "text-button" }));
    else actions.append(startButton(task));
  }
  if (reorder) {
    for (const [direction, glyph, disabled] of [[-1, "↑", !index], [1, "↓", index === count - 1]]) {
      actions.append(button(glyph, () => run("reorder", { id: task.id, direction }), {
        kind: "icon-button", key: `order-${task.id}-${direction}`, fallback: `task-${task.id}`, disabled,
        accessible: `Move ${task.title} ${direction < 0 ? "up" : "down"}`,
      }));
    }
  }
  row.append(actions);
  return row;
}

function toggleTasks() {
  expanded = !expanded;
  $("#dashboard").classList.toggle("is-expanded", expanded);
  $("#toggle-tasks").textContent = expanded ? "Restore" : "Expand";
  $("#toggle-tasks").setAttribute("aria-label", expanded ? "Restore dashboard (Escape)" : "Expand tasks");
}

function showWorkspace(id) {
  workspaceId = id;
  render();
  (id ? $("#workspace-heading") : $("#projects-list button"))?.focus();
}

function renderWorkspace(project) {
  const heading = element("h2", project.name);
  heading.id = "workspace-heading";
  heading.tabIndex = -1;
  const header = element("div", "", "panel-heading");
  header.append(button("‹ Dashboard", () => showWorkspace(null)), heading,
    button("Edit project", () => projectDialog(project), { key: "edit-project" }));
  const body = element("div", "", "workspace-body");
  if (project.context) body.append(element("p", project.context, "prose"));
  appendLinks(body, project.references, project);
  const items = state.tasks.filter((task) => task.projectId === project.id && outstanding(task))
    .sort((a, b) => a.position - b.position || a.title.localeCompare(b.title));
  const tasks = element("div");
  listInto(tasks, items, (task) => taskRow(task), "No outstanding tasks.");
  const dependencies = state.dependencies.filter((dependency) => !dependency.resolvedAt &&
    affected(dependency).some((task) => task.projectId === project.id));
  const dependencyList = element("div");
  listInto(dependencyList, dependencies,
    (dependency) => rowButton(dependency.title, blockerSummary(dependency),
      () => dependencyDetail(dependency.id), `workspace-dependency-${dependency.id}`), "No active dependencies.");
  $("#workspace").replaceChildren(header, body, element("h3", "Outstanding tasks"), tasks,
    element("h3", "Dependencies"), dependencyList);
}

function affected(dependency) {
  return state.tasks.filter((task) => dependency.taskIds.includes(task.id) && outstanding(task));
}

function blockerSummary(dependency) {
  const count = affected(dependency).length;
  return [dependency.owner, `Blocks ${count} ${count === 1 ? "task" : "tasks"}`].filter(Boolean).join(" · ");
}

function appendLinks(container, references, project = null) {
  if (!references.length) return;
  const list = element("ul", "", "references");
  for (const [index, reference] of references.entries()) {
    const url = safeWebUrl(reference.url);
    if (!url) continue;
    const item = element("li");
    const link = element("a", reference.label);
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    const actions = element("span", "", "actions link-actions");
    if (project) {
      for (const [direction, glyph, disabled] of [[-1, "↑", !index], [1, "↓", index === references.length - 1]]) {
        actions.append(button(glyph, () => run("reorderProjectLink", {
          projectId: project.id, index, direction,
        }), {
          kind: "icon-button", key: `project-link-order-${project.id}-${index}-${direction}`,
          fallback: `edit-project`, disabled,
          accessible: `Move ${reference.label} ${direction < 0 ? "up" : "down"}`,
        }));
      }
    }
    item.append(link);
    if (project) item.append(actions);
    list.append(item);
  }
  container.append(list);
}

function duration(ms) {
  const seconds = Math.floor(ms / 1000);
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  if (!parts[0]) parts.shift();
  return parts.map((value) => String(value).padStart(2, "0")).join(":");
}

function displayDate(date) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(`${date}T12:00:00`));
}

function showDialog(title, build, { label = "Save", submit, headerAction } = {}) {
  if (form.dataset.saving) return;
  if (!dialog.open) dialogReturnFocus = document.activeElement;
  $("#dialog-heading").textContent = title;
  $("#dialog-header-actions").replaceChildren(headerAction ?? document.createDocumentFragment());
  formError.hidden = true;
  formContent.replaceChildren();
  formActions.replaceChildren();
  submitDialog = null;
  build(formContent);
  if (submit) {
    submitDialog = submit;
    formActions.append(button("Cancel", closeDialog));
    const save = element("button", label, "button primary");
    save.type = "submit";
    formActions.append(save);
  }
  if (!dialog.open) dialog.showModal();
  (formContent.querySelector("[data-initial-focus]") ?? formContent.querySelector("input, textarea, select, button, a") ?? $("#dialog-header-actions button")).focus();
}

function field(parent, label, { type = "text", value = "", required = false, max = 500, options } = {}) {
  const wrapper = element("label", "", "field");
  wrapper.append(element("span", label));
  const input = element(options ? "select" : type === "textarea" ? "textarea" : "input");
  if (options) {
    for (const [key, name] of options) {
      const option = element("option", name);
      option.value = key;
      input.append(option);
    }
  } else if (type !== "textarea") {
    input.type = type;
  }
  if (type === "text" || type === "textarea") input.maxLength = max;
  input.required = required;
  input.value = value ?? "";
  wrapper.append(input);
  parent.append(wrapper);
  return input;
}

function readFields(fields) {
  return Object.fromEntries(Object.entries(fields).map(([key, control]) => [key, control.value]));
}

function referenceEditor(parent, existing = []) {
  const group = element("fieldset", "", "reference-editor");
  group.append(element("legend", "Named references"));
  const list = element("div", "", "form-content");
  const add = button("Add link", () => append({ label: "", url: "" }, true), { kind: "text-button" });
  group.append(list, add);
  parent.append(group);
  const rows = new Set();

  function append(reference, focus = false) {
    if (rows.size >= 25) return;
    const row = element("div", "", "reference-row");
    const label = field(row, "Link name", { value: reference.label, required: true });
    const url = field(row, "HTTP(S) URL", { value: reference.url, max: 2000, required: true });
    const fields = { label, url };
    rows.add(fields);
    row.append(button("Remove", () => {
      rows.delete(fields);
      row.remove();
      add.disabled = false;
      add.focus();
    }, { kind: "text-button", accessible: "Remove reference" }));
    list.append(row);
    add.disabled = rows.size >= 25;
    if (focus) label.focus();
  }

  for (const reference of existing) append(reference);
  return () => [...rows].map((fields) => {
    const reference = readFields(fields);
    if (!safeWebUrl(reference.url.trim())) throw new Error("Use an HTTP or HTTPS address for each link.");
    return { label: reference.label.trim(), url: reference.url.trim() };
  });
}

function projectOptions(id = null) {
  return [["", "Choose a project"], ...state.projects.filter((project) => !project.archived || project.id === id)
    .map((project) => [project.id, project.name])];
}

function capture() {
  let kind;
  let read;
  showDialog("Add item", (body) => {
    kind = field(body, "Type", { options: [
      ["standard", "Task"], ["follow-up", "Follow-up"], ["dependency", "Blocking dependency"], ["project", "Project"],
    ], value: "standard" });
    const fields = element("div", "", "form-content");
    body.append(fields);
    function rebuild() {
      fields.replaceChildren();
      if (kind.value === "project") read = projectFields(fields);
      else if (kind.value === "dependency") read = dependencyFields(fields);
      else read = taskFields(fields, { projectId: workspaceId, type: kind.value });
    }
    rebuild();
    fields.querySelector("input")?.setAttribute("data-initial-focus", "");
    kind.onchange = rebuild;
  }, {
    label: "Create",
    submit: () => mutate({ project: "saveProject", dependency: "saveDependency" }[kind.value] ?? "saveTask", read()),
  });
}

function projectFields(parent, project = {}) {
  const fields = {
    name: field(parent, "Project name", { value: project.name, required: true }),
    context: field(parent, "Project context", { type: "textarea", value: project.context, max: 4000 }),
  };
  const references = referenceEditor(parent, project.references);
  return () => ({ ...readFields(fields), id: project.id, references: references() });
}

function projectDialog(project) {
  let read;
  showDialog(project ? "Edit project" : "New project", (body) => { read = projectFields(body, project); },
    { submit: () => mutate("saveProject", read()) });
}

function meetingDialog(meeting = {}) {
  let read;
  showDialog(meeting.id ? "Edit meeting" : "New meeting", (body) => {
    const fields = {
      title: field(body, "Meeting title", { value: meeting.title, required: true }),
      date: field(body, "Date", { type: "date", value: meeting.date || localDate(), required: true }),
      time: field(body, "Time (optional)", { value: meeting.time }),
      projectId: field(body, "Project (optional)", { options: [["", "No project"], ...projectOptions()], value: meeting.projectId }),
      url: field(body, "Meeting link (optional)", { value: meeting.url, max: 2_000 }),
      notes: field(body, "Notes (optional)", { type: "textarea", value: meeting.notes, max: 4_000 }),
    };
    read = () => ({ id: meeting.id, ...readFields(fields), date: fields.date.value, projectId: fields.projectId.value,
      url: fields.url.value, notes: fields.notes.value });
  }, { submit: async () => {
    const details = read();
    if (details.url && !safeWebUrl(details.url.trim())) throw new Error("Use an HTTP or HTTPS address for the meeting link.");
    await mutate("saveMeeting", details);
  }});
}

function manageProjects() {
  const newProject = button("", () => projectDialog(), { kind: "icon-button", accessible: "New project" });
  newProject.append(element("span", "+", "plus-icon"));
  showDialog("Manage projects", (body) => {
    const list = element("div");
    body.append(list);

    function renderRows() {
      const active = state.projects.filter((project) => !project.archived);
      list.replaceChildren(...state.projects.map((project) => {
        const row = element("div", "", "management-row");
        const actions = element("div", "", "actions");
        if (!project.archived) {
          const index = active.findIndex((item) => item.id === project.id);
          for (const [direction, glyph, disabled] of [[-1, "↑", !index], [1, "↓", index === active.length - 1]]) {
            actions.append(button(glyph, () => run("reorderProject", { id: project.id, direction })
              .then(renderRows), {
                kind: "icon-button", key: `manage-project-order-${project.id}-${direction}`,
                fallback: `manage-project-${project.id}`, disabled,
                accessible: `Move ${project.name} ${direction < 0 ? "up" : "down"}`,
              }));
          }
        }
        actions.append(button(project.archived ? "Restore" : "Archive", () => {
          confirmAction(project.archived ? "Restore project" : "Archive project", project.name,
            "Confirm", "archiveProject", { id: project.id });
        }));
        row.append(rowButton(project.name, project.archived ? "Archived" : "", () => projectDialog(project),
          `manage-project-${project.id}`), actions);
        return row;
      }));
    }

    renderRows();
  }, { headerAction: newProject });
}

function taskFields(parent, task) {
  const title = field(parent, "Task title", { value: task.title, required: true });
  const projectId = field(parent, "Project", {
    options: projectOptions(task.projectId), value: task.projectId, required: true,
  });
  const type = task.id ? field(parent, "Type", {
    options: [["standard", "Task"], ["follow-up", "Follow-up"]], value: task.type,
  }) : null;
  const triage = task.id ? null : field(parent, "Intake", {
    options: [["accepted", "Accept into Tasks"], ["untriaged", "Assigned to me (untriaged)"]], value: "accepted",
  });
  const date = field(parent, "Scheduled date", { type: "date", value: task.date });
  const dueDate = field(parent, "External due date (optional)", { type: "date", value: task.dueDate });
  const context = field(parent, "Task context", { type: "textarea", value: task.context, max: 4000 });
  const references = referenceEditor(parent, task.references);
  const kind = () => type?.value ?? task.type;
  date.required = kind() === "follow-up";
  if (type) type.onchange = () => { date.required = kind() === "follow-up"; };
  if (projectOptions(task.projectId).length === 1) {
    parent.prepend(button("Create a project first", () => projectDialog(), { kind: "text-button" }));
  }
  return () => ({
    id: task.id, title: title.value, projectId: projectId.value, type: kind(), triage: triage?.value,
    date: date.value || null, dueDate: dueDate.value || null, context: context.value, references: references(),
    reviewDependencyId: kind() === "follow-up" ? task.reviewDependencyId ?? null : null,
  });
}

function editTask(task) {
  let read;
  showDialog("Edit task", (body) => { read = taskFields(body, task); }, {
    submit: () => mutate("saveTask", read()),
  });
}

function taskDetail(id) {
  const task = state.tasks.find((item) => item.id === id);
  const status = execution(state, task);
  const checkpoint = latestCheckpoint(state, task);
  const blockers = blockersFor(state, id);
  showDialog(task.title, (body) => {
    const labels = [projectName(task.projectId), status, task.archived ? "Archived" : "",
      task.triage === "accepted" ? "" : task.triage === "untriaged" ? "Untriaged" : "Dismissed"];
    if (task.date) labels.push(`Scheduled ${displayDate(task.date)}`);
    if (task.dueDate) labels.push(`Due ${displayDate(task.dueDate)}`);
    if (task.type === "follow-up" && outstanding(task) && task.date < localDate()) labels.push("Overdue");
    const lastSession = state.sessions.findLast((session) => session.taskId === id);
    if (lastSession) labels.push(`${duration(elapsed(state, id))} invested`);
    if (status === "Suspended" && lastSession?.endedAt) {
      labels.push(`Suspended ${new Date(lastSession.endedAt).toLocaleString()}`);
    }
    body.append(element("p", labels.filter(Boolean).join(" · "), "muted"));
    if (task.context) body.append(element("p", task.context, "prose"));
    appendLinks(body, task.references);
    if (checkpoint) {
      const summary = element("div", "", "detail-block");
      for (const [label, value] of [["Last checkpoint", checkpoint.progress], ["Next action", checkpoint.nextAction],
        ["Additional context", checkpoint.context], ["Suspension reason", checkpoint.reason]]) {
        if (value) summary.append(element("h3", label), element("p", value, "prose"));
      }
      body.append(summary);
    }
    if (blockers.length) {
      body.append(element("h3", "Blockers"));
      for (const blocker of blockers) body.append(rowButton(blocker.title, blocker.owner, () => dependencyDetail(blocker.id)));
    }
    const reviewed = state.dependencies.find((dependency) => dependency.id === task.reviewDependencyId);
    if (reviewed) {
      body.append(rowButton(reviewed.title, reviewed.resolvedAt ? "Resolved dependency" : "Related dependency",
        () => dependencyDetail(reviewed.id)));
    }
    const actions = element("div", "", "actions");
    actions.append(button("Edit task", () => editTask(task)));
    if (outstanding(task)) {
      if (task.triage === "untriaged") actions.append(button("Triage", () => triageDialog(task), { kind: "button primary" }));
      else {
        if (status !== "Active" && !blockers.length) actions.append(startButton(task));
        actions.append(button(status === "Active" ? "Done" : "Mark complete", () => completeDialog(task)));
        if (task.type === "follow-up") actions.append(button("Record review & reschedule", () => repeatReview(task)));
        if (status !== "Active") actions.append(button("Return to intake", () =>
          confirmAction("Return to intake", task.title, "Return", "returnToIntake", { id })));
      }
      if (status !== "Active") actions.append(button(task.type === "follow-up" ? "Cancel follow-up" : "Dismiss",
        () => confirmAction(task.type === "follow-up" ? "Cancel follow-up" : "Dismiss task",
          task.title, "Confirm", "dismiss", { id })));
    } else if (task.completedAt || task.triage === "dismissed") {
      actions.append(button("Reopen", () => confirmAction("Reopen task", task.title, "Reopen", "reopen", { id })));
    }
    if (status !== "Active") actions.append(button(task.archived ? "Restore" : "Archive",
      () => confirmAction(task.archived ? "Restore task" : "Archive task", task.title, "Confirm", "archive", { id })));
    if (state.sessions.some((session) => session.taskId === id && session.endedAt)) {
      actions.append(button("Correct session time", () => correctDuration(task)));
    }
    body.append(actions);
  });
}

function confirmAction(title, description, label, command, input) {
  showDialog(title, (body) => body.append(element("p", description, "prose")), {
    label, submit: () => mutate(command, input),
  });
}

function triageDialog(task) {
  let project;
  let date;
  let context;
  showDialog("Triage task", (body) => {
    body.append(element("p", task.title, "prose"));
    project = field(body, "Project", { options: projectOptions(task.projectId), value: task.projectId, required: true });
    context = field(body, "Context", { type: "textarea", value: task.context, max: 4000 });
    date = field(body, "Scheduled date", { type: "date", value: task.date, required: task.type === "follow-up" });
    if (task.type === "standard") body.append(element("p", "Leave the date empty to accept as Unscheduled.", "muted"));
    appendLinks(body, task.references);
  }, { label: "Accept", submit: () => mutate("accept", { id: task.id, projectId: project.value, context: context.value, date: date.value || null }) });
}

function startButton(task) {
  const label = execution(state, task) === "Suspended" ? "Resume" : "Start";
  return button(label, () => {
    if (activeSession(state)) checkpointDialog("switch", task);
    else if (dialog.open) confirmAction(`${label} task`, task.title, label, "start", { id: task.id });
    else void run("start", { id: task.id });
  }, { key: `start-${task.id}`, fallback: `task-${task.id}` });
}

function checkpointFields(parent, entry, reason = false) {
  const values = {
    progress: field(parent, "Where have you got to?", { type: "textarea", value: entry?.progress, max: 4000 }),
    nextAction: field(parent, "What is your next move?", { type: "textarea", value: entry?.nextAction, max: 4000 }),
    context: field(parent, "Additional context (optional)", { type: "textarea", value: entry?.context, max: 4000 }),
  };
  if (reason) values.reason = field(parent, "Suspension reason (optional)", { value: entry?.reason });
  return () => ({ reason: "", ...readFields(values) });
}

function checkpointDialog(mode, target) {
  const session = activeSession(state);
  if (!session) return;
  const task = state.tasks.find((item) => item.id === session.taskId);
  let read;
  let readDependency;
  const titles = { checkpoint: "Create checkpoint", suspend: "Suspend objective", switch: "Switch objective" };
  const labels = { checkpoint: "Save checkpoint", suspend: "Save & suspend", switch: "Suspend & switch" };
  showDialog(titles[mode], (body) => {
    body.append(element("p", `${task.title} · ${projectName(task.projectId)} · ${duration(elapsed(state, task.id))}`, "muted"));
    if (target) body.append(element("p", `Next objective: ${target.title}`, "prose"));
    read = checkpointFields(body, latestCheckpoint(state, task), mode !== "checkpoint");
    if (mode === "suspend") {
      const select = field(body, "Blocking dependency (optional)", {
        options: [["", "None"], ["new", "Create a dependency"], ...state.dependencies.filter((item) => !item.resolvedAt)
          .map((item) => [item.id, item.title])],
      });
      const fields = element("div", "", "form-content");
      body.append(fields);
      let readNew;
      select.onchange = () => {
        fields.replaceChildren();
        if (select.value === "new") readNew = dependencyFields(fields, {}, false);
      };
      readDependency = () => select.value === "new" ? readNew() : select.value ? { id: select.value } : null;
    }
  }, {
    label: labels[mode],
    submit: () => mode === "switch"
      ? mutate("start", { id: target.id, previousSessionId: session.id, checkpoint: read() })
      : mutate(mode, { sessionId: session.id, checkpoint: read(), dependency: readDependency?.() }),
  });
}

function completeDialog(task) {
  let finalNote;
  showDialog("Complete task", (body) => {
    body.append(element("p", task.title, "prose"));
    if (activeSession(state)?.taskId === task.id) {
      finalNote = field(body, "Final note (optional)", { type: "textarea", max: 4000 });
    }
  }, {
    label: "Done",
    submit: () => mutate("complete", {
      id: task.id, checkpoint: finalNote ? { progress: finalNote.value, nextAction: "", context: "", reason: "" } : null,
    }),
  });
}

function repeatReview(task) {
  let date;
  let note;
  showDialog("Record review & reschedule", (body) => {
    body.append(element("p", task.title, "prose"));
    date = field(body, "Next review date", { type: "date", required: true });
    note = field(body, "Review notes", { type: "textarea", max: 4000 });
  }, { label: "Save review", submit: () => mutate("repeatReview", { id: task.id, date: date.value, note: note.value }) });
}

function dependencyFields(parent, dependency = {}, withTasks = true) {
  const fields = {
    title: field(parent, "Dependency title", { value: dependency.title, required: true }),
    owner: field(parent, "Owner (optional)", { value: dependency.owner }),
    context: field(parent, "Context", { type: "textarea", value: dependency.context, max: 4000 }),
    expectedDate: field(parent, "Expected resolution (optional)", { type: "date", value: dependency.expectedDate }),
  };
  const choices = [];
  if (withTasks) {
    const box = element("fieldset", "", "checkbox-list");
    box.append(element("legend", "Tasks this dependency blocks"));
    const items = state.tasks.filter((item) => dependency.taskIds?.includes(item.id) ||
      (outstanding(item) && item.id !== activeSession(state)?.taskId));
    if (!items.length) box.append(element("p", "Create a task before adding a blocker.", "muted"));
    for (const task of items) {
      const label = element("label");
      const check = element("input");
      check.type = "checkbox";
      check.value = task.id;
      check.checked = dependency.taskIds?.includes(task.id) ?? false;
      label.append(check, element("span", `${task.title} · ${projectName(task.projectId)}`));
      box.append(label);
      choices.push(check);
    }
    parent.append(box);
  }
  const references = referenceEditor(parent, dependency.references);
  return () => ({
    ...readFields(fields), id: dependency.id, expectedDate: fields.expectedDate.value || null, references: references(),
    taskIds: choices.filter((choice) => choice.checked).map((choice) => choice.value),
  });
}

function dependencyDetail(id) {
  const dependency = state.dependencies.find((item) => item.id === id);
  showDialog(dependency.title, (body) => {
    const details = [dependency.owner, dependency.resolvedAt ? "Resolved" : blockerSummary({ ...dependency, owner: "" })];
    if (dependency.expectedDate) details.push(`Expected ${displayDate(dependency.expectedDate)}`);
    body.append(element("p", details.filter(Boolean).join(" · "), "muted"));
    if (dependency.context) body.append(element("p", dependency.context, "prose"));
    if (dependency.resolution) body.append(element("p", dependency.resolution, "prose"));
    appendLinks(body, dependency.references);
    body.append(element("h3", dependency.resolvedAt ? "Related tasks" : "Blocking"));
    for (const task of state.tasks.filter((item) => dependency.taskIds.includes(item.id))) {
      body.append(rowButton(task.title, projectName(task.projectId), () => taskDetail(task.id)));
    }
    const reviews = state.tasks.filter((item) => item.reviewDependencyId === id && outstanding(item));
    if (reviews.length) body.append(element("h3", dependency.resolvedAt ? "Follow-ups to review or cancel" : "Follow-ups"));
    for (const task of reviews) {
      body.append(rowButton(task.title, displayDate(task.date), () => taskDetail(task.id)));
    }
    const actions = element("div", "", "actions");
    actions.append(button("Edit dependency", () => {
      let read;
      showDialog("Edit dependency", (editor) => { read = dependencyFields(editor, dependency); },
        { submit: () => mutate("saveDependency", read()) });
    }));
    if (dependency.resolvedAt) {
      actions.append(button("Reopen dependency", () => confirmAction("Reopen dependency", dependency.title,
        "Reopen", "reopenDependency", { id })));
    } else {
      actions.append(button("Schedule follow-up", () => scheduleReview(dependency)),
        button("Resolve", () => resolveDependency(dependency), { kind: "button primary" }));
    }
    body.append(actions);
  });
}

function resolveDependency(dependency) {
  let resolution;
  showDialog("Resolve dependency", (body) => {
    body.append(element("p", dependency.title, "prose"));
    resolution = field(body, "Resolution notes (optional)", { type: "textarea", max: 4000 });
    const reviews = state.tasks.filter((task) => outstanding(task) && task.reviewDependencyId === dependency.id);
    if (reviews.length) {
      body.append(element("p", "Linked follow-ups remain scheduled. Review or cancel them explicitly.", "muted"));
      for (const task of reviews) body.append(rowButton(task.title, displayDate(task.date), () => taskDetail(task.id)));
    }
  }, {
    label: "Resolve",
    submit: () => mutate("resolveDependency", { id: dependency.id, resolution: resolution.value }).then(() => {
      if (state.tasks.some((task) => outstanding(task) && task.reviewDependencyId === dependency.id)) {
        notice("Dependency resolved. Linked follow-ups can be reviewed or cancelled in Settings.");
      }
    }),
  });
}

function scheduleReview(dependency) {
  let read;
  const task = affected(dependency)[0];
  showDialog("Schedule dependency follow-up", (body) => {
    read = taskFields(body, {
      type: "follow-up", title: `Review ${dependency.title}`.slice(0, 500),
      projectId: task?.projectId, reviewDependencyId: dependency.id,
    });
  }, { label: "Schedule", submit: () => mutate("saveTask", read()) });
}

function correctDuration(task) {
  let session;
  let seconds;
  let reason;
  const sessions = state.sessions.filter((item) => item.taskId === task.id && item.endedAt);
  showDialog("Correct session time", (body) => {
    session = field(body, "Session", { options: sessions.map((item) => [
      item.id, `${new Date(item.startedAt).toLocaleString()} · ${duration(item.durationMs)}`,
    ]), value: sessions.at(-1).id });
    seconds = field(body, "Correct duration (seconds)", { type: "number", required: true });
    seconds.min = 0;
    seconds.step = "0.001";
    session.onchange = () => { seconds.value = sessions.find((item) => item.id === session.value).durationMs / 1000; };
    session.onchange();
    reason = field(body, "Reason for correction", { required: true });
  }, {
    submit: () => mutate("correctDuration", { id: session.value, durationMs: Math.round(seconds.valueAsNumber * 1000), reason: reason.value }),
  });
}

function settings() {
  showDialog("Settings and archives", (body) => {
    const actions = element("div", "", "actions");
    actions.append(
      button("Export backup", () => void exportFile("backup")),
      button("Export activity (JSONL)", () => void exportFile("journal")),
      button("Import backup", () => $("#import-data").click()),
      button("Delete all data", resetDialog, { kind: "button danger" }),
    );
    body.append(actions, element("h3", "Completed, dismissed and archived tasks"));
    const archive = element("div");
    listInto(archive, state.tasks.filter((task) => !outstanding(task)),
      (task) => rowButton(task.title, projectName(task.projectId), () => taskDetail(task.id)), "No archived or finished work.");
    body.append(archive, element("h3", "Resolved and inactive dependencies"));
    const inactive = element("div");
    listInto(inactive, state.dependencies.filter((dependency) => dependency.resolvedAt || !affected(dependency).length),
      (dependency) => rowButton(dependency.title, dependency.resolvedAt ? "Resolved" : "No outstanding tasks",
        () => dependencyDetail(dependency.id)), "No inactive dependencies.");
    body.append(inactive);
  });
}

async function exportFile(kind) {
  try {
    await flushScratch();
    await pending;
    const backup = kind === "backup";
    const raw = backup ? createBackup(state) : journalJsonl(state);
    const url = URL.createObjectURL(new Blob([raw], { type: backup ? "application/json" : "application/x-ndjson" }));
    const link = element("a");
    link.href = url;
    link.download = `local-state-${kind}-${localDate()}.${backup ? "json" : "jsonl"}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    formError.textContent = error.message;
    formError.hidden = false;
  }
}

async function importBackup(event) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  try {
    if (file.size > BACKUP_BYTES) throw new Error("Backup exceeds the 64 MB limit.");
    const imported = parseBackup(await file.text());
    showDialog("Replace workspace from backup", (body) => {
      body.append(element("p", "This replaces all current data, including task history and notes. Export a backup first if you need to keep it."));
    }, { label: "Replace workspace", submit: () => replaceWorkspace(imported) });
  } catch (error) {
    formError.textContent = error.message;
    formError.hidden = false;
  }
}

function resetDialog() {
  showDialog("Delete all Local State data", (body) => {
    body.append(element("p", "This permanently removes the workspace, including sessions, activity, and notes."));
  }, { label: "Delete all data", submit: () => replaceWorkspace(createDefaultState()) });
}

function replaceWorkspace(next) {
  clearTimeout(scratchTimer);
  return enqueue(async () => {
    const replacement = execute(structuredClone(next), "expire");
    await saveState(replacement);
    state = replacement;
    workspaceId = null;
    selectedBucket = "today";
    scratch.value = state.scratchPad;
    savedRevision = scratchRevision;
    $("#notes-status").textContent = "Autosaved";
    render();
  });
}

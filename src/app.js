import {
  BUCKETS,
  BUCKET_LABELS,
  createBackup,
  createDefaultState,
  makeId,
  nowIso,
  parseBackup,
  parseCapture,
  safeWebUrl,
  timerElapsed,
  timerRemaining,
} from "./model.js";
import { deleteState, loadState, saveState } from "./storage.js";

const $ = (selector) => document.querySelector(selector);
const elements = {
  dashboardColumn: $(".dashboard-column"),
  greeting: $("#greeting"), todayLabel: $("#today-label"), notice: $("#notice"),
  priorityList: $("#priority-list"), priorityCount: $("#priority-count"),
  bucketTabs: $("#bucket-tabs"), taskList: $("#task-list"),
  assignedList: $("#assigned-list"), waitingList: $("#waiting-list"),
  projectTabs: $("#project-tabs"), projectDetail: $("#project-detail"),
  scratch: $("#scratch-pad"), notesStatus: $("#notes-status"),
  captureDialog: $("#capture-dialog"), captureForm: $("#capture-form"), captureText: $("#capture-text"),
  captureType: $("#capture-type"), captureBucket: $("#capture-bucket"), captureBucketLabel: $("#capture-bucket-label"),
  capturePersonLabel: $("#capture-person-label"), capturePerson: $("#capture-person"),
  captureDateLabel: $("#capture-date-label"), captureDate: $("#capture-date"), captureInterpretation: $("#capture-interpretation"),
  projectDialog: $("#project-dialog"), projectForm: $("#project-form"), projectId: $("#project-id"),
  projectName: $("#project-name"), projectColor: $("#project-color"), projectSummary: $("#project-summary"), contextFields: $("#context-fields"),
  settingsDialog: $("#settings-dialog"), archiveList: $("#archive-list"), importData: $("#import-data"),
  timerLabel: $("#timer-label"), timerDisplay: $("#timer-display"), timerMinutes: $("#timer-minutes"),
  timerDurationWrap: $("#timer-duration-wrap"), timerToggle: $("#timer-toggle"), timerStop: $("#timer-stop"),
};

let state;
let maximizedCardButton;
let scratchSaveTimer;
let noticeTimer;
let timerCompleting = false;
let editingActionId = null;

boot().catch((error) => fatal(error));

async function boot() {
  state = await loadState();
  populateStaticControls();
  bindEvents();
  render();
  setInterval(renderTimer, 250);
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./service-worker.js").catch(() => showNotice("Offline installation is unavailable in this browser.", true));
  }
}

function populateStaticControls() {
  for (const bucket of BUCKETS) elements.captureBucket.append(option(BUCKET_LABELS[bucket], bucket));
  const hour = new Date().getHours();
  elements.greeting.textContent = `${hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"}`;
  elements.todayLabel.textContent = `${new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date())} · Make room for what matters.`;
}

function bindEvents() {
  $("#open-capture").addEventListener("click", () => openCapture());
  $("#open-capture-bar").addEventListener("click", () => openCapture());
  document.querySelectorAll("[data-add='task']").forEach((button) => button.addEventListener("click", () => openCapture("task")));
  document.querySelectorAll("[data-add='action']").forEach((button) => button.addEventListener("click", () => openCapture("assigned")));
  $("#open-settings").addEventListener("click", () => { renderArchives(); elements.settingsDialog.showModal(); });
  $("#manage-projects").addEventListener("click", () => openProject());
  $("#add-context-field").addEventListener("click", () => addContextField());

  elements.captureText.addEventListener("input", interpretCapture);
  elements.captureType.addEventListener("change", updateCaptureControls);
  elements.captureBucket.addEventListener("change", updateCaptureControls);
  elements.captureForm.addEventListener("submit", handleCaptureSubmit);
  elements.projectForm.addEventListener("submit", handleProjectSubmit);

  elements.scratch.addEventListener("input", () => {
    elements.notesStatus.textContent = "Saving…";
    clearTimeout(scratchSaveTimer);
    scratchSaveTimer = setTimeout(saveScratch, 450);
  });

  document.querySelectorAll("[data-timer-mode]").forEach((button) => button.addEventListener("click", () => setTimerMode(button.dataset.timerMode)));
  elements.timerToggle.addEventListener("click", toggleTimer);
  elements.timerStop.addEventListener("click", stopTimer);
  $("#timer-reset").addEventListener("click", resetTimer);

  $("#export-data").addEventListener("click", exportBackup);
  elements.importData.addEventListener("change", importBackup);
  $("#delete-data").addEventListener("click", resetAllData);

  elements.dashboardColumn.querySelectorAll("[data-maximize]").forEach((button) => {
    button.addEventListener("click", () => toggleCardSize(button));
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && maximizedCardButton && !event.repeat && !$("dialog[open]")) {
      event.preventDefault();
      toggleCardSize(maximizedCardButton);
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      openCapture();
    }
  });
}

function toggleCardSize(button) {
  const panel = button.closest(".panel");
  const isMaximized = maximizedCardButton !== button;
  maximizedCardButton = isMaximized ? button : undefined;

  elements.dashboardColumn.classList.toggle("is-maximized", isMaximized);
  for (const card of elements.dashboardColumn.querySelectorAll(":scope > .panel")) {
    card.hidden = isMaximized && card !== panel;
  }

  const heading = document.getElementById(panel.getAttribute("aria-labelledby")).textContent;
  const label = isMaximized ? `Restore ${heading} (Escape)` : `Maximize ${heading}`;
  button.setAttribute("aria-label", label);
  button.title = label;
  button.textContent = isMaximized ? "↙" : "⛶";
  button.focus();
}

async function commit(change, options = {}) {
  try {
    const next = structuredClone(state);
    change(next);
    await saveState(next);
    state = next;
    if (options.render !== false) render();
    return true;
  } catch (error) {
    showNotice(messageOf(error), true);
    return false;
  }
}

function render() {
  renderPriorities();
  renderBucketTabs();
  renderTasks();
  renderActions();
  renderProjects();
  renderArchives();
  if (document.activeElement !== elements.scratch) elements.scratch.value = state.scratchPad;
  elements.timerLabel.value = state.timer.label;
  elements.timerMinutes.value = String(Math.round(state.timer.durationMs / 60_000));
  renderTimer();
}

function renderPriorities() {
  clear(elements.priorityList);
  const priorities = state.tasks.filter((task) => !task.archived && !task.completedAt && task.bucket === "today" && task.priority !== null).sort((a, b) => a.priority - b.priority);
  elements.priorityCount.textContent = `${priorities.length} of 3`;
  if (!priorities.length) return empty(elements.priorityList, "Choose up to three Today tasks as priorities.");
  priorities.forEach((task, index) => {
    const row = el("div", "priority-row");
    row.append(el("span", "priority-number", String(index + 1).padStart(2, "0")));
    const complete = button("○", "Complete priority", "icon-button");
    complete.addEventListener("click", () => toggleTask(task.id));
    row.append(complete, el("span", "priority-title", task.title));
    const controls = el("span", "inline-controls");
    const up = button("↑", "Move priority up", "tiny-button"); up.disabled = index === 0; up.addEventListener("click", () => movePriority(task.id, -1));
    const down = button("↓", "Move priority down", "tiny-button"); down.disabled = index === priorities.length - 1; down.addEventListener("click", () => movePriority(task.id, 1));
    controls.append(up, down); row.append(controls); elements.priorityList.append(row);
  });
}

function renderBucketTabs() {
  clear(elements.bucketTabs);
  for (const bucket of BUCKETS) {
    const count = state.tasks.filter((task) => !task.archived && task.bucket === bucket).length;
    const control = button(`${BUCKET_LABELS[bucket]} ${count}`, `Show ${BUCKET_LABELS[bucket]} tasks`, "tab");
    control.setAttribute("role", "tab");
    control.setAttribute("aria-selected", String(state.settings.selectedBucket === bucket));
    if (state.settings.selectedBucket === bucket) control.classList.add("is-active");
    control.addEventListener("click", () => commit((next) => { next.settings.selectedBucket = bucket; }));
    elements.bucketTabs.append(control);
  }
}

function renderTasks() {
  clear(elements.taskList);
  const tasks = state.tasks.filter((task) => !task.archived && task.bucket === state.settings.selectedBucket).sort((a, b) => a.position - b.position);
  if (!tasks.length) return empty(elements.taskList, `Nothing in ${BUCKET_LABELS[state.settings.selectedBucket]}.`);
  tasks.forEach((task, index) => elements.taskList.append(taskRow(task, index, tasks.length)));
}

function taskRow(task, index, count) {
  const row = el("div", `task-row${task.completedAt ? " is-complete" : ""}`);
  const checkbox = document.createElement("input"); checkbox.type = "checkbox"; checkbox.checked = Boolean(task.completedAt); checkbox.setAttribute("aria-label", `Complete ${task.title}`); checkbox.addEventListener("change", () => toggleTask(task.id));
  const body = el("div", "item-body"); body.append(el("strong", "", task.title)); if (task.details) body.append(el("span", "muted", task.details));
  const controls = el("div", "row-actions");
  const priority = button(task.priority === null ? "☆" : "★", task.priority === null ? "Make priority" : "Remove priority", "icon-button");
  priority.disabled = task.bucket !== "today" || Boolean(task.completedAt); priority.addEventListener("click", () => togglePriority(task.id));
  const move = document.createElement("select"); move.setAttribute("aria-label", `Move ${task.title}`); for (const bucket of BUCKETS) move.append(option(BUCKET_LABELS[bucket], bucket)); move.value = task.bucket; move.addEventListener("change", () => moveTask(task.id, move.value));
  const up = button("↑", "Move task up", "tiny-button"); up.disabled = index === 0; up.addEventListener("click", () => reorderTask(task.id, -1));
  const down = button("↓", "Move task down", "tiny-button"); down.disabled = index === count - 1; down.addEventListener("click", () => reorderTask(task.id, 1));
  const archive = button("Archive", `Archive ${task.title}`, "text-button"); archive.addEventListener("click", () => archiveRecord("tasks", task.id));
  controls.append(priority, move, up, down, archive); row.append(checkbox, body, controls); return row;
}

function renderActions() {
  renderActionList(elements.assignedList, "assigned");
  renderActionList(elements.waitingList, "waiting");
}

function renderActionList(container, kind) {
  clear(container);
  const actions = state.actions.filter((action) => !action.archived && action.kind === kind).sort((a, b) => (a.followUpDate ?? "9999").localeCompare(b.followUpDate ?? "9999"));
  if (!actions.length) return empty(container, kind === "assigned" ? "No assigned actions." : "Nothing waiting.");
  for (const action of actions) {
    const row = el("div", "action-row");
    const body = el("div", "item-body"); body.append(el("strong", "", action.description));
    const details = [action.person, action.followUpDate ? `Follow up ${formatDate(action.followUpDate)}` : ""].filter(Boolean).join(" · ");
    if (details) body.append(el("span", "muted", details));
    if (action.followUpDate && action.followUpDate <= localDate()) row.classList.add("is-due");
    const edit = button("Edit", `Edit ${action.description}`, "text-button"); edit.addEventListener("click", () => openCapture(action.kind, action));
    const archive = button("Archive", `Archive ${action.description}`, "text-button"); archive.addEventListener("click", () => archiveRecord("actions", action.id));
    row.append(body, edit, archive); container.append(row);
  }
}

function renderProjects() {
  const projects = state.projects.filter((project) => !project.archived).sort((a, b) => a.position - b.position);
  clear(elements.projectTabs); clear(elements.projectDetail);
  if (!projects.length) {
    empty(elements.projectDetail, "Add a project to keep its essential context close.");
    return;
  }
  const selected = projects.find((project) => project.id === state.settings.selectedProjectId) ?? projects[0];
  for (const project of projects) {
    const tab = button(project.name, `Show ${project.name}`, "tab"); tab.setAttribute("role", "tab"); tab.setAttribute("aria-selected", String(project.id === selected.id)); if (project.id === selected.id) tab.classList.add("is-active"); tab.addEventListener("click", () => selectProject(project.id)); elements.projectTabs.append(tab);
  }
  if (selected.summary) elements.projectDetail.append(el("p", "project-summary", selected.summary));
  const fields = el("dl", "context-list");
  for (const field of selected.fields) {
    fields.append(el("dt", "", field.label));
    const value = el("dd"); const url = safeWebUrl(field.value);
    if (url) { const link = el("a", "", field.value); link.href = url; link.target = "_blank"; link.rel = "noopener noreferrer"; value.append(link); } else value.textContent = field.value;
    fields.append(value);
  }
  elements.projectDetail.append(fields);
  const buttons = el("div", "project-actions");
  const edit = button("Edit project", `Edit ${selected.name}`, "button"); edit.addEventListener("click", () => openProject(selected));
  const index = projects.findIndex((project) => project.id === selected.id);
  const up = button("Move up", `Move ${selected.name} up`, "button"); up.disabled = index === 0; up.addEventListener("click", () => reorderProject(selected.id, -1));
  const down = button("Move down", `Move ${selected.name} down`, "button"); down.disabled = index === projects.length - 1; down.addEventListener("click", () => reorderProject(selected.id, 1));
  const archive = button("Archive", `Archive ${selected.name}`, "button"); archive.addEventListener("click", () => archiveRecord("projects", selected.id));
  buttons.append(edit, up, down, archive); elements.projectDetail.append(buttons);
}

function renderTimer() {
  if (!state) return;
  const elapsed = timerElapsed(state.timer);
  const value = state.timer.mode === "down" ? timerRemaining(state.timer) : elapsed;
  elements.timerDisplay.textContent = formatDuration(value);
  elements.timerDurationWrap.hidden = state.timer.mode === "up" || state.timer.status !== "idle";
  elements.timerToggle.textContent = state.timer.status === "running" ? "Pause" : state.timer.status === "paused" ? "Resume" : "Start";
  elements.timerStop.disabled = state.timer.status === "idle";
  elements.timerLabel.disabled = state.timer.status !== "idle";
  elements.timerMinutes.disabled = state.timer.status !== "idle";
  document.querySelectorAll("[data-timer-mode]").forEach((button) => { button.classList.toggle("is-active", button.dataset.timerMode === state.timer.mode); button.disabled = state.timer.status !== "idle"; });
  if (state.timer.mode === "down" && state.timer.status === "running" && value === 0 && !timerCompleting) {
    timerCompleting = true;
    commit((next) => { next.timer.status = "paused"; next.timer.elapsedMs = next.timer.durationMs; next.timer.startedAt = null; }).finally(() => { timerCompleting = false; });
  }
}

function renderArchives() {
  if (!state) return;
  clear(elements.archiveList);
  const records = [
    ...state.tasks.filter((item) => item.archived).map((item) => ({ collection: "tasks", id: item.id, label: item.title, type: "Task" })),
    ...state.actions.filter((item) => item.archived).map((item) => ({ collection: "actions", id: item.id, label: item.description, type: "Action" })),
    ...state.projects.filter((item) => item.archived).map((item) => ({ collection: "projects", id: item.id, label: item.name, type: "Project" })),
  ];
  if (!records.length) return empty(elements.archiveList, "No archived items.");
  for (const record of records) {
    const row = el("div", "archive-row"); row.append(el("span", "badge", record.type), el("span", "archive-title", record.label));
    const restore = button("Restore", `Restore ${record.label}`, "text-button"); restore.addEventListener("click", () => restoreRecord(record.collection, record.id)); row.append(restore); elements.archiveList.append(row);
  }
}

function openCapture(type = "task", action = null) {
  elements.captureForm.reset();
  editingActionId = action?.id ?? null;
  $("#capture-title").textContent = action ? "Edit action" : "Add to Local State";
  elements.captureType.disabled = Boolean(action);
  elements.captureType.value = type;
  elements.captureBucket.value = state.settings.selectedBucket;
  if (action) {
    elements.captureText.value = action.description;
    elements.capturePerson.value = action.person;
    elements.captureDate.value = action.followUpDate ?? "";
  }
  updateCaptureControls();
  elements.captureDialog.showModal();
  elements.captureText.focus();
}

function interpretCapture() {
  const parsed = parseCapture(elements.captureText.value);
  if (parsed.type !== "task" || /@(assigned|waiting)/iu.test(elements.captureText.value)) elements.captureType.value = parsed.type;
  if (/!(today|tomorrow|week|next|unscheduled)/iu.test(elements.captureText.value)) elements.captureBucket.value = parsed.bucket;
  updateCaptureControls();
}

function updateCaptureControls() {
  const type = elements.captureType.value;
  const isTask = type === "task";
  const isAction = type === "assigned" || type === "waiting";
  elements.captureBucketLabel.hidden = !isTask;
  elements.capturePersonLabel.hidden = !isAction;
  elements.captureDateLabel.hidden = !isAction;
  elements.captureInterpretation.textContent = type === "task" ? `Creates a task in ${BUCKET_LABELS[elements.captureBucket.value]}.` : type === "note" ? "Appends this text to the scratch pad." : `Creates an ${type === "assigned" ? "assigned action" : "item you are waiting on"}.`;
}

async function handleCaptureSubmit(event) {
  if (event.submitter?.value === "cancel") return;
  event.preventDefault();
  const parsed = parseCapture(elements.captureText.value);
  const text = parsed.text.trim();
  if (!text) return showNotice("Enter something to capture.", true);
  const type = elements.captureType.value;
  const wasEditing = Boolean(editingActionId);
  const saved = await commit((next) => {
    const timestamp = nowIso();
    const existingAction = editingActionId ? next.actions.find((action) => action.id === editingActionId) : null;
    if (existingAction && (type === "assigned" || type === "waiting")) {
      existingAction.kind = type;
      existingAction.description = text;
      existingAction.person = elements.capturePerson.value.trim();
      existingAction.followUpDate = elements.captureDate.value || null;
      existingAction.updatedAt = timestamp;
    } else if (type === "task") {
      const bucket = elements.captureBucket.value;
      const position = next.tasks.filter((task) => !task.archived && task.bucket === bucket).length;
      next.tasks.push({ id: makeId(), title: text, details: "", bucket, completedAt: null, archived: false, position, priority: null, createdAt: timestamp, updatedAt: timestamp });
    } else if (type === "note") {
      next.scratchPad = [next.scratchPad.trimEnd(), text].filter(Boolean).join("\n");
    } else {
      next.actions.push({ id: makeId(), kind: type, description: text, person: elements.capturePerson.value.trim(), followUpDate: elements.captureDate.value || null, archived: false, createdAt: timestamp, updatedAt: timestamp });
    }
  });
  if (saved) { elements.captureDialog.close(); editingActionId = null; showNotice(wasEditing ? "Action updated." : "Captured."); }
}

async function saveScratch() {
  const value = elements.scratch.value;
  const saved = await commit((next) => { next.scratchPad = value; }, { render: false });
  elements.notesStatus.textContent = saved ? "Autosaved" : "Not saved";
}

function toggleTask(id) {
  return commit((next) => {
    const task = next.tasks.find((item) => item.id === id); if (!task) return;
    task.completedAt = task.completedAt ? null : nowIso(); task.updatedAt = nowIso(); if (task.completedAt) task.priority = null;
    normalizePriorities(next);
  });
}

function moveTask(id, bucket) {
  return commit((next) => {
    const task = next.tasks.find((item) => item.id === id); if (!task || !BUCKETS.includes(bucket)) return;
    const previousBucket = task.bucket;
    task.bucket = bucket; task.position = next.tasks.filter((item) => !item.archived && item.bucket === bucket && item.id !== id).length; task.updatedAt = nowIso(); if (bucket !== "today") task.priority = null;
    normalizePositions(next, previousBucket); normalizePositions(next, task.bucket); normalizePriorities(next);
  });
}

function reorderTask(id, direction) {
  return commit((next) => {
    const task = next.tasks.find((item) => item.id === id); if (!task) return;
    const list = next.tasks.filter((item) => !item.archived && item.bucket === task.bucket).sort((a, b) => a.position - b.position);
    const index = list.findIndex((item) => item.id === id); const target = list[index + direction]; if (!target) return;
    [task.position, target.position] = [target.position, task.position]; task.updatedAt = nowIso(); target.updatedAt = nowIso();
  });
}

function togglePriority(id) {
  return commit((next) => {
    const task = next.tasks.find((item) => item.id === id); if (!task || task.bucket !== "today" || task.completedAt) return;
    if (task.priority !== null) task.priority = null;
    else { const priorities = next.tasks.filter((item) => item.priority !== null); if (priorities.length >= 3) throw new Error("You can choose up to three priorities."); task.priority = priorities.length; }
    task.updatedAt = nowIso(); normalizePriorities(next);
  });
}

function movePriority(id, direction) {
  return commit((next) => {
    const list = next.tasks.filter((item) => item.priority !== null).sort((a, b) => a.priority - b.priority);
    const index = list.findIndex((item) => item.id === id); const target = list[index + direction]; if (!target) return;
    [list[index].priority, target.priority] = [target.priority, list[index].priority];
  });
}

function normalizePriorities(next) {
  next.tasks.filter((item) => item.priority !== null && !item.archived && !item.completedAt && item.bucket === "today").sort((a, b) => a.priority - b.priority).forEach((item, index) => { item.priority = index; });
  next.tasks.filter((item) => item.archived || item.completedAt || item.bucket !== "today").forEach((item) => { item.priority = null; });
}

function normalizePositions(next, bucket) {
  next.tasks.filter((item) => !item.archived && item.bucket === bucket).sort((a, b) => a.position - b.position).forEach((item, index) => { item.position = index; });
}

function archiveRecord(collection, id) {
  return commit((next) => {
    const record = next[collection].find((item) => item.id === id); if (!record) return;
    record.archived = true; record.updatedAt = nowIso(); if (collection === "tasks") { record.priority = null; normalizePriorities(next); } if (next.settings.selectedProjectId === id) next.settings.selectedProjectId = null;
  });
}

function restoreRecord(collection, id) { return commit((next) => { const record = next[collection].find((item) => item.id === id); if (record) { record.archived = false; record.updatedAt = nowIso(); } }); }

function selectProject(id) { return commit((next) => { next.settings.selectedProjectId = id; }); }

function reorderProject(id, direction) {
  return commit((next) => {
    const projects = next.projects.filter((project) => !project.archived).sort((a, b) => a.position - b.position);
    const index = projects.findIndex((project) => project.id === id); const target = projects[index + direction]; if (!target) return;
    [projects[index].position, target.position] = [target.position, projects[index].position];
    projects[index].updatedAt = nowIso(); target.updatedAt = nowIso();
  });
}

function openProject(project = null) {
  elements.projectForm.reset(); clear(elements.contextFields);
  elements.projectId.value = project?.id ?? ""; elements.projectName.value = project?.name ?? ""; elements.projectColor.value = project?.color ?? "#5b57d9"; elements.projectSummary.value = project?.summary ?? "";
  $("#project-dialog-title").textContent = project ? "Edit project" : "Add project";
  for (const field of project?.fields ?? []) addContextField(field);
  elements.projectDialog.showModal(); elements.projectName.focus();
}

function addContextField(field = { label: "", value: "" }) {
  const row = el("div", "context-field");
  const label = document.createElement("input"); label.placeholder = "Label"; label.maxLength = 500; label.value = field.label;
  const value = document.createElement("input"); value.placeholder = "Value or https:// link"; value.maxLength = 2000; value.value = field.value;
  const remove = button("×", "Remove context field", "icon-button"); remove.type = "button"; remove.addEventListener("click", () => row.remove());
  row.append(label, value, remove); elements.contextFields.append(row); label.focus();
}

async function handleProjectSubmit(event) {
  if (event.submitter?.value === "cancel") return;
  event.preventDefault();
  const name = elements.projectName.value.trim(); if (!name) return;
  const fields = [...elements.contextFields.querySelectorAll(".context-field")].map((row) => ({ label: row.children[0].value.trim(), value: row.children[1].value.trim() })).filter((field) => field.label && field.value);
  const saved = await commit((next) => {
    const existing = next.projects.find((project) => project.id === elements.projectId.value);
    if (existing) { existing.name = name; existing.color = elements.projectColor.value; existing.summary = elements.projectSummary.value.trim(); existing.fields = fields; existing.updatedAt = nowIso(); }
    else { const project = { id: makeId(), name, color: elements.projectColor.value, summary: elements.projectSummary.value.trim(), fields, archived: false, position: next.projects.filter((item) => !item.archived).length, createdAt: nowIso(), updatedAt: nowIso() }; next.projects.push(project); next.settings.selectedProjectId = project.id; }
  });
  if (saved) elements.projectDialog.close();
}

function setTimerMode(mode) { return commit((next) => { if (next.timer.status !== "idle") return; next.timer.mode = mode; next.timer.elapsedMs = 0; }); }

function toggleTimer() {
  return commit((next) => {
    const timer = next.timer;
    if (timer.status === "running") { timer.elapsedMs = timerElapsed(timer); timer.startedAt = null; timer.status = "paused"; }
    else { if (timer.status === "idle") { timer.label = elements.timerLabel.value.trim(); timer.durationMs = Math.max(1, Math.min(480, Number(elements.timerMinutes.value) || 25)) * 60_000; timer.elapsedMs = 0; } timer.startedAt = nowIso(); timer.status = "running"; }
  });
}

function stopTimer() { return commit((next) => { next.timer.status = "idle"; next.timer.startedAt = null; next.timer.elapsedMs = 0; }); }
function resetTimer() { return commit((next) => { next.timer.status = "idle"; next.timer.startedAt = null; next.timer.elapsedMs = 0; next.timer.label = ""; }); }

function exportBackup() {
  const blob = new Blob([JSON.stringify(createBackup(state), null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `local-state-backup-${localDate()}.json`; link.click(); URL.revokeObjectURL(url);
  showNotice("Backup exported.");
}

async function importBackup() {
  const file = elements.importData.files?.[0]; elements.importData.value = ""; if (!file) return;
  if (file.size > 2_000_000) return showNotice("Backup is larger than 2 MB.", true);
  let imported;
  try { imported = parseBackup(await file.text()); } catch (error) { return showNotice(messageOf(error), true); }
  if (!confirm("Replace the current Local State data with this backup? This cannot be undone unless you export the current data first.")) return;
  try { await saveState(imported); state = imported; render(); showNotice("Backup restored."); } catch (error) { showNotice(messageOf(error), true); }
}

async function resetAllData() {
  if (!confirm("Delete all Local State data on this device? This cannot be undone.")) return;
  try { await deleteState(); state = createDefaultState(); await saveState(state); render(); elements.settingsDialog.close(); showNotice("All Local State data was deleted."); } catch (error) { showNotice(messageOf(error), true); }
}

function showNotice(message, error = false) {
  clearTimeout(noticeTimer); elements.notice.textContent = message; elements.notice.hidden = false; elements.notice.classList.toggle("is-error", error);
  noticeTimer = setTimeout(() => { elements.notice.hidden = true; }, error ? 7000 : 3000);
}

function fatal(error) {
  document.body.textContent = "Local State could not start. ";
  const message = document.createElement("span"); message.textContent = messageOf(error); document.body.append(message);
}

function el(tag, className = "", text = "") { const node = document.createElement(tag); if (className) node.className = className; if (text) node.textContent = text; return node; }
function button(text, label, className = "button") { const node = el("button", className, text); node.type = "button"; node.setAttribute("aria-label", label); return node; }
function option(label, value) { const node = el("option", "", label); node.value = value; return node; }
function clear(node) { node.replaceChildren(); }
function empty(node, text) { node.append(el("p", "empty-state", text)); }
function messageOf(error) { return error instanceof Error ? error.message : "Something went wrong."; }
function localDate() { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; }
function formatDate(value) { return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(`${value}T12:00:00`)); }
function formatDuration(value) { const total = Math.max(0, Math.floor(value / 1000)); const hours = Math.floor(total / 3600); const minutes = Math.floor((total % 3600) / 60); const seconds = total % 60; return hours ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}` : `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`; }

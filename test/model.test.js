import assert from "node:assert/strict";
import test from "node:test";

import { execute } from "../src/commands.js";
import {
  activeSession, blockersFor, bucketFor, createBackup, createDefaultState, elapsed, execution,
  journalJsonl, latestCheckpoint, orderedTasks, parseBackup, safeWebUrl, validateState,
} from "../src/model.js";
import { decodeStoredState } from "../src/storage.js";

function fixture() {
  let state = createDefaultState();
  let nextId = 0;
  let at = new Date(2026, 11, 1, 10);
  const run = (command, input) => {
    const next = structuredClone(state);
    execute(next, command, input, at, () => `id-${++nextId}`);
    state = validateState(next);
    return state;
  };
  run("saveProject", { name: "One", context: "Project context", references: [{ label: "Docs", url: "https://example.com" }] });
  run("saveProject", { name: "Two", context: "", references: [] });
  const task = (fields = {}) => run("saveTask", {
    title: "Work", projectId: state.projects[0].id, context: "", references: [],
    type: "standard", triage: "accepted", date: null, dueDate: null, reviewDependencyId: null, ...fields,
  }).tasks.at(-1);
  const dependency = (taskIds) => run("saveDependency", {
    title: "Approval", owner: "Team", context: "", references: [], taskIds, expectedDate: null,
  }).dependencies.at(-1);
  return {
    run, task, dependency,
    get state() { return state; },
    get at() { return at; },
    advance(minutes) { at = new Date(at.getTime() + minutes * 60_000); },
    setDay(day) { at = new Date(2026, 11, day, 10); },
  };
}

const checkpoint = { progress: "Reviewed the plan", nextAction: "Test", context: "", reason: "" };

test("A01–A04 and A28: valid project, same task through triage, and persisted manual rank", () => {
  const f = fixture();
  assert.throws(() => f.task({ projectId: "missing" }), /no longer available/u);
  const first = f.task({ triage: "untriaged" });
  assert.equal(orderedTasks(f.state, "unscheduled", f.at).length, 0);
  f.run("accept", { id: first.id, date: null });
  const second = f.task();
  assert.deepEqual(orderedTasks(f.state, "unscheduled", f.at).map(({ id }) => id), [first.id, second.id]);
  f.run("reorder", { id: second.id, direction: -1 });
  const restored = parseBackup(createBackup(f.state));
  assert.deepEqual(orderedTasks(restored, "unscheduled", f.at).map(({ id }) => id), [second.id, first.id]);
  assert.equal(restored.events.at(-1).type, "task.reordered");
  const third = f.task({ triage: "untriaged" });
  f.run("accept", { id: third.id, date: "2026-12-01" });
  assert.deepEqual(orderedTasks(f.state, "today", f.at).map(({ id }) => id), [third.id]);
});

test("A14–A16 and A42: date validation, overdue follow-up, and standard expiration", () => {
  const f = fixture();
  assert.throws(() => f.task({ type: "follow-up" }), /scheduled date/u);
  assert.throws(() => f.task({ date: "2026-02-31" }), /Invalid/u);
  const normal = f.task({ date: "2026-12-02" });
  const followUp = f.task({ type: "follow-up", date: "2026-12-02" });
  assert.equal(bucketFor(followUp, f.at), "tomorrow");
  f.setDay(2);
  assert.equal(bucketFor(followUp, f.at), "today");
  f.setDay(3);
  f.run("expire");
  assert.equal(f.state.tasks.find(({ id }) => id === normal.id).date, null);
  assert.equal(f.state.tasks.find(({ id }) => id === followUp.id).date, "2026-12-02");
  assert.deepEqual(orderedTasks(f.state, "today", f.at).map(({ id }) => id), [followUp.id]);
  const count = f.state.events.length;
  f.run("expire");
  assert.equal(f.state.events.length, count);
});

test("TASK-02: bucket boundaries follow local calendar and preserve Later work", () => {
  const f = fixture();
  assert.deepEqual(["2026-12-01", "2026-12-02", "2026-12-06", "2026-12-13", "2026-12-14"]
    .map((date) => bucketFor({ date, type: "standard" }, f.at)), ["today", "tomorrow", "week", "next", "later"]);
  const newYearWeek = new Date(2026, 11, 31, 10);
  assert.equal(bucketFor({ date: "2027-01-03", type: "standard" }, newYearWeek), "week");
  assert.equal(bucketFor({ date: "2027-01-04", type: "standard" }, newYearWeek), "next");
});

test("A05–A09, A22–A23 and A31–A33: cumulative timing and recovery", () => {
  const f = fixture();
  const first = f.task();
  const focus = f.task();
  f.run("start", { id: focus.id });
  assert.deepEqual(orderedTasks(f.state, "unscheduled", f.at).map(({ id }) => id), [first.id, focus.id]);
  let session = activeSession(f.state);
  f.advance(10);
  f.run("checkpoint", { sessionId: session.id, checkpoint });
  assert.equal(activeSession(f.state).id, session.id);
  f.advance(25);
  f.run("suspend", { sessionId: session.id, checkpoint });
  assert.equal(activeSession(f.state), undefined);
  const suspended = parseBackup(createBackup(f.state));
  assert.equal(elapsed(suspended, focus.id, Number(f.at)), 35 * 60_000);
  assert.equal(execution(suspended, focus), "Suspended");
  assert.equal(latestCheckpoint(suspended, focus).nextAction, "Test");
  f.advance(60);
  f.run("start", { id: focus.id });
  session = activeSession(f.state);
  f.advance(42);
  const recovered = decodeStoredState(parseBackup(createBackup(f.state)));
  assert.equal(activeSession(recovered).id, session.id);
  const eventCount = recovered.events.length;
  assert.equal(elapsed(recovered, focus.id, Number(f.at)), 77 * 60_000);
  assert.equal(recovered.events.length, eventCount);
  f.run("complete", { id: focus.id });
  assert.equal(activeSession(f.state), undefined);
  assert.equal(f.state.tasks.find(({ id }) => id === focus.id).completedAt, f.at.toISOString());
});

test("A10, A24, A34 and A36: switching records a correlated atomic transition", () => {
  const f = fixture();
  const first = f.task();
  const second = f.task();
  f.run("start", { id: first.id });
  const previousSessionId = activeSession(f.state).id;
  assert.throws(() => f.run("start", { id: second.id }), /Confirm/u);
  assert.equal(activeSession(f.state).taskId, first.id);
  f.advance(3);
  const initial = f.state;
  const failing = structuredClone(initial);
  execute(failing, "start", { id: second.id, previousSessionId, checkpoint }, f.at);
  failing.events.at(-1).sequence = -1;
  assert.throws(() => validateState(failing), /Invalid/u);
  assert.equal(activeSession(initial).taskId, first.id);
  f.run("start", { id: second.id, previousSessionId, checkpoint });
  const events = f.state.events.slice(-3);
  assert.deepEqual(events.map(({ type }) => type), ["checkpoint.created", "execution.suspended", "execution.started"]);
  assert.equal(new Set(events.map(({ correlationId }) => correlationId)).size, 1);
  assert.equal(activeSession(f.state).taskId, second.id);
});

test("A11–A13, A17, A29 and A37: shared blockers and independent review tasks", () => {
  const f = fixture();
  const first = f.task();
  const other = f.task();
  f.run("start", { id: first.id });
  const firstBlocker = f.dependency([other.id]);
  f.run("suspend", {
    sessionId: activeSession(f.state).id, checkpoint, dependency: { id: firstBlocker.id },
  });
  const secondBlocker = f.dependency([first.id]);
  assert.equal(execution(f.state, first), "Suspended");
  assert.throws(() => f.run("start", { id: first.id }), /unblocked/u);
  const review = f.task({ type: "follow-up", date: "2026-12-01", reviewDependencyId: firstBlocker.id });
  assert.equal(blockersFor(f.state, review.id).length, 0);
  f.run("complete", { id: review.id });
  assert.equal(f.state.dependencies[0].resolvedAt, null);
  const future = f.task({ type: "follow-up", date: "2026-12-06", reviewDependencyId: firstBlocker.id });
  f.run("resolveDependency", { id: firstBlocker.id, resolution: "Approved" });
  assert.equal(blockersFor(f.state, first.id).length, 1);
  assert.equal(blockersFor(f.state, other.id).length, 0);
  assert.equal(f.state.events.at(-1).correlationId, f.state.events.at(-2).correlationId);
  assert.equal(f.state.tasks.find(({ id }) => id === future.id).completedAt, null);
  f.run("resolveDependency", { id: secondBlocker.id, resolution: "Cleared" });
  assert.equal(blockersFor(f.state, first.id).length, 0);
  assert.equal(activeSession(f.state), undefined);
});

test("A18, A38 and A41: repeat review, historical attribution, and duration correction", () => {
  const f = fixture();
  const task = f.task({ type: "follow-up", date: "2026-12-01" });
  f.run("start", { id: task.id });
  f.advance(5);
  f.run("repeatReview", { id: task.id, date: "2026-12-04", note: "Check again" });
  const [updated] = f.state.tasks;
  assert.equal(updated.id, task.id);
  assert.equal(updated.date, "2026-12-04");
  assert.equal(execution(f.state, updated), "");
  const sessionId = f.state.sessions[0].id;
  f.run("correctDuration", { id: sessionId, durationMs: 120_000, reason: "Corrected elapsed time" });
  assert.equal(elapsed(f.state, task.id), 120_000);
  f.run("saveTask", { ...updated, projectId: f.state.projects[1].id });
  assert.equal(f.state.events[0].projectId, task.projectId);
  const move = f.state.events.at(-1);
  assert.equal(move.type, "task.project_changed");
  assert.deepEqual(JSON.parse(move.payload).before, { projectId: task.projectId });
  assert.equal(move.projectId, f.state.projects[1].id);
});

test("A25, A27 and A30: backup contains the workspace, rejects legacy imports, and validates data", () => {
  const f = fixture();
  const task = f.task();
  f.run("saveScratch", { text: "Working notes" });
  f.run("start", { id: task.id });
  f.run("suspend", { sessionId: activeSession(f.state).id, checkpoint });
  f.dependency([task.id]);
  const raw = createBackup(f.state);
  assert.deepEqual(parseBackup(raw), f.state);
  const journal = journalJsonl(f.state).trim().split("\n").map((line) => JSON.parse(line));
  assert.equal(journal.length, f.state.events.length);
  assert.equal(journal[0].payload.after.id, task.id);
  assert.deepEqual(decodeStoredState({ schemaVersion: 1, tasks: [task] }), createDefaultState());
  const old = JSON.parse(raw);
  old.formatVersion = 1;
  assert.throws(() => parseBackup(JSON.stringify(old)), /unsupported/u);
  const bad = JSON.parse(raw);
  bad.state.tasks[0].projectId = "missing";
  assert.throws(() => parseBackup(JSON.stringify(bad)), /relationships/u);
  bad.state.tasks[0].projectId = task.projectId;
  bad.state.tasks[0].date = ["2026-12-01"];
  assert.throws(() => parseBackup(JSON.stringify(bad)), /date/u);
});

test("A20: safe links allow only HTTP(S)", () => {
  assert.equal(safeWebUrl("https://example.com/path"), "https://example.com/path");
  assert.equal(safeWebUrl("javascript:alert(1)"), null);
  assert.equal(safeWebUrl("file:///tmp/local-state"), null);
});

test("Projects and project links preserve their manually reordered order", () => {
  const f = fixture();
  f.run("saveProject", { name: "Three", context: "", references: [
    { label: "First", url: "https://first.example" },
    { label: "Second", url: "https://second.example" },
  ] });
  const [one, two, three] = f.state.projects;
  f.run("reorderProject", { id: three.id, direction: -1 });
  assert.deepEqual(f.state.projects.map(({ name }) => name), ["One", "Three", "Two"]);
  f.run("reorderProjectLink", { projectId: three.id, index: 1, direction: -1 });
  assert.deepEqual(f.state.projects.find(({ id }) => id === three.id).references.map(({ label }) => label), ["Second", "First"]);
  assert.equal(f.state.projects.find(({ id }) => id === one.id).name, "One");
  assert.equal(f.state.projects.find(({ id }) => id === two.id).name, "Two");
});

test("A43–A45: minimal Inbox capture, atomic triage, and version 2 compatibility", () => {
  const f = fixture();
  f.run("captureInbox", { title: "  Plan rollout  " });
  const item = f.state.inbox[0];
  assert.equal(item.title, "Plan rollout");
  assert.deepEqual(parseBackup(createBackup(f.state)).inbox, [item]);
  const fields = { title: item.title, projectId: f.state.projects[0].id, context: "", references: [],
    type: "follow-up", triage: "accepted", date: null, dueDate: null, reviewDependencyId: null };
  assert.throws(() => f.run("triageInbox", { id: item.id, kind: "followup", fields }), /scheduled date/u);
  assert.equal(f.state.inbox.length, 1);
  f.run("triageInbox", { id: item.id, kind: "followup", fields: { ...fields, date: "2026-12-03" } });
  assert.equal(f.state.inbox.length, 0);
  assert.equal(f.state.tasks.at(-1).title, item.title);
  f.run("captureInbox", { title: "New project" });
  const projectItem = f.state.inbox[0];
  f.run("triageInbox", { id: projectItem.id, kind: "project", fields: { name: projectItem.title, context: "", references: [] } });
  assert.equal(f.state.projects.at(-1).name, "New project");
  f.run("captureInbox", { title: "Dismiss me" });
  f.run("dismissInbox", { id: f.state.inbox[0].id });
  assert.equal(f.state.inbox.length, 0);
  const old = structuredClone(f.state);
  old.schemaVersion = 2;
  delete old.inbox;
  assert.deepEqual(decodeStoredState(old), f.state);
  const backup = JSON.parse(createBackup(f.state));
  backup.formatVersion = 2;
  backup.state = old;
  assert.deepEqual(parseBackup(JSON.stringify(backup)), f.state);
  backup.state.schemaVersion = 99;
  assert.throws(() => parseBackup(JSON.stringify(backup)), /Invalid/u);
  assert.equal(f.state.projects.at(-1).name, "New project");
});

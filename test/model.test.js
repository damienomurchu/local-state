import assert from "node:assert/strict";
import test from "node:test";

import {
  createBackup,
  createDefaultState,
  nowIso,
  parseBackup,
  parseCapture,
  safeWebUrl,
  timerElapsed,
  timerRemaining,
  validateState,
} from "../src/model.js";

test("default state is valid", () => {
  const state = createDefaultState();
  assert.deepEqual(validateState(state), state);
});

test("capture parsing removes only recognized tokens", () => {
  assert.deepEqual(parseCapture("Review launch !tomorrow @waiting #alpha"), {
    text: "Review launch #alpha",
    type: "waiting",
    bucket: "tomorrow",
  });
});

test("timer recovery derives elapsed time from timestamps", () => {
  const timer = {
    mode: "down",
    status: "running",
    label: "Focus",
    durationMs: 25 * 60_000,
    elapsedMs: 60_000,
    startedAt: "2026-11-30T10:00:00.000Z",
  };
  const at = Date.parse("2026-11-30T10:04:00.000Z");
  assert.equal(timerElapsed(timer, at), 5 * 60_000);
  assert.equal(timerRemaining(timer, at), 20 * 60_000);
});

test("backup round trip preserves validated state", () => {
  const state = createDefaultState();
  state.tasks.push({
    id: "task-1",
    title: "Review baseline",
    details: "",
    bucket: "today",
    completedAt: null,
    archived: false,
    position: 0,
    priority: 0,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  });
  const restored = parseBackup(JSON.stringify(createBackup(state)));
  assert.deepEqual(restored, state);
});

test("backup rejects unknown fields without mutating the source", () => {
  const backup = createBackup(createDefaultState());
  backup.state.executable = "alert(1)";
  assert.throws(() => parseBackup(JSON.stringify(backup)), /unsupported field/u);
  assert.equal(backup.state.executable, "alert(1)");
});

test("only http and https links are accepted", () => {
  assert.equal(safeWebUrl("https://example.com/path"), "https://example.com/path");
  assert.equal(safeWebUrl("http://localhost:4173"), "http://localhost:4173/");
  assert.equal(safeWebUrl("javascript:alert(1)"), null);
  assert.equal(safeWebUrl("file:///tmp/local-state"), null);
  assert.equal(safeWebUrl("not a url"), null);
});

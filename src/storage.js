import { createDefaultState, migrateState, prepareStateForSave, validateState } from "./model.js";

// Retained so existing installations keep their local data after the product rename.
const DATABASE = "daybook";
const STORE = "state";
const KEY = "current";

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local storage."));
  });
}

export async function loadState() {
  const database = await openDatabase();
  try {
    const value = await requestResult(database.transaction(STORE, "readonly").objectStore(STORE).get(KEY));
    return decodeStoredState(value);
  } finally {
    database.close();
  }
}

export function decodeStoredState(value) {
  // The redesign intentionally starts fresh when opening the old baseline state.
  if (value === undefined || value?.schemaVersion === 1) return createDefaultState();
  return validateState(migrateState(value));
}

export async function saveState(state) {
  const validated = prepareStateForSave(state);
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).put(validated, KEY);
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Local storage request failed."));
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Local storage transaction failed."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Local storage transaction was cancelled."));
  });
}

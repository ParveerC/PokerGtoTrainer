// storage.js
// Thin localStorage wrapper used for stats that should persist across
// reloads in this browser (e.g. lifetime drill accuracy) before real
// accounts exist. Wrapped in try/catch since storage can throw in private
// browsing / storage-disabled contexts — callers just get the fallback.

export function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore — private browsing, storage disabled, quota exceeded, etc.
  }
}
